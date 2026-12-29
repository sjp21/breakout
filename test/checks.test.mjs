import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { copiesIn } from '../tools/copies.mjs';
import { partsOf, verdictOf } from '../tools/mutate.mjs';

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

/** @type {{ what: string, file: string, code: string, says: RegExp }[]} */
const CROSSINGS = [
	{
		what: 'shared rules use graphics',
		file: 'js/turn.js',
		code: `import { vec } from './shape.js';`,
		says: /Rules know nothing/,
	},
	{
		what: 'shared rules use sound',
		file: 'js/game.js',
		code: `import { sound } from './sound.js';`,
		says: /Rules know nothing/,
	},
	{
		what: 'the rules of a room use three',
		file: 'js/rooms.SPOILERS/cell/rules.js',
		code: `import * as THREE from 'three';`,
		says: /Rules know nothing/,
	},
	{
		what: 'the rules of a room use its scene',
		file: 'js/rooms.SPOILERS/clot/rules.js',
		code: `import { build } from './scene.js';`,
		says: /Rules know nothing/,
	},
	{
		what: 'the words of a room use the page',
		file: 'js/rooms.SPOILERS/clot/words.js',
		code: `import { el } from '../../page.js';`,
		says: /Rules know nothing/,
	},
	{
		what: 'the rules name a type of the graphics',
		file: 'js/solver.js',
		code: `/** @import { Stage } from './stage.js' */`,
		says: /Rules know nothing/,
	},
	{ what: 'the rules use the browser', file: 'js/game.js', code: `document.title = '';`, says: /not defined/ },
	{
		what: 'the rules of a room use the browser',
		file: 'js/rooms.SPOILERS/cell/rules.js',
		code: `window.close();`,
		says: /not defined/,
	},
	{
		what: 'the rules find the browser another way',
		file: 'js/lists.js',
		code: `globalThis.close();`,
		says: /Rules know nothing/,
	},
	{
		what: 'a room uses another room',
		file: 'js/rooms.SPOILERS/cell/scene.js',
		code: `import { Body } from '../clot/body.js';`,
		says: /only its own files/,
	},
	{
		what: 'a new room uses another room',
		file: 'js/rooms.SPOILERS/new/scene.js',
		code: `import { cell } from '../cell/room.js';`,
		says: /only its own files/,
	},
	{
		what: 'a room names a type of another room',
		file: 'js/rooms.SPOILERS/cell/door.js',
		code: `/** @import { Clot } from '../clot/clot.ts' */`,
		says: /only its own files/,
	},
	{
		what: 'a room names such a type inside another type',
		file: 'js/rooms.SPOILERS/cell/door.js',
		code: `/** @type {import('../clot/clot.ts').Clot[]} */ export const x = [];`,
		says: /only its own files/,
	},
	{
		what: 'a type file names a type of another room',
		file: 'js/rooms.SPOILERS/cell/cell.ts',
		code: `import type { Clot } from '../clot/clot.ts';`,
		says: /types of a room/,
	},
	{
		what: 'a room uses the list of rooms',
		file: 'js/rooms.SPOILERS/cell/scene.js',
		code: `import { ROOMS } from '../rooms.js';`,
		says: /only its own files/,
	},
	{
		what: 'the list of rooms goes around room.js',
		file: 'js/rooms.SPOILERS/rooms.js',
		code: `import { rules } from './cell/rules.js';`,
		says: /only through its room\.js/,
	},
	{
		what: 'the page goes into a room',
		file: 'js/main.js',
		code: `import { cell } from './rooms.SPOILERS/cell/room.js';`,
		says: /only through ROOMS/,
	},
	{
		what: 'shared graphics use a room',
		file: 'js/cave.js',
		code: `import { props } from './rooms.SPOILERS/cell/props.js';`,
		says: /know no room/,
	},
	{
		what: 'shared graphics use the list of rooms',
		file: 'js/stage.js',
		code: `import { ROOMS } from './rooms.SPOILERS/rooms.js';`,
		says: /know no room/,
	},
	{
		what: 'the interface names a room',
		file: 'js/room.ts',
		code: `import type { Cell } from './rooms.SPOILERS/cell/cell.ts';`,
		says: /no particular room/,
	},
	{
		what: 'the interface names the stage, which builds on it',
		file: 'js/room.ts',
		code: `import type { Stage } from './stage.js';`,
		says: /not the stage/,
	},
	{
		what: 'shared graphics name a type of the interface',
		file: 'js/motion.js',
		code: `/** @import { Kind } from './room.ts' */`,
		says: /know no room/,
	},
	{
		what: 'shared graphics name a type of the stage',
		file: 'js/hands.js',
		code: `/** @import { Stage } from './stage.js' */`,
		says: /know no room/,
	},
	{
		what: 'graphics name a type of what builds on them',
		file: 'js/shape.js',
		code: `/** @import { Tissue } from './rock.js' */`,
		says: /builds on it/,
	},
	{
		what: 'the page goes around the stage',
		file: 'js/table.js',
		code: `import { Hands } from './hands.js';`,
		says: /only through js\/stage\.js/,
	},
	{
		what: 'the page uses three',
		file: 'js/main.js',
		code: `import * as THREE from 'three';`,
		says: /only through js\/stage\.js/,
	},
	{
		what: 'the page names a type behind the stage',
		file: 'js/table.js',
		code: `/** @import { Prop } from './props.js' */`,
		says: /only through js\/stage\.js/,
	},
	{
		what: 'graphics use the page',
		file: 'js/hands.js',
		code: `import { $ } from './page.js';`,
		says: /know no room, rules or page/,
	},
	{
		what: 'graphics use what builds on them',
		file: 'js/shape.js',
		code: `import { relief } from './rock.js';`,
		says: /builds on it/,
	},
	{
		what: 'files of a room import each other',
		file: 'js/rooms.SPOILERS/cell/roots.js',
		code: `import { Door } from './door.js';`,
		says: /circle/,
	},
	{
		what: 'a passed on export crosses',
		file: 'js/rooms.SPOILERS/cell/props.js',
		code: `export * from '../clot/props.js';`,
		says: /only its own files/,
	},
	{
		what: 'an import while running crosses',
		file: 'js/rooms.SPOILERS/cell/props.js',
		code: `export const x = () => import('../clot/props.js');`,
		says: /only its own files/,
	},
	{
		what: 'an import hides its path',
		file: 'js/rooms.SPOILERS/cell/props.js',
		code: `export const x = (y) => import(y);`,
		says: /plain string/,
	},
	{ what: 'a type file is loaded', file: 'js/turn.js', code: `import { Kind } from './room.ts';`, says: /@import/ },
	{
		what: 'the game uses a test',
		file: 'js/stage.js',
		code: `import { open } from '../test/page/page.mjs';`,
		says: /may not import/,
	},
	{ what: 'the game uses a package', file: 'js/stage.js', code: `import pad from 'left-pad';`, says: /may not import/ },
	{
		what: 'a test goes behind the page',
		file: 'test/new.test.mjs',
		code: `import { Stage } from '../js/stage.js';`,
		says: /running page/,
	},
	{
		what: 'a room uses what is there for the tests',
		file: 'js/rooms.SPOILERS/cell/door.js',
		code: `window.game.stage.set.view.shake(1);`,
		says: /for the tests only/,
	},
	{
		what: 'the game uses what the stage keeps for the tests',
		file: 'js/table.js',
		code: `export const x = (stage) => (stage.forTests.time = 0);`,
		says: /for the tests only/,
	},
	{
		what: 'a room reaches the whole cave through a thing of its own',
		file: 'js/rooms.SPOILERS/cell/door.js',
		code: `export const clear = (stone) => stone.parent?.clear();`,
		says: /whoever put it there/,
	},
	{
		what: 'a room walks up from a thing of its own',
		file: 'js/rooms.SPOILERS/cell/door.js',
		code: `export const clear = (stone) => stone.traverseAncestors((all) => all.clear());`,
		says: /whoever put it there/,
	},
	{ what: 'an error disappears', file: 'js/save.js', code: `try { close(); } catch {}`, says: /Empty block/ },
	{ what: 'a new shared file has no part', file: 'js/new.js', code: `export const x = 1;`, says: /Add it to MODULES/ },
];
for (const { what, file, code, says } of CROSSINGS) {
	test(`noticed: ${what}`, async () => {
		const found = await complaints(file, code);
		assert.equal(found.length, 1, found.join('\n'));
		assert.match(found[0], says);
	});
}

