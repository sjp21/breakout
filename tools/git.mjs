import { execFileSync } from 'node:child_process';

/** @param {string} repo */
export const gitIn =
	(repo) =>
	(/** @type {string[]} */ ...args) =>
		execFileSync('git', ['-C', repo, ...args], {
			encoding: 'utf8',
			maxBuffer: 1 << 28,
			stdio: ['ignore', 'pipe', 'pipe'],
		});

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

/** @param {string} output of a git command with -z */
const names = (output) => output.split('\0').filter(Boolean);

/** @param {string} repo @param {string} version */
export const filesIn = (repo, version) => names(gitIn(repo)('ls-tree', '-r', '--name-only', '-z', version));

/** Every file that is new, gone or different. A renamed one counts under both names. @param {string} repo @param {string} before @param {string} after */
export const changedFiles = (repo, before, after) =>
	names(gitIn(repo)('diff', '--name-only', '--no-renames', '-z', before, after));

/** Writes the files of a version into a folder, or only those under `path`. @param {string} repo @param {string} version @param {string} folder @param {string} [path] */
export const unpack = (repo, version, folder, path = '.') =>
	execFileSync('tar', ['-x', '-C', folder], {
		input: execFileSync('git', ['-C', repo, 'archive', version, path], { maxBuffer: 1 << 30 }),
	});
