// Whether the checks for copied code and for borders between modules still notice what they are there for.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { copiesIn } from '../tools/copies.mjs';

const original = `
export function shelve(books, room) {
  const shelves = [];
  for (const book of books) {
    const shelf = shelves.find((s) => s.free >= book.width);
    if (shelf) shelf.free -= book.width;
    else shelves.push({ free: room - book.width, label: 'new' });
  }
  return shelves.filter((s) => s.free > 2).length;
}`;
const renamed = `
export function pack(crates, hold) {
  const decks = [];
  for (const crate of crates) {
    const deck = decks.find((d) => d.left >= crate.weight);
    if (deck) deck.left -= crate.weight;
    else decks.push({ left: hold - crate.weight, name: 'empty' });
  }
  return decks.filter((d) => d.left > 7).length;
}`;
const similar = `
export function lend(books, reader) {
  const lent = [];
  for (const book of books) {
    if (book.lentTo === null && reader.mayBorrow(book)) lent.push(book);
  }
  for (const book of lent) book.lentTo = reader;
  return lent.length;
}`;
/** @param {string} b */
const copies = (b, a = original) =>
	copiesIn({ 'a.js': a, 'b.js': b }).map(({ how, parts }) => [how, ...parts.map((part) => part.from)]);

test('an exact copy is found, however it is laid out', () => {
	assert.deepEqual(copies(`const other = 1;\n${original}`), [['exact', 2, 3]]);
	assert.deepEqual(copies(original.replaceAll('\n', ' /* moved */ ')), [['exact', 2, 1]]);
});

test('a copy with other names, numbers and strings is found', () => {
	assert.deepEqual(copies(renamed), [['renamed', 2, 2]]);
});

test('a copy is found in the middle of other code, and twice in one file', () => {
	const body = renamed.split('\n').slice(3, 8).join('\n');
	assert.deepEqual(
		copies(
			`class Hold {\n  load(crates, decks, hold) {\n    this.busy = true;\n${body}\n    this.busy = false;\n  }\n}`,
		),
		[['renamed', 4, 4]],
	);
	assert.deepEqual(copiesIn({ 'a.js': original + renamed }).length, 1);
});

test('code that is only similar is not a copy', () => {
	assert.deepEqual(copies(similar), []);
});

test('two lists of facts in the same form are not copies', () => {
	const facts = (/** @type {string} */ word) =>
		`export const ${word} = { ${[...'abcdefghij'].map((c, i) => `${c}: { name: '${word} ${c}', at: [${i}, ${word.length}] }`)} };`;
	assert.deepEqual(copies(facts('lamps'), facts('stones')), []);
});

const eslint = new ESLint({ cwd: fileURLToPath(new URL('..', import.meta.url)) });
/** @param {string} filePath @param {string} code */
async function complaints(filePath, code) {
	const [{ messages }] = await eslint.lintText(code, { filePath });
	return messages.filter(({ ruleId }) => ruleId !== 'no-unused-vars').map(({ message }) => message);
}