/** @type {Record<string, string>} */
const WAYS_TO_IMPORT = {
	'over several lines': `import {\n\tx,\n} from './NEXT.js';`,
	'after something else on the line': `/* first */ import { x } from './NEXT.js';`,
	'while running': `function later() {\n\tconst x = 1;\n\treturn import('./NEXT.js');\n}`,
	'as a type': `/** @import { X } from './NEXT.js' */`,
	'as a type on a line of its own': `/**\n * @import { X } from\n * './NEXT.js'\n */`,
	'around a comment': `import { x } from /* the next */ './NEXT.js';`,
	'as a type inside another type': `/** @type {import('./NEXT.js').X[]} */ export const x = [];`,
};
for (const [how, code] of Object.entries(WAYS_TO_IMPORT)) {
	test(`noticed: three files import each other ${how}`, async () => {
		const cwd = mkdtempSync(join(tmpdir(), 'circle-'));
		const room = 'js/rooms.SPOILERS/new';
		mkdirSync(join(cwd, room), { recursive: true });
		for (const [file, next] of ['ab', 'bc', 'ca'])
			writeFileSync(join(cwd, room, `${file}.js`), code.replace('NEXT', next));
		const overrideConfigFile = fileURLToPath(new URL('../eslint.config.mjs', import.meta.url));
		const files = await new ESLint({ cwd, overrideConfigFile }).lintFiles([room]);
		rmSync(cwd, { recursive: true });
		assert.equal(files.length, 3);
		for (const { filePath, messages } of files)
			assert.ok(
				messages.some(({ message }) => /in a circle/.test(message)),
				filePath,
			);
	});
}

