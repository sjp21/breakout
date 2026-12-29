import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import test from 'node:test';
import { json } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { judge } from '../tools/designs/judge.mjs';
import { CHECK, approve, report } from '../tools/designs/report.mjs';
import { NOT_APPROVED, RUN, pretendGitHub } from './github.mjs';
import { withChange } from './repository.mjs';
import { APPROVED, FASTER, GAME, GRIP, PAGE, ROPES, judged, stateOf } from './ropes.mjs';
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
		['Nothing.\n', 'Nothing.\n\n<!--\n- `js/air.js`: unseen\n-->\n'],
		['Nothing.\n', 'Nothing.\n\n<p hidden>unseen</p>\n'],
		['Nothing.\n', 'Nothing.\n\n## Shared files that may change\n\n- `js/air.js`: a second list\n'],
		['Nothing.\n', 'Nothing.\n\n## Also\n\nMore.\n'],
	]) {
		assert(PAGE.includes(from), from);
		assert.equal(await stateOf(GAME, { 'designs/ropes.md': PAGE.replace(from, to) }), 'failure', to || from);
	}
	assert.equal(await stateOf(GAME, { 'designs/ropes.txt': PAGE }), 'failure');
	assert.equal(await stateOf(GAME, { 'designs/rope-bridge.md': PAGE }), 'failure', 'a name of two words');
	for (const [more, state] of [
		['A `Map<string, Rope>` holds them.', 'pending'],
		['\\`<p hidden>unseen</p>\\`', 'failure'],
		['`<!-- unseen -->`', 'failure'],
	])
		assert.equal(await stateOf(GAME, { 'designs/ropes.md': `${PAGE}\n${more}\n` }), state, more);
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
		'tools/reviews/duplicates/prompt.md',
		'tools/git.mjs',
		'tools/github.mjs',
		'tools/scrap.mjs',
		'tools/copies.mjs',
		'tools/prose.mjs',
		'test/reviews.test.mjs',
		'test/checks.test.mjs',
		'eslint.config.mjs',
		'package.json',
		'.gitattributes',
		'package-lock.json',
		'npm-shrinkwrap.json',
		'.npmrc',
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
			execFileSync('git', ['-C', folder, ...args], { stdio: 'pipe' });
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

const WHERE = { ...RUN, runPage: 'https://x/run' };

test('the verdict lands on the commit that was judged, and no verdict blocks', async () => {
	const { github, statuses } = pretendGitHub();
	await report(github, WHERE, { head: 'abc', state: 'pending', summary: 'Waits' }, 'other');
	await report(github, WHERE, null, 'broken');
	assert.deepEqual(Object.keys(statuses), ['abc', 'broken']);
	assert.deepEqual([statuses.abc.context, statuses.abc.state], [CHECK, 'pending']);
	assert.equal(statuses.broken.state, 'error');
});

test('only the owner’s own approval of this run opens the gate', async () => {
	/** @type {Judged} */ const waiting = { head: 'abc', state: 'pending', summary: 'Waits' };
	const { github, statuses } = pretendGitHub();
	for (const state of /** @type {const} */ (['failure', 'error']))
		await assert.rejects(approve(github, WHERE, { ...waiting, state }));
	assert.deepEqual(statuses, {});
	await approve(github, WHERE, waiting);
	assert.equal(statuses.abc.state, 'success');
	for (const approvals of NOT_APPROVED) {
		const refusing = pretendGitHub({ approvals });
		await assert.rejects(approve(refusing.github, WHERE, waiting));
		assert.deepEqual(refusing.statuses, {});
	}
});

test('the workflow’s own commands judge, show the page and wait for the owner', async () => {
	const { github, statuses } = pretendGitHub();
	const server = createServer(async (request, response) => {
		const path = request.url?.replace('/repos/x/y', '') ?? '';
		if (request.method === 'GET') return response.end(JSON.stringify(await github.read(path)));
		await github.post(path, /** @type {Record<string, string>} */ (await json(request)));
		response.end('{}');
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
			assert.equal(statuses[head].state, 'pending');
			await post({ VERDICT: stdout, ANSWERED: 'yes' });
			assert.equal(statuses[head].state, 'success');
			await post({ HEAD: 'broken' });
			assert.equal(statuses.broken.state, 'error');
		});
	} finally {
		server.close();
	}
});
