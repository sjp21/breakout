import assert from 'node:assert/strict';
import test from 'node:test';
import { APPROVED, GAME, GRIP, KEPT, PAGE, PLAYABLE, ROPES, judged, stateOf } from './ropes.mjs';
/** @import { Files } from './repository.mjs' */

test('a new room can’t come in before its design', async () => {
	assert.equal(await stateOf(GAME, { [`${ROPES}/rules.js`]: 'export {};\n' }), 'failure');
	assert.equal(await stateOf(GAME, { [`${ROPES}/rules.js`]: 'export {};\n', 'designs/ropes.md': PAGE }), 'failure');
	assert.equal(await stateOf(APPROVED, { [`${ROPES}/rules.js`]: 'export {};\n' }), 'success');
	assert.equal(
		await stateOf(GAME, { 'js/rooms.SPOILERS/cell/room.js': null, [`${ROPES}/room.js`]: 'export const cell = 1;\n' }),
		'failure',
		'renamed',
	);
	for (const [room, file] of [
		['README', 'designs/README.md'],
		['ropes.SPOILERS', 'designs/ropes.SPOILERS.md'],
	]) {
		const start = { ...GAME, [file]: 'x\n' };
		assert.equal(await stateOf(start, { [`js/rooms.SPOILERS/${room}/rules.js`]: 'export {};\n' }), 'failure', room);
	}
});

test('the list of rooms can’t take in a room any other way', async () => {
	const list = GAME['js/rooms.SPOILERS/rooms.js'];
	for (const change of [
		`${list}export const ropes = { rules: 1 };\n`,
		`import { ropes } from './ropes//room.js';\n${list}`,
		`import { ropes } from './ropes/door.js';\n${list}`,
	])
		assert.equal(await stateOf(APPROVED, { 'js/rooms.SPOILERS/rooms.js': change }), 'pending', change);
});

test('a room that opens changes nothing else in the list of rooms', async () => {
	const LIST = 'js/rooms.SPOILERS/rooms.js',
		opened = PLAYABLE[LIST],
		start = { ...APPROVED, 'js/rooms.SPOILERS/cell/room.js': 'export const cell = 1;\nexport const knots = 1;\n' };
	for (const [from, to] of [
		['{ cell }', '{ cell, knots }'],
		['{ cell, ropes }', '{ ropes }'],
		["from './ropes/room.js';", "from './ropes/room.js'; import { knots } from './cell/room.js';"],
		['{ cell, ropes }', '{ cell: ropes, ropes }'],
		['{ ropes }', '{ ropes, knots }'],
	]) {
		assert(opened.includes(from), from);
		assert.equal(await stateOf(start, { ...PLAYABLE, ...KEPT, [LIST]: opened.replace(from, to) }), 'pending', to);
	}
	const typed = "/** @import { CellKind } from './cell/cell.ts' */\n/** @typedef {{ cell: CellKind }} Kinds */\n",
		withTypes = typed
			.replace('\n', "\n/** @import { RopesKind } from './ropes/ropes.ts' */\n")
			.replace('cell: CellKind', 'cell: CellKind, ropes: RopesKind');
	assert.equal(
		await stateOf(
			{ ...APPROVED, [LIST]: GAME[LIST] + typed },
			{ ...PLAYABLE, ...KEPT, [LIST]: opened.replace('{ cell, ropes }', '{\n	cell,\n	ropes,\n}') + withTypes },
		),
		'success',
	);
});

