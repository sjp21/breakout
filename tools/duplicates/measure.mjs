// Asks the reviewer about every sample once, and says what it caught, missed and wrongly flagged.
// Run: node tools/duplicates/measure.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gitIn } from '../git.mjs';
import { NotReviewed, readChange } from './change.mjs';
import { askClaude } from './claude.mjs';
import { findDuplicates } from './verdict.mjs';
/** @import { Change } from './change.mjs' */
/** @import { Place } from './claude.mjs' */

// The samples are changes to this commit, so they still fit after the game has moved on.
const SAMPLED = '59b4e6398fae87fc2ac08368d6946988b458e0c0';
/** @typedef {{ duplicate: { file: string, text: string }[] | null, difficulty?: string }} Sample */

const repo = fileURLToPath(new URL('../..', import.meta.url)),
	folder = fileURLToPath(new URL('samples', import.meta.url));
/** @type {Record<string, Sample>} */
export const SAMPLES = JSON.parse(readFileSync(join(folder, 'samples.json'), 'utf8'));

/** @param {string} name */
export function sampleChange(name) {
	const scratch = mkdtempSync(join(tmpdir(), 'sample-')),
		env = { ...process.env, GIT_INDEX_FILE: join(scratch, 'index') };
	const git = (/** @type {string[]} */ ...args) =>
		execFileSync('git', ['-C', repo, ...args], { env, encoding: 'utf8' }).trim();
	try {
		git('read-tree', SAMPLED);
		git('apply', '--cached', join(folder, `${name}.patch`));
		return readChange(repo, SAMPLED, git('write-tree'));
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

/** @param {Sample} sample @param {Change} change @param {Place[][]} found */
export function judge({ duplicate }, { files }, found) {
	if (!duplicate) return found.length ? 'wrongly flagged' : 'passed';
	const lines = duplicate.map(({ file, text }) => ({
		file,
		line: 1 + (files.get(file)?.lines.findIndex((l) => l.includes(text)) ?? -1),
	}));
	const covers = (/** @type {Place} */ p, /** @type {{ file: string, line: number }} */ { file, line }) =>
		p.file === file && p.first <= line && line <= p.last;
	return found.some((places) =>
		places.some((a) => covers(a, lines[0]) && places.some((b) => b !== a && covers(b, lines[1]))),
	)
		? 'caught'
		: 'missed';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	gitIn(repo)('cat-file', '-e', SAMPLED);
	const results = await Promise.all(
		Object.entries(SAMPLES).map(async ([name, sample]) => {
			const change = sampleChange(name),
				started = Date.now();
			const verdict = await findDuplicates(change, askClaude).then(
				(found) => `${judge(sample, change, found)}, ${found.length} reported`,
				(error) => `no answer: ${error instanceof NotReviewed ? error.message : 'something broke'}`,
			);
			return `${name} (${sample.difficulty ?? 'clean'}): ${verdict}, ${Math.round((Date.now() - started) / 1000)} s`;
		}),
	);
	console.log(`::notice title=Reviewer measured::${results.join('%0A')}`);
	if (results.some((r) => /: (missed|wrongly|no answer)/.test(r))) process.exitCode = 1;
}
