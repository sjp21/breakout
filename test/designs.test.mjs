import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { judge } from '../tools/designs/judge.mjs';
import { CHECK, approve, report } from '../tools/designs/report.mjs';
import { withChange } from './repository.mjs';
/** @import { Files } from './repository.mjs' */
/** @import { GitHub } from '../tools/github.mjs' */
/** @import { Judged } from '../tools/designs/report.mjs' */

const ROPES = 'js/rooms.SPOILERS/ropes';
const GAME = {
	'js/hands.js': '/** @param {number} speed */\nexport const reach = (speed) => speed * 2;\n',
	'js/sound.js': 'export const ring = () => 1;\n',
	'js/room.ts': 'export type Room = { readonly name: string };\n',
	'js/rooms.SPOILERS/rooms.js': "import { cell } from './cell/room.js';\nexport const ROOMS = { cell };\n",
	'js/rooms.SPOILERS/cell/room.js': 'export const cell = 1;\n',
	'game.css': 'body {}\n',
	'README.md': 'hello\n',
};
const PAGE = `# Ropes

## How it plays

You climb.

## New modules

- \`${ROPES}/rules.js\`: the rules

## Shared files that may change

- \`js/hands.js\`: hands have to hold on

## What enforces each rule

- A rope never vanishes: test \`ropes stay\` in \`test/ropes.test.mjs\`

## What the independent review found

Nothing.
`;
const APPROVED = { ...GAME, 'designs/ropes.md': PAGE };
const PLAYABLE = {
	'js/rooms.SPOILERS/rooms.js':
		"import { cell } from './cell/room.js';\nimport { ropes } from './ropes/room.js';\nexport const ROOMS = { cell, ropes };\n",
	[`${ROPES}/room.js`]: 'export const ropes = 1;\n',
};
const KEPT = { 'test/ropes.test.mjs': "test('ropes stay', () => {});\n" };
const FASTER = { 'js/hands.js': '/** @param {number} speed */\nexport const reach = (speed) => speed * 3;\n' };
const GRIP = { 'js/hands.js': `${GAME['js/hands.js']}export const grip = () => 1;\n` };

/** @param {Files} start @param {Files[]} change */
const judged = (start, ...change) => withChange({ start, change }, (repo) => judge(repo, 'main', 'change'));
/** @param {Files} start @param {Files[]} change */
const stateOf = async (start, ...change) => (await judged(start, ...change)).state;

test('fixes inside the game need no approval', async () => {
	assert.equal(await stateOf(GAME, FASTER), 'success');
	assert.equal(await stateOf(GAME, { 'js/rooms.SPOILERS/cell/room.js': 'export const cell = 2;\n' }), 'success');
	assert.equal(await stateOf(GAME, { 'game.css': 'body { color: red }\n', 'README.md': 'bye\n' }), 'success');
	assert.equal(await stateOf(GAME, { ...FASTER, 'js/rooms.SPOILERS/cell/new.js': 'export {};\n' }), 'success');
});

test('a new room can’t come in before its design', async () => {
	assert.equal(await stateOf(GAME, { [`${ROPES}/rules.js`]: 'export {};\n' }), 'failure');
	assert.equal(await stateOf(GAME, { [`${ROPES}/rules.js`]: 'export {};\n', 'designs/ropes.md': PAGE }), 'failure');
	assert.equal(await stateOf(APPROVED, { [`${ROPES}/rules.js`]: 'export {};\n' }), 'success');
});

test('a design, and every change to it, waits for the owner', async () => {
	const first = await judged(GAME, { 'designs/ropes.md': PAGE });
	assert.equal(first.state, 'pending');
	assert.deepEqual(first.pages, [PAGE], 'the owner has to see the page they approve');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.md': PAGE.replace('climb', 'swing') }), 'pending');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.md': null }), 'pending');
	assert.equal(await stateOf(APPROVED, { 'designs/ropes.SPOILERS.md': 'secret\n' }), 'pending');
});

