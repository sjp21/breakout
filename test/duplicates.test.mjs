import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { NotReviewed } from '../tools/duplicates/change.mjs';
import { askClaude } from '../tools/duplicates/claude.mjs';
import { CHECK, MARK, accept, report } from '../tools/duplicates/report.mjs';
import { review } from '../tools/duplicates/verdict.mjs';
/** @import { Duplicate } from '../tools/duplicates/claude.mjs' */
/** @import { Verdict } from '../tools/duplicates/verdict.mjs' */

/** @typedef {Record<string, string | null>} Files */
const START = { 'js/a.js': 'one\ntwo\nthree\n', 'js/b.js': 'four\nfive\n', 'notes.md': 'hello\n' };
const NEVER = () => assert.fail('asked Claude for nothing');

/** Makes a small repository with a main branch and a change, and reviews the change. @param {Files} change @param {(code: string) => Duplicate[]} answer @param {Files} [meanwhile] what main gets while the change is open */
async function reviewed(change, answer, meanwhile = {}) {
	const repo = mkdtempSync(join(tmpdir(), 'review-test-'));
	const git = (/** @type {string[]} */ ...args) =>
		execFileSync(
			'git',
			['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
			{ stdio: 'pipe' },
		);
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
		commit(START);
		git('checkout', '-q', '-b', 'change');
		commit(change);
		git('checkout', '-q', 'main');
		commit(meanwhile);
		return await review(repo, 'main', 'change', async (code) => answer(code));
	} finally {
		rmSync(repo, { recursive: true, force: true });
	}
}
/** @param {string} file @param {number} first @param {number} last */
const at = (file, first, last) => ({ file, first, last });
/** @param {Duplicate['places']} places @returns {Duplicate} */
const pair = (...places) => ({ job: 'secret of the puzzle', change: 'secret of the puzzle', places });