test('a room that is being built changes only the shared files its design lists', async () => {
	const room = { [`${ROPES}/rules.js`]: 'export {};\n' };
	assert.equal(await stateOf(APPROVED, { ...room, ...GRIP }), 'success');
	const another = {
		...APPROVED,
		'designs/knots.md': PAGE.replaceAll('ropes', 'knots').replace('js/hands.js', 'js/sound.js'),
	};
	assert.equal(await stateOf(another, { ...room, 'js/sound.js': '// changed\n' }), 'failure', 'another room’s list');
	const taken = { ...room, 'js/sound.js': null, [`${ROPES}/sound.js`]: GAME['js/sound.js'] };
	assert.equal(await stateOf(APPROVED, taken), 'failure', 'a shared file moved into the room');
	for (const file of ['js/sound.js', 'game.css', 'index.html', 'vendor/three.js', 'js/room.ts', 'js/new.js']) {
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
		{ 'js/new.mjs': 'export const x = 1;\n' },
		{ 'vendor/new.js': 'export const x = 1;\n' },
		{ 'js/hands.js': null, 'js/arms.js': GAME['js/hands.js'] },
		{ 'js/room.ts': 'export type Room = { readonly name: string; readonly climbs: boolean };\n' },
	];
	for (const change of changes) assert.equal(await stateOf(GAME, change), 'pending', JSON.stringify(change));
	const page = { ...GAME, 'index.html': '<p></p>\n', 'vendor/three.js': 'export const x = 1;\n' };
	assert.equal(await stateOf(page, { 'index.html': '<script src="rounds/ropes.js"></script>\n' }), 'pending');
	assert.equal(await stateOf(page, { 'vendor/three.js': 'export const x = 2;\n' }), 'pending');
	assert.equal(await stateOf(APPROVED, GRIP), 'success');
	assert.equal(await stateOf({ ...APPROVED, ...PLAYABLE, ...KEPT }, GRIP), 'pending', 'the round is finished');
});

test('modules nobody could describe never count as unchanged', async () => {
	await assert.rejects(judged({ 'js/a.css': 'a {}\n' }, { 'js/a.css': 'b {}\n' }));
});

test('order, comments and the value of a constant are no connections', async () => {
	const start = {
		...GAME,
		'js/air.js': 'export const FLOOR = -2.3;\nexport const puff = () => 1;\nexport class Dust {\n	fall() {}\n}\n',
	};
	const change = {
		'js/air.js':
			'/** More air. */\nexport const puff = () => 2;\nexport const FLOOR = -2.35;\nexport class Dust {\n	#speed = 1;\n	fall() {\n		this.#speed++;\n	}\n}\n',
	};
	assert.equal(await stateOf(start, change), 'success');
	const words = start['js/air.js'].replace('-2.3', "'low'");
	assert.equal(await stateOf(start, { 'js/air.js': words }), 'pending', 'a number became a word');
	const more = start['js/air.js'].replace('-2.3', '-2.3,\n	fly = () => 1');
	assert.equal(await stateOf(start, { 'js/air.js': more }), 'pending', 'one more in the same line');
});

test('a room becomes playable only when everything its design promises exists', async () => {
	assert.equal(await stateOf(APPROVED, PLAYABLE), 'failure');
	assert.equal(await stateOf(APPROVED, { ...PLAYABLE, ...KEPT }), 'success');
	assert.equal(
		await stateOf(APPROVED, { ...PLAYABLE, 'test/ropes.test.mjs': '// ropes stay\n' }),
		'failure',
		'only a comment',
	);
	const finished = { ...APPROVED, ...PLAYABLE, ...KEPT },
		stricter = PAGE.replace(
			'\n## What the ind',
			`- Ropes are tied or loose: type \`Rope\` in \`${ROPES}/ropes.ts\`\n\n## What the ind`,
		);
	assert.equal(await stateOf(finished, { 'test/ropes.test.mjs': null }), 'failure');
	const redesigned = { ...finished, 'designs/ropes.md': stricter },
		rope = { [`${ROPES}/ropes.ts`]: "export type Rope = 'tied' | 'loose';\n" };
	assert.equal(await stateOf(redesigned, { 'README.md': 'bye\n' }), 'success', 'nothing to do with the room');
	assert.equal(await stateOf(redesigned, { [`${ROPES}/rules.js`]: 'export {};\n' }), 'failure');
	assert.equal(await stateOf(redesigned, rope), 'success');
});