test('a new room, its rules and its tests can use what they need', async () => {
	const scene = `import * as THREE from 'three';\nimport { vec } from '../../shape.js';\nimport { rules } from './rules.js';\n/** @import { StageSet } from '../../room.ts' */`;
	assert.deepEqual(await complaints('js/rooms.SPOILERS/new/scene.js', scene), []);
	assert.deepEqual(
		await complaints(
			'js/rooms.SPOILERS/new/rules.js',
			`import { pick } from '../../lists.js';\nimport { words } from './words.js';`,
		),
		[],
	);
	assert.deepEqual(
		await complaints(
			'test/new.test.mjs',
			`import { rules } from '../js/rooms.SPOILERS/new/rules.js';\n/** @import { Stage } from '../js/stage.js' */`,
		),
		[],
	);
});

test('the rules have no clock and no dice of their own', async () => {
	for (const file of ['js/turn.js', 'js/rooms.SPOILERS/cell/rules.js', 'js/rooms.SPOILERS/clot/words.js']) {
		assert.equal((await complaints(file, 'export const late = () => Date.now();')).length, 1, `${file}, clock`);
		assert.equal((await complaints(file, 'export const luck = () => Math.random();')).length, 1, `${file}, dice`);
	}
	assert.deepEqual(await complaints('js/air.js', 'export const luck = () => Math.random();'), []);
});

test('a comment that excuses something is refused', async () => {
	for (const excuse of ['a workaround until the rules are fixed', 'good enough for now', 'temporary, until round 3'])
		assert.equal((await complaints('js/air.js', `/** Browsers: ${excuse} */\nexport const x = 1;`)).length, 1, excuse);
});

/** @param {string} code */
const refusesTheComment = async (code, file = 'js/air.js') =>
	(await complaints(file, code)).some((message) => /^Say it with a name/.test(message));

