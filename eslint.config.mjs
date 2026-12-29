import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';

// Comments nobody should need: unfinished work, and anything that silences a check.
/** @param {string[]} more */
const noComments = (...more) =>
	/** @type {['error', object]} */ ([
		'error',
		{
			terms: [
				'todo',
				'fixme',
				'hack',
				'xxx',
				'workaround',
				'work around',
				'for now',
				'temporary',
				'temporarily',
				'@ts-ignore',
				'@ts-nocheck',
				'eslint-disable',
				...more,
			],
			location: 'anywhere',
		},
	]);

// What test/page/page.mjs and the game put into the page.
const PAGE = /** @type {const} */ ({
	...globals.browser,
	game: 'readonly',
	run: 'readonly',
	finish: 'readonly',
	still: 'readonly',
	evenDice: 'readonly',
	tap: 'readonly',
});

const SKIPS = '/^(skip|only|todo)$/';
const SKIPPING = [
	`CallExpression[callee.property.name=${SKIPS}]`,
	`MemberExpression[object.name=/^(test|it|describe|suite)$/]:matches([property.name=${SKIPS}], [property.value=${SKIPS}])`,
	`CallExpression > ObjectExpression > Property:matches([key.name=${SKIPS}], [key.value=${SKIPS}])`,
	`ImportSpecifier[imported.name=${SKIPS}]`,
].map((selector) => ({ selector, message: 'Every test runs, every time.' }));

