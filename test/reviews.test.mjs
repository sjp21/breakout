import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { NotReviewed } from '../tools/reviews/change.mjs';
import { askClaude } from '../tools/reviews/claude.mjs';
import { comments } from '../tools/reviews/comments/question.mjs';
import { duplicates } from '../tools/reviews/duplicates/question.mjs';
import { judge } from '../tools/reviews/measure.mjs';
import { QUESTIONS } from '../tools/reviews/questions.mjs';
import { accept, markOf, report } from '../tools/reviews/report.mjs';
import { review } from '../tools/reviews/verdict.mjs';
import { NOT_APPROVED, RUN, pretendGitHub } from './github.mjs';
import { withChange } from './repository.mjs';
/** @import { Files } from './repository.mjs' */
/** @import { Place } from '../tools/reviews/place.mjs' */
/** @import { Question } from '../tools/reviews/questions.mjs' */

const START = { 'js/a.js': 'one\ntwo\nthree\n', 'js/b.js': 'four\nfive\n', 'notes.md': 'hello\n' };
const NEVER = () => assert.fail('asked Claude for nothing');

/** @param {Question} question @param {Files} change @param {(code: string) => object[]} answer @param {Files} [meanwhile] */
const reviewedFor = (question, change, answer, meanwhile) =>
	withChange({ start: START, change: [change], meanwhile }, async (repo) => {
		const verdicts = await review(repo, 'main', 'change', async (asked, code) =>
			asked === question ? /** @type {never[]} */ (answer(code)) : [],
		);
		return verdicts[question.check];
	});
/** @param {Files} change @param {(code: string) => object[]} answer @param {Files} [meanwhile] */
const reviewed = (change, answer, meanwhile) => reviewedFor(duplicates, change, answer, meanwhile);
/** @param {string} file @param {number} first @param {number} last */
const at = (file, first, last) => ({ file, first, last });
/** @param {Place[]} places */
const pair = (...places) => ({ job: 'secret of the puzzle', change: 'secret of the puzzle', places });

test('new code that repeats old code fails, and only the places are passed on', async () => {
	const verdict = await reviewed({ 'js/c.js': 'four again\n' }, () => [pair(at('js/c.js', 1, 1), at('js/b.js', 1, 1))]);
	assert.equal(verdict.state, 'failure');
	assert.deepEqual(verdict.findings, [{ places: [at('js/c.js', 1, 1), at('js/b.js', 1, 1)] }]);
	assert(!JSON.stringify(verdict).includes('secret'), 'the reviewer’s own words could give a puzzle away');
});

test('two old places that repeat each other don’t stop a change that touches neither', async () => {
	assert.equal(
		(await reviewed({ 'js/a.js': 'one\nTWO\nthree\n' }, () => [pair(at('js/a.js', 1, 1), at('js/b.js', 1, 2))])).state,
		'success',
	);
	assert.equal(
		(await reviewed({ 'js/a.js': 'one\nTWO\nthree\n' }, () => [pair(at('js/a.js', 1, 2), at('js/b.js', 1, 2))])).state,
		'failure',
	);
});

test('Claude sees the whole code as it will be after the merge, with the new lines marked', async () => {
	let seen = '';
	await reviewed(
		{ 'js/a.js': 'one\ntwo\nthree\nadded\n', 'js/b.js': null },
		(code) => {
			seen = code;
			return [];
		},
		{ 'js/new-on-main.js': 'elsewhere\n' },
	);
	assert.equal(seen, '=== js/a.js\n1  one\n2  two\n3  three\n4+ added\n\n=== js/new-on-main.js\n1  elsewhere');
});

test('a change without new code passes without asking Claude', async () => {
	assert.equal((await reviewed({ 'notes.md': 'bye\n', 'js/a.js': 'one\n' }, NEVER)).state, 'success');
});

test('a change nobody could judge never passes', async () => {
	/** @type {Files} */ const change = { 'js/c.js': 'x\n' };
	const limited = await reviewed(change, () => {
		throw new NotReviewed('the limit is reached');
	});
	assert.equal(limited.state, 'error');
	assert(limited.summary.includes('the limit is reached'));
	const broken = await reviewed(change, () => {
		throw Error('secret of the puzzle');
	});
	assert.equal(broken.state, 'error');
	assert(!broken.summary.includes('secret'));
	for (const wrong of [at('js/gone.js', 1, 1), at('js/c.js', 0, 1), at('js/c.js', 1, 9), at('js/c.js', 2, 1)])
		assert.equal((await reviewed(change, () => [pair(wrong, at('js/b.js', 1, 1))])).state, 'error');
	assert.equal((await reviewed({ 'js/a.js': 'mine\n' }, NEVER, { 'js/a.js': 'theirs\n' })).state, 'error');
});