test('a comment in words is refused, wherever it hides', async () => {
	for (const code of [
		'// Adds the two numbers.\nexport const add = 1;',
		'/** Adds the two numbers. */\nconst add = 1;',
		'/** @param {number} x how far it has to go */\nconst go = (x) => x;',
		'const a = 1; // the first\n',
		'/* const old = 1; */',
		'// IMPORTANT: do not remove',
		'// Run: node x.mjs\n\n// Adds the two numbers.',
		'const a = 1; // Browsers need this.\n// Adds the two numbers.',
		'export class A {\n\t/** Kept. It is odd. */\n\t#b() {}\n}',
		'class A {\n\t/** Null when it is over. */\n\tb() {}\n}',
		'// {Adds the two numbers.}',
		'// @do-not-remove-this',
		'/** Kept here on purpose. */\n\nconst a = 1;\nexport const b = 1;',
	])
		assert(await refusesTheComment(code), code);
	assert(await refusesTheComment('// What a room is.\nexport type Room = 1;', 'js/room.ts'));
});

test('types, promises of an export, how to run a script, links and the quirks of others may stay', async () => {
	for (const code of [
		"/** @import { Triple, Way } from './shape.js' */",
		'/** @template {string} T, U @param {{ readonly [K in T]: { a: U } }} record @param {T} [name] @returns {name is T} */\nconst f = 1;',
		'/** @typedef {{ a: number }} Thing */\n/** @type {Map<string, () => void>} */ const m = new Map();',
		'/** @template const T @arg {{ a: { b: { c: { d: { e: { f: 1 } } } } } }} a */\nconst f = 1;',
		'export class A {\n\t/** Null when it is over. @param {number} x */\n\tstatic b(x) {}\n}',
		'/** Gives null when nothing fits. */\nexport const fit = 1;',
		'// See https://example.com/issue/1',
		'// Safari and other browsers keep\n// the sound off until a click.',
	])
		assert(!(await refusesTheComment(code)), code);
	assert(!(await refusesTheComment("export type Home = 'http://home/here it is';", 'js/room.ts')));
	assert(!(await refusesTheComment('// Run: node tools/look.mjs <file>', 'tools/look.mjs')));
	assert(!(await refusesTheComment('/** Throws when it is not possible. */\nexport type Act = 1;', 'js/room.ts')));
});

test('the parts of the mutation test break every file once, and share the work', () => {
	const files = [264, 230, 34, 19, 6, 1].map((count) => ({ breaks: Array.from({ length: count }, (_, i) => i) }));
	const sizes = partsOf(files, 3).map((part) => part.map(({ breaks }) => breaks.length));
	assert.deepEqual(sizes, [[264], [230], [34, 19, 6, 1]]);
	assert.deepEqual(new Set(partsOf(files, 2).flat()), new Set(files));
});

test('a break counts as caught only when a test or the game noticed it', async () => {
	const desk = mkdtempSync(join(tmpdir(), 'verdict-'));
	/** @param {string} game */
	const verdict = (game) => {
		writeFileSync(join(desk, 'js/game.js'), game);
		return verdictOf(desk, 'game.test.mjs', 1);
	};
	try {
		mkdirSync(join(desk, 'js'));
		writeFileSync(join(desk, 'package.json'), '{ "type": "module" }');
		writeFileSync(
			join(desk, 'game.test.mjs'),
			`import assert from 'node:assert/strict';
			import test from 'node:test';
			import { play } from './js/game.js';
			test('it plays', () => assert.equal(play().score.length, 1));`,
		);
		assert.equal(await verdict(`export const play = () => ({ score: 'a' });`), 'no test noticed');
		assert.equal(await verdict(`export const play = () => ({ score: 'ab' });`), 'a test failed');
		assert.equal(await verdict(`export const play = () => { throw Error('impossible move'); };`), 'the game threw');
		assert.equal(await verdict(`export const play = () => { for (;;); };`), 'it never finished');
		assert.equal(await verdict(`export const play = () => ({});`), 'the test itself broke');
		assert.equal(await verdict(`export const play = () => ({ score: );`), 'the test itself broke');
		assert.equal(await verdict(`export const play = later;`), 'the test itself broke');
	} finally {
		rmSync(desk, { recursive: true });
	}
});