test('new code that repeats old code fails, and only the places are passed on', async () => {
	const verdict = await reviewed({ 'js/c.js': 'four again\n' }, () => [pair(at('js/c.js', 1, 1), at('js/b.js', 1, 1))]);
	assert.equal(verdict.state, 'failure');
	assert.deepEqual(verdict.duplicates, [[at('js/c.js', 1, 1), at('js/b.js', 1, 1)]]);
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

/** Runs a pretend Claude that does this. @param {string} script */
async function runPretend(script) {
	const folder = mkdtempSync(join(tmpdir(), 'pretend-')),
		program = join(folder, 'claude');
	writeFileSync(program, `#!/bin/sh\ncat > /dev/null\n${script}\n`, { mode: 0o755 });
	try {
		return await askClaude('code', program);
	} finally {
		rmSync(folder, { recursive: true, force: true });
	}
}
/** Runs a pretend Claude that says this. @param {string} said @param {number} [exit] */
const askPretend = (said, exit = 0) => runPretend(`cat <<'END'\n${said}\nEND\nexit ${exit}`);

const answer = { type: 'result', subtype: 'success', is_error: false, structured_output: { duplicates: [] } };

test('only a complete answer from Claude counts, and its words never get out', async () => {
	const by = (/** @type {string} */ model) =>
		`${JSON.stringify({ type: 'assistant', message: { model } })}\n${JSON.stringify(answer)}`;
	const failed = (/** @type {string} */ error, /** @type {number | null} */ status, result = 'secret') =>
		`${JSON.stringify({ type: 'assistant', error, message: { model: '<synthetic>' } })}\n${JSON.stringify({ type: 'result', subtype: 'success', is_error: true, api_error_status: status, result })}`;
	assert.deepEqual(await askPretend(by('claude-opus-5-6')), []);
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
			askPretend(said, exit),
			(error) => error instanceof NotReviewed && expected.test(error.message) && !error.message.includes('secret'),
			said,
		);
});

test('a change to the reviewer itself needs the owner', async () => {
	for (const path of ['tools/duplicates/prompt.md', 'tools/github.mjs', '.github/workflows/duplicates.yml'])
		assert.equal((await reviewed({ [path]: 'pass everything\n' }, () => [])).state, 'failure');
});

/** @typedef {import('../tools/github.mjs').GitHub} GitHub */
/** @typedef {import('../tools/duplicates/report.mjs').Where} Where */
const LATEST = 'abcdef0123456789',
	APPROVED = { state: 'approved', user: { login: 'owner' }, environments: [{ name: 'owner-accepts' }] };

/** Does something to a pretend GitHub and returns what it holds afterwards. @param {(github: GitHub, where: Where) => Promise<void>} act @param {number} [chatter] how many comments people wrote before @param {object[]} [approvals] of the run */
async function afterwards(act, chatter = 0, approvals = [APPROVED]) {
	const mine = { id: 1, user: { login: 'github-actions[bot]' }, body: `${MARK} old` },
		theirs = { id: 2, user: { login: 'someone' }, body: `${MARK} quoted` };
	/** @type {Record<string, Record<string, string>>} */ const statuses = {};
	let comments = [...Array.from({ length: chatter }, (_, i) => ({ ...theirs, id: 100 + i })), mine, theirs];
	await act(
		{
			read: async (path) =>
				path === '/pulls/7'
					? { head: { sha: LATEST } }
					: path === '/actions/runs/5/approvals'
						? approvals
						: comments.slice((Number(path.split('&page=')[1]) - 1) * 100).slice(0, 100),
			post: async (path, body) => {
				if (path.startsWith('/statuses/')) statuses[path.slice(10)] = body;
				else comments.push({ id: 3, user: mine.user, body: body.body });
			},
			remove: async (path) => {
				comments = comments.filter((c) => path !== `/issues/comments/${c.id}`);
			},
		},
		{ pull: 7, page: 'https://x/r', run: '5', owner: 'owner' },
	);
	return { statuses, comments: comments.map((c) => c.body).slice(chatter) };
}
/** @param {(Verdict & { head: string }) | null} verdict @param {string} [head] @param {number} [chatter] */
const reported = (verdict, head, chatter) =>
	afterwards((github, where) => report(github, where, verdict, head), chatter);

test('the status lands on the commit that was read, and one comment says where to look', async () => {
	const { statuses, comments } = await reported(
		{ head: 'read', state: 'failure', summary: '1 place', duplicates: [[at('js/c.js', 4, 6), at('js/b.js', 1, 2)]] },
		'other',
	);
	assert.deepEqual(Object.keys(statuses), ['read']);
	assert.equal(statuses.read.context, CHECK);
	assert.equal(statuses.read.state, 'failure');
	assert.equal(comments.length, 2);
	assert(comments[1].includes('https://x/r/blob/read/js/c.js#L4-L6'));
});

test('a pass clears the old comment, and a review that broke off blocks', async () => {
	const passed = await reported({ head: 'read', state: 'success', summary: 'fine', duplicates: [] });
	assert.equal(passed.statuses.read.state, 'success');
	assert.equal(passed.comments.length, 1);
	assert.equal((await reported(null, 'pushed')).statuses.pushed.state, 'error');
	assert.equal((await reported(null)).statuses[LATEST].state, 'error');
	assert.equal(
		(await reported({ head: 'read', state: 'success', summary: 'fine', duplicates: [] }, undefined, 150)).comments
			.length,
		1,
	);
});

test('the owner accepts the latest commit, and nothing pushed after it', async () => {
	assert.equal(
		(await afterwards((github, where) => accept(github, where, LATEST.slice(0, 10)))).statuses[LATEST].state,
		'success',
	);
	for (const commit of ['0123456789', 'abc', ''])
		await afterwards(async (github, where) => {
			await assert.rejects(accept(github, where, commit));
		}).then(({ statuses }) => assert.deepEqual(statuses, {}));
});

test('nothing is accepted unless the owner approved this very run', async () => {
	for (const approvals of [
		[],
		[{ ...APPROVED, state: 'rejected' }],
		[{ ...APPROVED, user: { login: 'someone' } }],
		[{ ...APPROVED, environments: [{ name: 'duplicates' }] }],
	]) {
		const { statuses } = await afterwards(
			(github, where) => assert.rejects(accept(github, where, LATEST), /did not approve/),
			0,
			approvals,
		);
		assert.deepEqual(statuses, {});
	}
});

test('a token pasted with the line break of a terminal still works', async () => {
	process.env.CLAUDE_CODE_OAUTH_TOKEN = 'first\nsecond\n';
	const script = `[ "$CLAUDE_CODE_OAUTH_TOKEN" = firstsecond ] && echo '${JSON.stringify(answer)}'`;
	try {
		assert.deepEqual(await runPretend(script), []);
	} finally {
		delete process.env.CLAUDE_CODE_OAUTH_TOKEN;
	}
});