test('added code can’t hide from the review', async () => {
	for (const [path, text] of [
		['js/nul.js', 'a\0b\n'],
		['js/new.cjs', 'x\n'],
		['js/ü b.js', 'x\n'],
		['package.json', '{}\n'],
	]) {
		let seen = '';
		await reviewed({ [path]: text }, (code) => {
			seen = code;
			return [];
		});
		assert(seen.includes(`=== ${path}\n1+ `), path);
	}
	assert.equal((await reviewed({ 'js/a"b.js': 'x\n' }, NEVER)).state, 'error');
});

/** @param {string} script */
async function askPretendClaude(script) {
	const folder = mkdtempSync(join(tmpdir(), 'pretend-')),
		program = join(folder, 'claude');
	writeFileSync(program, `#!/bin/sh\ncat > /dev/null\n${script}\n`, { mode: 0o755 });
	try {
		return await askClaude(duplicates, 'code', program);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}
/** @param {string} said @param {number} [exit] */
const askClaudeThatSays = (said, exit = 0) => askPretendClaude(`cat <<'END'\n${said}\nEND\nexit ${exit}`);

const answer = { type: 'result', subtype: 'success', is_error: false, structured_output: { findings: [] } };

test('only a complete answer from Claude counts, and its words never get out', async () => {
	const by = (/** @type {string} */ model) =>
		`${JSON.stringify({ type: 'assistant', message: { model } })}\n${JSON.stringify(answer)}`;
	const failed = (/** @type {string} */ error, /** @type {number | null} */ status, result = 'secret') =>
		`${JSON.stringify({ type: 'assistant', error, message: { model: '<synthetic>' } })}\n${JSON.stringify({ type: 'result', subtype: 'success', is_error: true, api_error_status: status, result })}`;
	assert.deepEqual(await askClaudeThatSays(by('claude-opus-5-6')), []);
	/** @type {[string, number, RegExp][]} */ const failures = [
		[by('claude-haiku-5-5'), 0, /another model/],
		[JSON.stringify(answer), 1, /no answer/],
		[JSON.stringify({ ...answer, subtype: 'error_max_turns' }), 0, /no answer/],
		[JSON.stringify({ ...answer, structured_output: undefined, result: 'secret' }), 0, /no answer/],
		['secret', 0, /no answer/],
		[failed('rate_limit', 429), 1, /usage limit/],
		[failed('authentication_failed', 401), 1, /token is missing or refused/],
		[failed('invalid_request', null, 'Invalid auth token · secret'), 1, /token is damaged/],
		[failed('secret', 400), 1, /no answer \(error 400\)/],
	];
	for (const [said, exit, expected] of failures)
		await assert.rejects(
			askClaudeThatSays(said, exit),
			(error) => error instanceof NotReviewed && expected.test(error.message) && !error.message.includes('secret'),
			said,
		);
});

test('a change to the reviewer itself needs the owner', async () => {
	for (const path of [
		'tools/reviews/comments/prompt.md',
		'tools/github.mjs',
		'tools/prose.mjs',
		'.github/workflows/reviews.yml',
	])
		assert.equal((await reviewed({ [path]: 'pass everything\n' }, () => [])).state, 'failure');
});

test('a comment that has to go fails, with our reason and never Claude’s', async () => {
	/** @type {Files} */ const change = { 'js/c.js': '// Browsers need this. It opens the secret door.\nx\n' };
	const verdict = await reviewedFor(comments, change, () => [
		{ why: 'not true', proof: 'secret of the puzzle', place: at('js/c.js', 1, 1) },
	]);
	assert.equal(verdict.state, 'failure');
	assert.deepEqual(verdict.findings[0].places, [at('js/c.js', 1, 1)]);
	assert.match(verdict.findings[0].instead ?? '', /isn’t so/);
	assert(!JSON.stringify(verdict).includes('secret'));
	assert.equal((await reviewedFor(comments, change, () => [])).state, 'success');
});

test('Claude is asked about comments only when the change adds one in words', async () => {
	for (const text of ['/** @param {number} x */\nconst f = 1;\n', 'const a = 1;\n'])
		assert.equal((await reviewedFor(comments, { 'js/c.js': text }, NEVER)).state, 'success');
	for (const [path, text] of [
		['js/c.js', 'const a = 1; // the first\n'],
		['js/c.js', '/**\n * Gives null when nothing fits.\n */\n'],
		['.github/workflows/c.yml', 'on: push # every time\n'],
		['c.css', '/* wide */\n'],
		['c.html', '<!-- the menu -->\n'],
		['js/c.js', '/** @type {number} */ let a = 1; // do not remove\n'],
		['js/c.js', '/*\nold = 1;\n*/\n'],
		['c.html', '<!--\nthe menu\n-->\n'],
	]) {
		let wasAsked = false;
		await reviewedFor(comments, { [path]: text }, () => {
			wasAsked = true;
			return [];
		});
		assert(wasAsked, `${path}: ${text}`);
	}
});

test('when one review gets no answer, the other still counts', async () => {
	const verdicts = await withChange({ start: START, change: [{ 'js/c.js': '// See https://example.com\n' }] }, (repo) =>
		review(repo, 'main', 'change', async (question) => {
			if (question === comments) throw new NotReviewed('the limit is reached');
			return [];
		}),
	);
	assert.equal(verdicts[comments.check].state, 'error');
	assert.equal(verdicts[duplicates.check].state, 'success');
});

/** @typedef {import('../tools/github.mjs').GitHub} GitHub */
/** @typedef {import('../tools/reviews/report.mjs').Where} Where */
/** @typedef {import('../tools/reviews/verdict.mjs').Verdict} Verdict */
const LATEST = 'abcdef0123456789';
/** @type {Verdict} */ const FINE = { state: 'success', summary: 'fine', findings: [] };

/** @param {(github: GitHub, where: Where) => Promise<void>} act @param {{ commentsOfOthers?: number, approvals?: object[] }} [holds] */
async function statusesAndCommentsAfter(act, { commentsOfOthers = 0, approvals } = {}) {
	const byBot = { login: 'github-actions[bot]' },
		old = QUESTIONS.map(({ check }, i) => ({ id: 1 + i, user: byBot, body: `${markOf(check)} old` })),
		quoted = { id: 50, user: { login: 'someone' }, body: `${markOf(duplicates.check)} quoted` },
		others = Array.from({ length: commentsOfOthers }, (_, i) => ({ ...quoted, id: 100 + i }));
	/** @type {Record<string, Record<string, string>>} */ const stateOf = {};
	const { github, comments } = pretendGitHub({ latest: LATEST, comments: [...others, ...old, quoted], approvals });
	await act(
		{
			...github,
			post: async (path, body) => {
				if (path.startsWith('/statuses/')) (stateOf[path.slice('/statuses/'.length)] ??= {})[body.context] = body.state;
				else await github.post(path, body);
			},
		},
		{ pull: 7, page: 'https://x/r', ...RUN },
	);
	return { stateOf, comments: comments.map((c) => c.body).slice(commentsOfOthers) };
}
/** @param {Record<string, Verdict> | null} verdicts @param {{ pushed?: string, commentsOfOthers?: number }} [when] */
const reported = (verdicts, { pushed, commentsOfOthers } = {}) =>
	statusesAndCommentsAfter((github, where) => report(github, where, verdicts && { head: 'read', verdicts }, pushed), {
		commentsOfOthers,
	});
/** @param {string} state */
const everyCheck = (state) => Object.fromEntries(QUESTIONS.map(({ check }) => [check, state]));

test('each review has its own status on the commit that was read, and its own comment', async () => {
	/** @type {Verdict} */ const twice = {
		state: 'failure',
		summary: '1 place',
		findings: [{ places: [at('js/c.js', 4, 6), at('js/b.js', 1, 2)] }],
	};
	const { stateOf, comments: said } = await reported(
		{ [duplicates.check]: twice, [comments.check]: FINE },
		{ pushed: 'other' },
	);
	assert.deepEqual(stateOf, { read: { [duplicates.check]: 'failure', [comments.check]: 'success' } });
	assert.equal(said.length, 2);
	assert(said[1].startsWith(markOf(duplicates.check)) && said[1].includes('https://x/r/blob/read/js/c.js#L4-L6'));
});

test('a comment that has to go comes with what to do instead', async () => {
	/** @type {Verdict} */ const needless = {
		state: 'failure',
		summary: '1 comment has to go',
		findings: [{ places: [at('js/c.js', 4, 4)], instead: 'delete it' }],
	};
	const { comments: said } = await reported({ [duplicates.check]: FINE, [comments.check]: needless });
	assert(said.at(-1)?.includes('[js/c.js:4](https://x/r/blob/read/js/c.js#L4-L4): delete it.'));
	const [, workflow] = /actions\/workflows\/([\w.-]+)/.exec(said.at(-1) ?? '') ?? [];
	assert(existsSync(new URL(`../.github/workflows/${workflow}`, import.meta.url)), 'the way to review it again exists');
});

test('a pass clears the old comments, and a review that broke off blocks', async () => {
	const passed = { [duplicates.check]: FINE, [comments.check]: FINE };
	assert.deepEqual((await reported(passed)).stateOf, { read: everyCheck('success') });
	assert.equal((await reported(passed)).comments.length, 1);
	assert.equal((await reported(passed, { commentsOfOthers: 150 })).comments.length, 1);
	assert.deepEqual((await reported(null, { pushed: 'pushed' })).stateOf, { pushed: everyCheck('error') });
	assert.deepEqual((await reported(null)).stateOf, { [LATEST]: everyCheck('error') });
	assert.equal((await reported({ [duplicates.check]: FINE })).stateOf.read[comments.check], 'error');
});

test('the owner accepts the latest commit, and nothing pushed after it', async () => {
	assert.deepEqual(
		(await statusesAndCommentsAfter((github, where) => accept(github, where, LATEST.slice(0, 10)))).stateOf,
		{ [LATEST]: everyCheck('success') },
	);
	for (const commit of ['0123456789', 'abc', '']) {
		const { stateOf } = await statusesAndCommentsAfter((github, where) =>
			assert.rejects(accept(github, where, commit)),
		);
		assert.deepEqual(stateOf, {});
	}
});

test('nothing is accepted unless the owner approved this very run', async () => {
	for (const approvals of NOT_APPROVED) {
		const { stateOf } = await statusesAndCommentsAfter(
			(github, where) => assert.rejects(accept(github, where, LATEST), /did not approve/),
			{ approvals },
		);
		assert.deepEqual(stateOf, {});
	}
});

test('a token pasted with the line break of a terminal still works', async () => {
	process.env.CLAUDE_CODE_OAUTH_TOKEN = 'first\nsecond\n';
	const script = `[ "$CLAUDE_CODE_OAUTH_TOKEN" = firstsecond ] && echo '${JSON.stringify(answer)}'`;
	try {
		assert.deepEqual(await askPretendClaude(script), []);
	} finally {
		delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
	}
});

test('measuring counts what was caught, missed and wrongly flagged', () => {
	const files = new Map([['a.js', { lines: ['bad', 'good', 'worse'], added: new Set([1, 2, 3]) }]]),
		change = { files, changesReviewer: false },
		spot = (/** @type {string} */ text) => ({ file: 'a.js', text }),
		found = (/** @type {number[]} */ ...lines) => lines.map((line) => ({ places: [at('a.js', line, line)] }));
	const mixed = { planted: [[spot('bad')], [spot('worse')]], innocent: [spot('good')] },
		clean = { planted: [], innocent: [spot('good')] },
		pairOfPlaces = { planted: [[spot('bad'), spot('worse')]], innocent: [] };
	const good = { missed: 0, wrong: 0, isGood: true };
	assert.deepEqual(judge(mixed, change, found(1, 3)), { ...good, caught: 2 });
	assert.deepEqual(judge(mixed, change, found(1, 2)), { caught: 1, missed: 1, wrong: 1, isGood: false });
	assert.deepEqual(judge(clean, change, []), { ...good, caught: 0 });
	assert.deepEqual(judge(clean, change, found(1)), { caught: 0, missed: 0, wrong: 1, isGood: false });
	assert.equal(judge(pairOfPlaces, change, [{ places: [at('a.js', 1, 3)] }]).caught, 0, 'one place is no pair');
	const bothPlaces = { places: [at('a.js', 3, 3), at('a.js', 1, 1)] };
	assert.deepEqual(judge(pairOfPlaces, change, [bothPlaces]), { ...good, caught: 1 });
	assert.equal(judge(pairOfPlaces, change, [bothPlaces, ...found(2)]).isGood, false, 'a report nobody planted');
});
