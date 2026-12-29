import { changedFiles, filesIn, gitIn } from '../git.mjs';

const CODE = /(\.([cm]?[jt]sx?|css|html|ya?ml|glsl|py|sh)|(^|\/)package\.json)$/,
	NOT_OURS = /^(vendor|playtest-1)\//;

/** The files that decide how a change is reviewed. */
export const REVIEWER = /^(tools\/reviews\/|tools\/(git|github|prose)\.mjs$|\.github\/workflows\/reviews)/;

/** Nobody judged the change. The message is published, so it is always one of ours, never something Claude or a tool said. */
export class NotReviewed extends Error {}

/** @param {unknown} error */
export const whyNotReviewed = (error) => (error instanceof NotReviewed ? error.message : 'something broke');

/** @typedef {{ lines: string[], added: Set<number> }} File */
/** @typedef {{ files: Map<string, File>, changesReviewer: boolean }} Change */

/** @param {string} repo @param {string} base @param {string} tree @returns {Change} */
export function readChange(repo, base, tree) {
	const git = gitIn(repo),
		changed = changedFiles(repo, base, tree);
	/** @type {Map<string, File>} */ const files = new Map();
	for (const path of filesIn(repo, tree))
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
