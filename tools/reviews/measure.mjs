// Run: node tools/reviews/measure.mjs [<check>]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NotReviewed, readChange } from './change.mjs';
import { askClaude } from './claude.mjs';
import { QUESTIONS } from './questions.mjs';
import { findingsIn } from './verdict.mjs';
/** @import { Change } from './change.mjs' */
/** @import { Finding, Question } from './questions.mjs' */

/** @typedef {{ file: string, text: string }} Spot */
/** @typedef {{ planted: Spot[][], innocent: Spot[], difficulty?: string }} Sample */

const repo = fileURLToPath(new URL('../..', import.meta.url));

/** @param {Question} question @returns {{ commit: string, samples: Record<string, Sample> }} */
export const samplesFor = ({ samples }) => JSON.parse(readFileSync(new URL('samples.json', samples), 'utf8'));

/** @param {Question} question @param {string} name */
export function sampleChange(question, name) {
	const { commit } = samplesFor(question),
		scratch = mkdtempSync(join(tmpdir(), 'sample-')),
		env = { ...process.env, GIT_INDEX_FILE: join(scratch, 'index') };
	const git = (/** @type {string[]} */ ...args) =>
		execFileSync('git', ['-C', repo, ...args], { env, encoding: 'utf8' }).trim();
	try {
		git('read-tree', commit);
		git('apply', '--cached', fileURLToPath(new URL(`${name}.patch`, question.samples)));
		return readChange(repo, commit, git('write-tree'));
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}
}

/** @param {Sample} sample @param {Change} change @param {Finding[]} found */
export function judge({ planted, innocent }, { files }, found) {
	const covers = (/** @type {Finding} */ { places }, /** @type {Spot[]} */ spots) => {
		const by = spots.map(({ file, text }) => {
			const line = 1 + (files.get(file)?.lines.findIndex((l) => l.includes(text)) ?? -1);
			return places.findIndex((p) => p.file === file && p.first <= line && line <= p.last);
		});
		return !by.includes(-1) && new Set(by).size === by.length;
	};
	const caught = planted.filter((spots) => found.some((finding) => covers(finding, spots))).length,
		wrong = found.filter(
			(finding) => !planted.some((spots) => covers(finding, spots)) || innocent.some((spot) => covers(finding, [spot])),
		).length,
		missed = planted.length - caught;
	return { caught, missed, wrong, isGood: !missed && !wrong };
}

/** @param {Question} question */
async function measure(question) {
	const results = await Promise.all(
		Object.entries(samplesFor(question).samples).map(async ([name, sample]) => {
			const change = sampleChange(question, name),
				started = Date.now(),
				label = `${name} (${sample.difficulty ?? 'clean'})`;
			const answer = await findingsIn(question, change, askClaude).then(
				(found) => judge(sample, change, found),
				(error) => (error instanceof NotReviewed ? error.message : 'something broke'),
			);
			const seconds = Math.round((Date.now() - started) / 1000);
			if (typeof answer === 'string') return { isGood: false, line: `${label}: no answer: ${answer}, ${seconds} s` };
			const { caught, missed, wrong, isGood } = answer;
			return {
				isGood,
				line: `${label}: ${caught} caught, ${missed} missed, ${wrong} wrongly flagged, ${seconds} s`,
			};
		}),
	);
	console.log(`::notice title=${question.check} measured::${results.map(({ line }) => line).join('%0A')}`);
	if (results.some(({ isGood }) => !isGood)) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const chosen = QUESTIONS.filter(({ check }) => check === (process.argv[2] ?? check));
	if (!chosen.length) throw Error(`there is no review called ${process.argv[2]}`);
	await Promise.all(chosen.map(measure));
}