/** What is wrong, in which file, with which code, and what the message has to say. @type {[string, string, string, RegExp][]} */
const CROSSINGS = [
	['shared rules use graphics', 'js/turn.js', `import { vec } from './shape.js';`, /Rules know nothing/],
	['shared rules use sound', 'js/game.js', `import { sound } from './sound.js';`, /Rules know nothing/],
	['the rules of a room use three', 'js/rooms/cell/rules.js', `import * as THREE from 'three';`, /Rules know nothing/],
	[
		'the rules of a room use its scene',
		'js/rooms/clot/rules.js',
		`import { build } from './scene.js';`,
		/Rules know nothing/,
	],
	[
		'the words of a room use the page',
		'js/rooms/clot/words.js',
		`import { el } from '../../page.js';`,
		/Rules know nothing/,
	],
	[
		'the rules name a type of the graphics',
		'js/solver.js',
		`/** @import { Stage } from './stage.js' */`,
		/Rules know nothing/,
	],
	['the rules use the browser', 'js/game.js', `document.title = '';`, /not defined/],
	['the rules of a room use the browser', 'js/rooms/cell/rules.js', `window.close();`, /not defined/],
	['the rules find the browser another way', 'js/lists.js', `globalThis.close();`, /Rules know nothing/],
	[
		'a room uses another room',
		'js/rooms/cell/scene.js',
		`import { Body } from '../clot/body.js';`,
		/only its own files/,
	],
	[
		'a new room uses another room',
		'js/rooms/new/scene.js',
		`import { cell } from '../cell/room.js';`,
		/only its own files/,
	],
	[
		'a room names a type of another room',
		'js/rooms/cell/door.js',
		`/** @import { Clot } from '../clot/clot.ts' */`,
		/only its own files/,
	],
	[
		'a room names such a type inside another type',
		'js/rooms/cell/door.js',
		`/** @type {import('../clot/clot.ts').Clot[]} */ export const x = [];`,
		/only its own files/,
	],
	[
		'a type file names a type of another room',
		'js/rooms/cell/cell.ts',
		`import type { Clot } from '../clot/clot.ts';`,
		/types of a room/,
	],
	[
		'a room uses the list of rooms',
		'js/rooms/cell/scene.js',
		`import { ROOMS } from '../rooms.js';`,
		/only its own files/,
	],
	[
		'the list of rooms goes around room.js',
		'js/rooms/rooms.js',
		`import { rules } from './cell/rules.js';`,
		/only through its room\.js/,
	],
	['the page goes into a room', 'js/main.js', `import { cell } from './rooms/cell/room.js';`, /only through ROOMS/],
	['shared graphics use a room', 'js/cave.js', `import { props } from './rooms/cell/props.js';`, /know no room/],
	['shared graphics use the list of rooms', 'js/stage.js', `import { ROOMS } from './rooms/rooms.js';`, /know no room/],
	[
		'the interface names a room',
		'js/room.ts',
		`import type { Cell } from './rooms/cell/cell.ts';`,
		/no particular room/,
	],
	[
		'the page goes around the stage',
		'js/table.js',
		`import { Hands } from './hands.js';`,
		/only through js\/stage\.js/,
	],
	['the page uses three', 'js/main.js', `import * as THREE from 'three';`, /only through js\/stage\.js/],
	[
		'the page names a type behind the stage',
		'js/table.js',
		`/** @import { Prop } from './props.js' */`,
		/only through js\/stage\.js/,
	],
	['graphics use the page', 'js/hands.js', `import { $ } from './page.js';`, /know no room, rules or page/],
	['graphics use what builds on them', 'js/shape.js', `import { relief } from './rock.js';`, /builds on it/],
	['files of a room import each other', 'js/rooms/cell/roots.js', `import { Door } from './door.js';`, /circle/],
	['a passed on export crosses', 'js/rooms/cell/props.js', `export * from '../clot/props.js';`, /only its own files/],
	[
		'an import while running crosses',
		'js/rooms/cell/props.js',
		`export const x = () => import('../clot/props.js');`,
		/only its own files/,
	],
	['an import hides its path', 'js/rooms/cell/props.js', `export const x = (y) => import(y);`, /plain string/],
	['a type file is loaded', 'js/turn.js', `import { Kind } from './room.ts';`, /@import/],
	['the game uses a test', 'js/stage.js', `import { open } from '../test/page/page.mjs';`, /may not import/],
	['the game uses a package', 'js/stage.js', `import pad from 'left-pad';`, /may not import/],
	['a test goes behind the page', 'test/new.test.mjs', `import { Stage } from '../js/stage.js';`, /running page/],
	['a new shared file has no part', 'js/new.js', `export const x = 1;`, /Add it to MODULES/],
];
for (const [what, file, code, says] of CROSSINGS) {
	test(`noticed: ${what}`, async () => {
		const found = await complaints(file, code);
		assert.equal(found.length, 1, found.join('\n'));
		assert.match(found[0], says);
	});
}

test('a new room, its rules and its tests can use what they need', async () => {
	const scene = `import * as THREE from 'three';\nimport { vec } from '../../shape.js';\nimport { rules } from './rules.js';\n/** @import { Set } from '../../stage.js' */`;
	assert.deepEqual(await complaints('js/rooms/new/scene.js', scene), []);
	assert.deepEqual(
		await complaints(
			'js/rooms/new/rules.js',
			`import { pick } from '../../lists.js';\nimport { words } from './words.js';`,
		),
		[],
	);
	assert.deepEqual(
		await complaints(
			'test/new.test.mjs',
			`import { rules } from '../js/rooms/new/rules.js';\n/** @import { Stage } from '../js/stage.js' */`,
		),
		[],
	);
});

test('the rules have no clock and no dice of their own', async () => {
	for (const file of ['js/turn.js', 'js/rooms/cell/rules.js', 'js/rooms/clot/words.js']) {
		assert.equal((await complaints(file, 'export const late = () => Date.now();')).length, 1, `${file}, clock`);
		assert.equal((await complaints(file, 'export const luck = () => Math.random();')).length, 1, `${file}, dice`);
	}
	assert.deepEqual(await complaints('js/air.js', 'export const luck = () => Math.random();'), []);
});

test('a comment that excuses something is refused', async () => {
	for (const excuse of ['a workaround until the rules are fixed', 'good enough for now', 'temporary, until round 3'])
		assert.equal((await complaints('js/air.js', `export const x = 1; // ${excuse}`)).length, 1, excuse);
});
