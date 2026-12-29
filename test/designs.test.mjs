import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { judge } from '../tools/designs/judge.mjs';
import { CHECK, approve, report } from '../tools/designs/report.mjs';
import { withChange } from './repository.mjs';
import { APPROVED, FASTER, GAME, GRIP, PAGE, ROPES, judged, stateOf } from './ropes.mjs';
/** @import { GitHub } from '../tools/github.mjs' */
/** @import { Judged } from '../tools/designs/report.mjs' */

const run = promisify(execFile);
const tool = (/** @type {string} */ name) => fileURLToPath(new URL(`../tools/${name}`, import.meta.url));

test('fixes inside the game need no approval', async () => {
	assert.equal(await stateOf(GAME, FASTER), 'success');
	assert.equal(await stateOf(GAME, { 'js/rooms.SPOILERS/cell/room.js': 'export const cell = 2;\n' }), 'success');
	assert.equal(await stateOf(GAME, { 'game.css': 'body { color: red }\n', 'README.md': 'bye\n' }), 'success');
	assert.equal(await stateOf(GAME, { ...FASTER, 'js/rooms.SPOILERS/cell/new.js': 'export {};\n' }), 'success');
});

test('a design, and every change to it, waits for the owner', async () => {
	const first = await judged(GAME, { 'designs/ropes.md': PAGE });
	assert.equal(first.state, 'pending');
	assert.deepEqual(first.pages, [PAGE], 'the owner has to see the page they approve');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.md': PAGE.replace('climb', 'swing') }), 'pending');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.md': null }), 'pending');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.SPOILERS.md': 'secret\n' }), 'pending');
	assert.equal(await stateOf(GAME, { 'designs/ropes.md': PAGE, 'README.md': 'bye\n' }), 'failure', 'on its own');
});

test('a design that leaves something open isn’t ready for the owner', async () => {
	for (const [from, to] of [
		['test `ropes stay` in `test/ropes.test.mjs`', 'a comment says so'],
		['- A rope never vanishes: test `ropes stay` in `test/ropes.test.mjs`', 'None.'],
		['- `js/hands.js`: hands have to hold on', '- whatever is needed'],
		['- `js/hands.js`: hands have to hold on', '- `js/*.js`: whatever is needed'],
		['`js/hands.js`: hands have to hold on', '`js/hands.js`: '],
		['`js/hands.js`: hands', '`js/../game.css`: hands'],
		[`- \`${ROPES}/rules.js\`: the rules`, '- some rules'],
		['test `ropes stay` in `test/ropes.test.mjs`', 'comment `ropes stay` in `js/hands.js`'],
		['test `ropes stay` in `test/ropes.test.mjs`', 'test `ropes stay` in `js/ropes.js`'],
		['test `ropes stay` in `test/ropes.test.mjs`', 'check `ropes stay` in `designs/ropes.md`'],
		['## What the independent review found\n\nNothing.\n', ''],
		['You climb.\n', ''],
	]) {
		assert(PAGE.includes(from), from);
		assert.equal(await stateOf(GAME, { 'designs/ropes.md': PAGE.replace(from, to) }), 'failure', to || from);
	}
	assert.equal(await stateOf(GAME, { 'designs/ropes.txt': PAGE }), 'failure');
});

test('what main got in the meantime isn’t held against a change', async () => {
	const history = { start: GAME, change: [{ 'README.md': 'bye\n' }], meanwhile: { ...GRIP, 'designs/ropes.md': PAGE } };
	assert.equal(await withChange(history, (repo) => judge(repo, 'main', 'change').state), 'success');
});

test('a sketch never gets in, not even after its marker is gone', async () => {
	assert.equal(await stateOf(APPROVED, { 'SCRAP.md': 'x\n' }), 'failure');
	assert.equal(await stateOf(APPROVED, { 'SCRAP.md': 'x\n' }, { ...FASTER, 'SCRAP.md': null }), 'failure');
	assert.equal(await stateOf(APPROVED, { 'SCRAP.md': 'x\n' }, { 'SCRAP.md': null }, FASTER), 'failure');
});

test('the checks can’t be changed without the owner', async () => {
	for (const file of [
		'.github/workflows/check.yml',
		'.github/workflows/new.yml',
		'tools/designs/judge.mjs',
		'tools/duplicates/prompt.md',
		'tools/git.mjs',
		'tools/github.mjs',
		'tools/scrap.mjs',
		'tools/copies.mjs',
		'test/checks.test.mjs',
		'eslint.config.mjs',
		'package.json',
		'.gitattributes',
		'designs/README.md',
	])
		assert.equal(await stateOf(GAME, { [file]: 'x\n' }), 'pending', file);
	const listed = { ...GAME, 'designs/ropes.md': PAGE.replace('- `js/hands.js`', '- `eslint.config.mjs`') };
	assert.equal(await stateOf(listed, { 'eslint.config.mjs': 'x\n' }), 'success', 'the design lists it');
});

test('a change that conflicts with main can’t pass', async () => {
	const conflict = { start: GAME, change: [FASTER], meanwhile: { 'js/hands.js': 'export const reach = 1;\n' } };
	assert.equal(await withChange(conflict, (repo) => judge(repo, 'main', 'change').state), 'error');
});

