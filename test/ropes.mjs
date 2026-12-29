// A small game, and a room called ropes that comes to it.
import { judge } from '../tools/designs/judge.mjs';
import { withChange } from './repository.mjs';
/** @import { Files } from './repository.mjs' */

export const ROPES = 'js/rooms.SPOILERS/ropes';
export const GAME = {
	'js/hands.js': '/** @param {number} speed */\nexport const reach = (speed) => speed * 2;\n',
	'js/sound.js': 'export const ring = () => 1;\n',
	'js/room.ts': 'export type Room = { readonly name: string };\n',
	'js/rooms.SPOILERS/rooms.js': "import { cell } from './cell/room.js';\nexport const ROOMS = { cell };\n",
	'js/rooms.SPOILERS/cell/room.js': 'export const cell = 1;\n',
	'game.css': 'body {}\n',
	'README.md': 'hello\n',
};
export const PAGE = `# Ropes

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
export const APPROVED = { ...GAME, 'designs/ropes.md': PAGE };
export const PLAYABLE = {
	'js/rooms.SPOILERS/rooms.js':
		"import { cell } from './cell/room.js';\nimport { ropes } from './ropes/room.js';\nexport const ROOMS = { cell, ropes };\n",
	[`${ROPES}/room.js`]: 'export const ropes = 1;\n',
};
export const KEPT = { 'test/ropes.test.mjs': "test('ropes stay', () => {});\n" };
export const FASTER = { 'js/hands.js': '/** @param {number} speed */\nexport const reach = (speed) => speed * 3;\n' };
export const GRIP = { 'js/hands.js': `${GAME['js/hands.js']}export const grip = () => 1;\n` };

/** @param {Files} start @param {Files[]} change */
export const judged = (start, ...change) => withChange({ start, change }, (repo) => judge(repo, 'main', 'change'));
/** @param {Files} start @param {Files[]} change */
export const stateOf = async (start, ...change) => (await judged(start, ...change)).state;
