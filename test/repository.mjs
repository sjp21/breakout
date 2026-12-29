import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** @typedef {Record<string, string | null>} Files */

/**
 * Makes a small repository with the branches `main` and `change`, and hands it to `use`.
 * @template T
 * @param {{ start: Files, change: Files[], meanwhile?: Files }} history each entry of `change` is a commit, and `meanwhile` is what main gets while the change is open
 * @param {(repo: string) => T | Promise<T>} use
 */
export async function withChange({ start, change, meanwhile = {} }, use) {
	const folder = mkdtempSync(join(tmpdir(), 'review-test-')),
		repo = join(folder, 'repository');
	mkdirSync(repo);
	const git = (/** @type {string[]} */ ...args) => execFileSync('git', ['-C', repo, ...args], { stdio: 'pipe' });
	const commit = (/** @type {Files} */ files) => {
		for (const [path, text] of Object.entries(files)) {
			mkdirSync(dirname(join(repo, path)), { recursive: true });
			if (text === null) rmSync(join(repo, path));
			else writeFileSync(join(repo, path), text);
		}
		git('add', '-A');
		git('commit', '-q', '--allow-empty', '-m', 'x');
	};
	try {
		git('init', '-q', '-b', 'main');
		git('config', 'user.name', 't');
		git('config', 'user.email', 't@t');
		git('config', 'commit.gpgsign', 'false');
		commit(start);
		git('checkout', '-q', '-b', 'change');
		change.forEach(commit);
		git('checkout', '-q', 'main');
		commit(meanwhile);
		return await use(repo);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}