test('a design that leaves something open isn’t ready for the owner', async () => {
	for (const [from, to] of [
		['test `ropes stay` in `test/ropes.test.mjs`', 'a comment says so'],
		['- A rope never vanishes: test `ropes stay` in `test/ropes.test.mjs`', 'None.'],
		['- `js/hands.js`: hands have to hold on', '- whatever is needed'],
		['- `js/hands.js`: hands have to hold on', '- `js/*.js`: whatever is needed'],
		['`js/hands.js`: hands have to hold on', '`js/hands.js`: '],
		['## What the independent review found\n\nNothing.\n', ''],
		['You climb.\n', ''],
	]) {
		assert(PAGE.includes(from), from);
		assert.equal(await stateOf(GAME, { 'designs/ropes.md': PAGE.replace(from, to) }), 'failure', to || from);
	}
	assert.equal(await stateOf(GAME, { 'designs/ropes.txt': PAGE }), 'failure');
});

test('a room that is being built changes only the shared files its design lists', async () => {
	const room = { [`${ROPES}/rules.js`]: 'export {};\n' };
	assert.equal(await stateOf(APPROVED, { ...room, ...GRIP }), 'success');
	for (const file of ['js/sound.js', 'game.css', 'js/room.ts', 'js/new.js']) {
		const { state, reasons } = await judged(APPROVED, { ...room, [file]: '/* changed */\n' });
		assert.equal(state, 'failure', file);
		assert(reasons[0].includes(file));
	}
});

test('changing how shared modules connect waits for the owner, also without a room', async () => {
	/** @type {Files[]} */ const changes = [
		GRIP,
		{ 'js/hands.js': 'export const reach = () => 2;\n' },
		{ 'js/hands.js': null },
		{ 'js/new.js': 'export const x = 1;\n' },
		{ 'js/room.ts': 'export type Room = { readonly name: string; readonly climbs: boolean };\n' },
	];
	for (const change of changes) assert.equal(await stateOf(GAME, change), 'pending', JSON.stringify(change));
	assert.equal(await stateOf(APPROVED, GRIP), 'success');
	assert.equal(await stateOf({ ...APPROVED, ...PLAYABLE, ...KEPT }, GRIP), 'pending', 'the round is finished');
});

test('a room becomes playable only when everything its design promises exists', async () => {
	assert.equal(await stateOf(APPROVED, PLAYABLE), 'failure');
	assert.equal(await stateOf(APPROVED, { ...PLAYABLE, ...KEPT }), 'success');
	assert.equal(await stateOf({ ...APPROVED, ...PLAYABLE, ...KEPT }, { 'test/ropes.test.mjs': null }), 'failure');
});

test('a sketch never gets in, not even after its marker is gone', async () => {
	assert.equal(await stateOf(APPROVED, { 'SCRAP.md': 'x\n' }), 'failure');
	assert.equal(await stateOf(APPROVED, { 'SCRAP.md': 'x\n' }, { ...FASTER, 'SCRAP.md': null }), 'failure');
});

test('the gates can’t be changed without the owner', async () => {
	for (const file of [
		'.github/workflows/check.yml',
		'.github/workflows/new.yml',
		'tools/designs/judge.mjs',
		'tools/github.mjs',
		'designs/README.md',
	])
		assert.equal(await stateOf(GAME, { [file]: 'x\n' }), 'pending', file);
});

test('a change that conflicts with main can’t pass', async () => {
	const conflict = { start: GAME, change: [FASTER], meanwhile: { 'js/hands.js': 'export const reach = 1;\n' } };
	assert.equal(await withChange(conflict, (repo) => judge(repo, 'main', 'change').state), 'error');
});

test('npm run scrap makes a copy whose work can’t get in', async () => {
	await withChange({ start: APPROVED, change: [] }, (repo) => {
		const sketch = join(repo, '..', 'scrap-ropes-test');
		const git = (/** @type {string} */ folder, /** @type {string[]} */ ...args) =>
			execFileSync('git', ['-C', folder, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { stdio: 'pipe' });
		try {
			git(repo, 'config', 'user.name', 't');
			git(repo, 'config', 'user.email', 't@t');
			git(repo, 'config', 'commit.gpgsign', 'false');
			execFileSync(process.execPath, [fileURLToPath(new URL('../tools/scrap.mjs', import.meta.url)), 'ropes-test'], {
				cwd: repo,
				stdio: 'pipe',
			});
			assert(existsSync(join(sketch, 'js/hands.js')));
			git(sketch, 'rm', '-q', 'SCRAP.md');
			git(sketch, 'commit', '-q', '-m', 'x');
			assert.equal(judge(repo, 'main', 'scrap/ropes-test').state, 'failure');
		} finally {
			rmSync(sketch, { recursive: true, force: true });
		}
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