test('npm run scrap makes a copy whose work can’t get in', async () => {
	await withChange({ start: APPROVED, change: [FASTER] }, (repo) => {
		const sketch = join(repo, '..', 'scrap-ropes-test');
		const git = (/** @type {string} */ folder, /** @type {string[]} */ ...args) =>
			execFileSync('git', ['-C', folder, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { stdio: 'pipe' });
		git(repo, 'config', 'user.name', 't');
		git(repo, 'config', 'user.email', 't@t');
		git(repo, 'config', 'commit.gpgsign', 'false');
		execFileSync(process.execPath, [tool('scrap.mjs'), 'ropes-test'], { cwd: repo, stdio: 'pipe' });
		assert(existsSync(join(sketch, 'js/hands.js')));
		git(sketch, 'rm', '-q', 'SCRAP.md');
		git(sketch, 'commit', '-q', '-m', 'x');
		assert.equal(judge(repo, 'main', 'scrap/ropes-test').state, 'failure');
		git(repo, 'checkout', '-q', 'change');
		git(repo, 'merge', '-q', '--no-ff', '-m', 'x', 'scrap/ropes-test');
		assert.equal(judge(repo, 'main', 'change').state, 'failure', 'merged into another branch');
	});
});

const WHERE = { run: '5', runPage: 'https://x/run', owner: 'boss' };
const YES = { state: 'approved', user: { login: 'boss' }, environments: [{ name: 'owner-accepts' }] };
/** Does something to a pretend GitHub and returns the statuses it holds afterwards. @param {(github: GitHub) => Promise<void>} act @param {object[]} [approvals] */
async function statusesAfter(act, approvals = []) {
	/** @type {Record<string, Record<string, string>>} */ const statuses = {};
	await act({
		read: async (path) => (path === '/actions/runs/5/approvals' ? approvals : assert.fail(path)),
		post: async (path, body) => {
			statuses[path.slice('/statuses/'.length)] = body;
		},
		remove: async (path) => assert.fail(path),
	});
	return statuses;
}

test('the verdict lands on the commit that was judged, and no verdict blocks', async () => {
	const waiting = { head: 'abc', state: /** @type {const} */ ('pending'), summary: 'Waits' };
	const { abc } = await statusesAfter((github) => report(github, WHERE, waiting, 'other'));
	assert.deepEqual([abc.context, abc.state], [CHECK, 'pending']);
	assert.equal((await statusesAfter((github) => report(github, WHERE, null, 'other'))).other.state, 'error');
});

test('only the owner’s own approval of this run opens the gate', async () => {
	/** @type {Judged} */ const waiting = { head: 'abc', state: 'pending', summary: 'Waits' };
	assert.equal((await statusesAfter((github) => approve(github, WHERE, waiting), [YES])).abc.state, 'success');
	for (const approvals of [
		[],
		[{ ...YES, state: 'rejected' }],
		[{ ...YES, user: { login: 'someone' } }],
		[{ ...YES, environments: [{ name: 'other' }] }],
	])
		await statusesAfter((github) => assert.rejects(approve(github, WHERE, waiting)), approvals);
	for (const state of /** @type {const} */ (['failure', 'error']))
		await statusesAfter((github) => assert.rejects(approve(github, WHERE, { ...waiting, state })), [YES]);
});

test('the workflow’s own commands judge, show the page and wait for the owner', async () => {
	/** @type {string[]} */ const told = [];
	const server = createServer((request, response) => {
		let body = '';
		request.on('data', (part) => (body += part));
		request.on('end', () => {
			if (request.method === 'POST') told.push(`${request.url?.split('/').at(-1)} ${JSON.parse(body).state}`);
			response.end(JSON.stringify(request.method === 'GET' ? [YES] : {}));
		});
	});
	await new Promise((done) => server.listen(0, '127.0.0.1', () => done(null)));
	const address = server.address();
	assert(address && typeof address === 'object');
	try {
		await withChange({ start: GAME, change: [{ 'designs/ropes.md': PAGE }] }, async (repo) => {
			const NOTES = join(repo, 'notes.md'),
				env = {
					...process.env,
					NOTES,
					GITHUB_API_URL: `http://127.0.0.1:${address.port}`,
					GITHUB_REPOSITORY: 'x/y',
					GITHUB_REPOSITORY_OWNER: WHERE.owner,
					GITHUB_RUN_ID: WHERE.run,
				};
			const { stdout } = await run(process.execPath, [tool('designs/review.mjs'), 'main', 'change'], {
				cwd: repo,
				env,
			});
			const { head, state } = JSON.parse(stdout);
			assert.equal(state, 'pending');
			assert(readFileSync(NOTES, 'utf8').includes('You climb.'));
			const post = (/** @type {object} */ more) =>
				run(process.execPath, [tool('designs/post.mjs')], { env: { ...env, ...more } });
			await post({ VERDICT: stdout });
			await post({ VERDICT: stdout, ANSWERED: 'yes' });
			await post({ HEAD: 'other' });
			assert.deepEqual(told, [`${head} pending`, `${head} success`, 'other error']);
		});
	} finally {
		server.close();
	}
});
