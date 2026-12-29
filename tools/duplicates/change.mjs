import { execFileSync } from 'node:child_process';

const CODE = /\.([cm]?[jt]sx?|css|html|ya?ml|glsl|py|sh)$/,
	NOT_OURS = /^(vendor|playtest-1)\//,
	REVIEWER = /^(tools\/duplicates\/|tools\/github\.mjs$|\.github\/workflows\/duplicates)/;

/** Nobody judged the change. The message is published, so it is always one of ours, never something Claude or a tool said. */
export class NotReviewed extends Error {}

/** @param {string} repo */
export const gitIn =
	(repo) =>
	(/** @type {string[]} */ ...args) =>
		execFileSync('git', ['-C', repo, ...args], {
			encoding: 'utf8',
			maxBuffer: 1 << 28,
			stdio: ['ignore', 'pipe', 'pipe'],
		});

/** @typedef {{ lines: string[], added: Set<number> }} File */
/** @typedef {{ files: Map<string, File>, changesReviewer: boolean }} Change */

/**
 * What the codebase would be after merging `head` into `base`, or null if they conflict. Reads git objects only: nothing from the change is ever written to disk or run.
 * @param {string} repo @param {string} base @param {string} head
 */
export function mergedTree(repo, base, head) {
	try {
		return gitIn(repo)('merge-tree', '--write-tree', base, head).trim();
	} catch (error) {
		if (/** @type {{ status?: number }} */ (error).status === 1) return null;
		throw error;
	}
}

/** @param {string} repo @param {string} base @param {string} tree @returns {Change} */
export function readChange(repo, base, tree) {
	const git = gitIn(repo),
		list = (/** @type {string[]} */ ...args) =>
			git(...args)
				.split('\0')
				.filter(Boolean);
	const changed = list('diff', '--name-only', '--no-renames', '-z', base, tree);
	/** @type {Map<string, File>} */ const files = new Map();
	for (const path of list('ls-tree', '-r', '--name-only', '-z', tree))
		if (CODE.test(path) && !NOT_OURS.test(path)) {
			files.set(path, {
				lines: git('cat-file', 'blob', `${tree}:${path}`).replace(/\n$/, '').split('\n'),
				added: new Set(),
			});
		}
	/** @type {File | undefined} */ let file;
	for (const line of git(
		'-c',
		'core.quotePath=false',
		'diff',
		'--unified=0',
		'--no-color',
		'--text',
		'--no-ext-diff',
		'--no-textconv',
		'--find-renames',
		'--src-prefix=a/',
		'--dst-prefix=b/',
		base,
		tree,
	).split('\n')) {
		if (line.startsWith('diff --git ')) file = undefined;
		else if (!file && line.startsWith('+++ "')) throw new NotReviewed('a file name has a character it can’t read');
		else if (!file && line.startsWith('+++ b/')) file = files.get(line.slice(6).replace(/\t$/, ''));
		const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
		if (hunk) for (let i = 0; i < Number(hunk[2] ?? 1); i++) file?.added.add(Number(hunk[1]) + i);
	}
	return { files, changesReviewer: changed.some((path) => REVIEWER.test(path)) };
}

/** @param {Change} change */
export const addsCode = (change) => [...change.files.values()].some((f) => f.added.size);

/** @param {Change} change */
export const asText = ({ files }) =>
	[...files]
		.map(
			([path, { lines, added }]) =>
				`=== ${path}\n${lines.map((line, i) => `${i + 1}${added.has(i + 1) ? '+' : ' '} ${line}`).join('\n')}`,
		)
		.join('\n\n');