// `any` switches the type check off for whatever it touches. In JavaScript it can only hide in a type comment.
/** @type {import('eslint').Rule.RuleModule} */
const noAny = {
	create: ({ sourceCode, filename, report }) => ({
		Program(node) {
			const message = 'Say what it is instead of any.';
			if (filename.endsWith('.ts') && /\bany\b/.test(sourceCode.text.replace(/\/\*[^]*?\*\/|\/\/.*/g, '')))
				report({ node, message });
			for (const c of sourceCode.getAllComments())
				if (c.loc && /@\w/.test(c.value) && /[{<(|&:,=]\s*any\b|\{\s*[*?]\s*\}/.test(c.value))
					report({ loc: c.loc, message });
		},
	}),
};

// ESLint can't read TypeScript. The .ts files hold only types, which tsc checks, so here only its comments and its text matter.
const commentsOnly = {
	parse(/** @type {string} */ text) {
		const at = (/** @type {number} */ i) => {
			const lines = text.slice(0, i).split('\n');
			return { line: lines.length, column: lines[lines.length - 1].length };
		};
		const place = (/** @type {number} */ start, /** @type {number} */ end) => ({
			start,
			end,
			range: [start, end],
			loc: { start: at(start), end: at(end) },
		});
		const comments = [...text.matchAll(/\/\*([^]*?)\*\/|\/\/(.*)/g)].map((m) => ({
			type: m[1] === undefined ? 'Line' : 'Block',
			value: m[1] ?? m[2],
			...place(m.index, m.index + m[0].length),
		}));
		return { type: 'Program', sourceType: 'module', body: [], tokens: [], comments, ...place(0, text.length) };
	},
};

// The modules in js/, from the bottom up: each uses only modules before it in its own part.
/** @type {Record<string, string[]>} */
const MODULES = {
	lists: ['lists'],
	rules: ['turn', 'solver', 'game'],
	sound: ['sound'],
	graphics: ['motion', 'shape', 'places', 'air', 'props', 'rock', 'light', 'traveler', 'cave', 'layout', 'hands'],
	stage: ['stage'],
	page: ['page', 'computer', 'save', 'table', 'main'],
	interface: ['room'],
	globals: ['globals'],
};
const LIBRARY = 'three.js';
const ALL = [...Object.keys(MODULES), 'registry', 'room rules', 'room scene', 'room types', 'room door'];

/**
 * What each part may import, what else it may name as a type, and what to do instead. `own` means only from the same room.
 * @typedef {{ uses: string[], names?: string[], own?: string[], instead: string }} Border
 */
const RULES_ONLY =
	'Rules know nothing of graphics, sound, the page or the browser. Return what happened, and let the scene or the page show it.';
const NO_ROOM = 'Shared graphics know no room, rules or page. Let the caller pass in what this needs.';
/** @type {Record<string, Border>} */
const BORDERS = {
	lists: { uses: [], names: ['interface'], instead: 'Lists know nothing about the game.' },
	rules: { uses: ['lists', 'rules'], names: ['interface'], instead: RULES_ONLY },
	'room rules': {
		uses: ['lists', 'rules'],
		names: ['interface'],
		own: ['room rules', 'room types'],
		instead: RULES_ONLY,
	},
	sound: { uses: [], instead: 'Sound stands alone. Let the caller pass in what this needs.' },
	graphics: { uses: ['lists', 'graphics', 'sound', LIBRARY], names: ['stage', 'interface'], instead: NO_ROOM },
	stage: { uses: ['lists', 'graphics', 'sound', LIBRARY], names: ['interface'], instead: NO_ROOM },
	'room scene': {
		uses: ['lists', 'rules', 'graphics', 'sound', LIBRARY],
		names: ['stage', 'interface'],
		own: ['room rules', 'room scene', 'room types'],
		instead: 'A room uses only its own files and the shared modules. Move what two rooms need into a shared module.',
	},
	'room door': {
		uses: [],
		names: ['interface'],
		own: ['room rules', 'room scene', 'room types'],
		instead: 'room.js only puts the files of its own room together.',
	},
	'room types': {
		uses: [],
		names: ['interface'],
		own: ['room types'],
		instead: 'The types of a room build only on js/room.ts. Move what two rooms need there.',
	},
	registry: {
		uses: ['lists', 'room door'],
		names: ['interface', 'room types'],
		instead: 'The list of rooms enters a room only through its room.js.',
	},
	page: {
		uses: ['page', 'lists', 'rules', 'sound', 'stage', 'registry'],
		names: ['interface'],
		instead:
			'The page reaches the scene only through js/stage.js, and a room only through ROOMS. Add what is missing there.',
	},
	interface: {
		uses: [],
		names: ['graphics', 'stage', LIBRARY],
		instead: 'js/room.ts says what every room provides, so it names no particular room.',
	},
	globals: {
		uses: [],
		names: ['interface', 'registry', 'page', 'stage'],
		instead: 'This file only names what the page keeps in window.',
	},
	outside: {
		uses: ['outside', 'lists', 'rules', 'room rules', LIBRARY],
		names: ALL,
		instead: 'Tests and tools use the rules directly, and the rest of the game only through the running page.',
	},
};

/** Which part of the game a file belongs to. @param {string} file */
function partOf(file) {
	const [, room, inside] = file.match(/^js\/rooms\/([^/]+)\/(.+)$/) ?? [];
	if (room)
		return {
			room,
			part: ROOM_RULES.includes(inside)
				? 'room rules'
				: inside === 'room.js'
					? 'room door'
					: inside.endsWith('.ts')
						? 'room types'
						: 'room scene',
		};
	if (file === 'js/rooms/rooms.js') return { part: 'registry' };
	if (!file.startsWith('js/'))
		return { part: file.startsWith('vendor/') || /^three(\/|$)/.test(file) ? LIBRARY : 'outside' };
	const name = file.replace(/^js\/|\.[jt]s$/g, '');
	return { name, part: Object.keys(MODULES).find((part) => MODULES[part].includes(name)) };
}
// These get no globals of the browser.
const ROOM_RULES = ['rules.js', 'words.js'];
const RULES = [
	...[...MODULES.lists, ...MODULES.rules].map((name) => `js/${name}.js`),
	...ROOM_RULES.map((name) => `js/rooms/*/${name}`),
];

/** @param {string} from @param {string} path */
const target = (from, path) => (path.startsWith('.') ? posix.join(posix.dirname(from), path) : path.replace(/^\//, ''));

/** Why this import may not be there, or null. @param {string} from @param {string} to @param {boolean} asType */
function crossing(from, to, asType) {
	const [here, there] = [partOf(from), partOf(to)];
	if (!here.part || !there.part)
		return `${here.part ? to : from} is in no part of the game. Add it to MODULES in eslint.config.mjs.`;
	const { uses, names = [], own = [], instead } = BORDERS[here.part];
	const allowed = here.room && here.room === there.room ? own : asType ? [...uses, ...names] : uses;
	const typesOnly = !asType && to.endsWith('.ts');
	if (!allowed.includes(there.part) || typesOnly || (from.startsWith('js/') && there.part === 'outside'))
		return `${from} may not import ${to}. ${typesOnly ? 'Name a type with @import in a comment.' : instead}`;
	const order = here.part === there.part && here.name && there.name ? MODULES[here.part] : [];
	if (!asType && order.indexOf(there.name ?? '') > order.indexOf(here.name ?? ''))
		return `${from} may not import ${to}, which builds on it. Pass in what this needs, or move it down into a module both can use.`;
	return null;
}

/** What a file on disk imports when it runs. @param {string} root @param {string} file */
const importsOf = (root, file) =>
	!existsSync(join(root, file))
		? []
		: [...readFileSync(join(root, file), 'utf8').matchAll(/^(?:import|export)\b[^;'"]*['"](\.[^'"]+)['"]/gm)].map((m) =>
				target(file, m[1]),
			);

/** The way from one file back to another along imports, or null. @param {string} root @param {string} at @param {string} goal @param {Set<string>} seen @returns {string[] | null} */
function wayBack(root, at, goal, seen = new Set()) {
	if (at === goal) return [at];
	if (seen.has(at)) return null;
	seen.add(at);
	for (const next of importsOf(root, at)) {
		const way = wayBack(root, next, goal, seen);
		if (way) return [at, ...way];
	}
	return null;
}

/** @type {import('eslint').Rule.RuleModule} */
const borders = {
	create: ({ sourceCode, filename, cwd, report }) => {
		const file = relative(cwd, filename).split(sep).join('/');
		/** @param {import('eslint').AST.SourceLocation} loc @param {string} path @param {boolean} asType */
		const check = (loc, path, asType) => {
			const to = target(file, path),
				message = crossing(file, to, asType),
				circle = !message && !asType && file.startsWith('js/') ? wayBack(cwd, to, file) : null;
			if (message) report({ loc, message });
			if (circle)
				report({
					loc,
					message: `These import each other in a circle: ${[file, ...circle].join(' → ')}. Move what both need into a file of its own.`,
				});
		};
		/** @param {{ loc?: import('eslint').AST.SourceLocation | null, source?: import('estree').Expression | null }} node */
		const checkNode = ({ loc, source }) => {
			if (!loc || !source) return;
			if (source.type === 'Literal' && typeof source.value === 'string') check(loc, source.value, false);
			else if (file.startsWith('js/'))
				report({ loc, message: 'Write the path as a plain string, so its border can be checked.' });
		};
		const inTypes = (/** @type {import('eslint').AST.SourceLocation} */ loc, /** @type {string} */ text) => {
			for (const [, path] of text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*['"]([^'"]+)['"]/g))
				check(loc, path, true);
		};
		return {
			ImportDeclaration: checkNode,
			ExportNamedDeclaration: checkNode,
			ExportAllDeclaration: checkNode,
			ImportExpression: checkNode,
			Program(node) {
				if (!partOf(file).part)
					report({
						loc: { line: 1, column: 0 },
						message: `${file} is in no part of the game. Add it to MODULES in eslint.config.mjs.`,
					});
				if (file.endsWith('.ts')) {
					if (node.loc) inTypes(node.loc, sourceCode.text);
					return;
				}
				for (const c of sourceCode.getAllComments()) if (c.loc && /@\w/.test(c.value)) inTypes(c.loc, c.value);
			},
		};
	},
};

export default defineConfig(
	globalIgnores(['vendor/', 'playtest-1/', 'reports/']),
	{ files: ['**/*.ts'], languageOptions: { parser: commentsOnly } },
	js.configs.recommended,
	{
		linterOptions: { noInlineConfig: true },
		plugins: { here: { rules: { 'no-any': noAny, borders } } },
		rules: {
			'no-warning-comments': noComments('@ts-expect-error'),
			'no-unused-vars': ['error', { ignoreRestSiblings: true }],
			'no-empty': ['error', { allowEmptyCatch: true }],
			'here/no-any': 'error',
			'here/borders': 'error',
		},
	},
	{ files: ['test/**', 'tools/**', '*.mjs'], languageOptions: { globals: globals.node } },
	{ files: ['js/**'], ignores: RULES, languageOptions: { globals: globals.browser } },
	{
		files: RULES,
		rules: {
			'no-restricted-globals': ['error', ...['globalThis', 'Date'].map((name) => ({ name, message: RULES_ONLY }))],
			'no-restricted-properties': [
				'error',
				{ object: 'Math', property: 'random', message: 'Use the dice that start() gets.' },
			],
		},
	},
	{
		files: ['test/page/*.js'],
		languageOptions: { globals: { ...Object.fromEntries(Object.keys(globals.node).map((k) => [k, 'off'])), ...PAGE } },
	},
	{ files: ['test/page/*.mjs', 'tools/compare.mjs', 'tools/look.mjs'], languageOptions: { globals: PAGE } },
	{ files: ['test/**'], rules: { 'no-restricted-syntax': ['error', ...SKIPPING] } },
	{ files: ['test/mistakes.SPOILERS.js'], rules: { 'no-warning-comments': noComments() } },
);
