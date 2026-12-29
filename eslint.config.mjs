import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { prose } from './tools/prose.mjs';

/** @param {string[]} more */
const noExcuses = (...more) =>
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

const GLOBALS_OF_THE_PAGE = /** @type {const} */ ({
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

/** @type {import('eslint').Rule.RuleModule} */
const noAny = {
	create: ({ sourceCode, filename, report }) => ({
		Program(node) {
			const message = 'Say what it is instead of any.';
			const comments = sourceCode.getAllComments();
			const code = [...comments]
				.reverse()
				.reduce((text, { range: [from, to] = [0, 0] }) => text.slice(0, from) + text.slice(to), sourceCode.text);
			if (filename.endsWith('.ts') && /\bany\b/.test(code)) report({ node, message });
			for (const c of comments)
				if (c.loc && /@\w/.test(c.value) && /[{<(|&:,=]\s*any\b|\{\s*[*?]\s*\}/.test(c.value))
					report({ loc: c.loc, message });
		},
	}),
};

const OTHERS =
	/\b(browsers?|canvas|WebGL|three\.js|GitHub|git|Node|TypeScript|ESLint|Playwright|Claude Code|terminals?)\b/i;
const MAY_SAY = [/^Run: /, /\bhttps:\/\//, OTHERS];

/** @param {import('estree').Program['body'][number]} statement */
function placesOthersUse(statement) {
	if (!/^Export/.test(statement.type)) return [];
	const members =
		statement.type === 'ExportNamedDeclaration' && statement.declaration?.type === 'ClassDeclaration'
			? statement.declaration.body.body.filter(
					(member) => !('key' in member && member.key.type === 'PrivateIdentifier'),
				)
			: [];
	return [statement, ...members].map(({ range }) => range?.[0]);
}

/** @type {import('eslint').Rule.RuleModule} */
const noProse = {
	create: ({ sourceCode, filename, report }) => ({
		Program({ body }) {
			const usedElsewhere = new Set(body.flatMap(placesOthersUse));
			/** @type {{ loc: import('eslint').AST.SourceLocation, text: string, isDoc: boolean, end: number, nextLine: number }[]} */
			const comments = [];
			for (const { loc, range, type, value } of sourceCode.getAllComments()) {
				if (!loc || !range) continue;
				const last = comments.at(-1),
					isAlone = !sourceCode.lines[loc.start.line - 1].slice(0, loc.start.column).trim(),
					nextLine = type === 'Line' && isAlone ? loc.end.line + 1 : NaN;
				if (last?.nextLine === loc.start.line && type === 'Line') {
					last.text += ` ${value}`;
					last.end = range[1];
					last.nextLine = nextLine;
				} else
					comments.push({
						loc,
						text: value,
						isDoc: type === 'Block' && value.startsWith('*'),
						end: range[1],
						nextLine,
					});
			}
			for (const { loc, text, isDoc, end } of comments) {
				const said = prose(text),
					next = end + sourceCode.text.slice(end).search(/\S|$/),
					isContract = isDoc && (filename.endsWith('.ts') || usedElsewhere.has(next));
				if (said && !isContract && !MAY_SAY.some((form) => form.test(said)))
					report({
						loc,
						message:
							"Say it with a name, a type or a check instead of a comment. What may stay: what an export or its public members promise (/** */ right before it), how to run a script (Run: …), a link, or what someone else's software forces on us (name it, see OTHERS in eslint.config.mjs).",
					});
			}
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
		const comments = [...text.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`|\/\*([^]*?)\*\/|\/\/(.*)/g)]
			.filter(([all]) => all.startsWith('/'))
			.map((m) => ({
				type: m[1] === undefined ? 'Line' : 'Block',
				value: m[1] ?? m[2],
				...place(m.index, m.index + m[0].length),
			}));
		return { type: 'Program', sourceType: 'module', body: [], tokens: [], comments, ...place(0, text.length) };
	},
};

/** @type {Record<string, string[]>} */
const MODULES_FROM_THE_BOTTOM_UP = {
	lists: ['lists'],
	rules: ['turn', 'solver', 'game'],
	sound: ['sound'],
	graphics: ['motion', 'shape', 'places', 'air', 'props', 'rock', 'traveler', 'light', 'cave', 'layout', 'hands'],
	stage: ['stage'],
	page: ['page', 'computer', 'save', 'table', 'main'],
	interface: ['room'],
	globals: ['globals'],
};
const LIBRARY = 'three.js';
const ALL = [
	...Object.keys(MODULES_FROM_THE_BOTTOM_UP),
	'registry',
	'room rules',
	'room scene',
	'room types',
	'room door',
];

/** @typedef {{ uses: string[], names?: string[], ownRoom?: string[], instead: string }} Border */
const TESTS_ONLY = 'This is there for the tests only. Take what you need from what you are given.';
const UPWARDS = 'What a thing hangs in belongs to whoever put it there. Keep hold of what you made yourself.';
const RULES_ONLY =
	'Rules know nothing of graphics, sound, the page or the browser. Return what happened, and let the scene or the page show it.';
const NO_ROOM = 'Shared graphics know no room, rules or page. Let the caller pass in what this needs.';
/** @type {Record<string, Border>} */
const BORDERS = {
	lists: { uses: [], instead: 'Lists know nothing about the game.' },
	rules: { uses: ['lists', 'rules'], names: ['interface'], instead: RULES_ONLY },
	'room rules': {
		uses: ['lists', 'rules'],
		names: ['interface'],
		ownRoom: ['room rules', 'room types'],
		instead: RULES_ONLY,
	},
	sound: { uses: [], instead: 'Sound stands alone. Let the caller pass in what this needs.' },
	graphics: { uses: ['lists', 'graphics', 'sound', LIBRARY], instead: NO_ROOM },
	stage: { uses: ['lists', 'graphics', 'sound', LIBRARY], names: ['interface'], instead: NO_ROOM },
	'room scene': {
		uses: ['lists', 'rules', 'graphics', 'sound', LIBRARY],
		names: ['interface'],
		ownRoom: ['room rules', 'room scene', 'room types'],
		instead: 'A room uses only its own files and the shared modules. Move what two rooms need into a shared module.',
	},
	'room door': {
		uses: [],
		names: ['interface'],
		ownRoom: ['room rules', 'room scene', 'room types'],
		instead: 'room.js only puts the files of its own room together.',
	},
	'room types': {
		uses: [],
		names: ['interface'],
		ownRoom: ['room types'],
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
		names: ['graphics', LIBRARY],
		instead: 'js/room.ts says what every room gets and provides, so it names no particular room and not the stage.',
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

/** @param {string} file */
function partOf(file) {
	const [, room, inside] = file.match(/^js\/rooms\.SPOILERS\/([^/]+)\/(.+)$/) ?? [];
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
	if (file === 'js/rooms.SPOILERS/rooms.js') return { part: 'registry' };
	if (!file.startsWith('js/'))
		return { part: file.startsWith('vendor/') || /^three(\/|$)/.test(file) ? LIBRARY : 'outside' };
	const name = file.replace(/^js\/|\.[jt]s$/g, '');
	return {
		name,
		part: Object.keys(MODULES_FROM_THE_BOTTOM_UP).find((part) => MODULES_FROM_THE_BOTTOM_UP[part].includes(name)),
	};
}
const ROOM_RULES = ['rules.js', 'words.js'];
const RULES = [
	...[...MODULES_FROM_THE_BOTTOM_UP.lists, ...MODULES_FROM_THE_BOTTOM_UP.rules].map((name) => `js/${name}.js`),
	...ROOM_RULES.map((name) => `js/rooms.SPOILERS/*/${name}`),
];

/** @param {string} file */
const withoutPart = (file) =>
	`${file} is in no part of the game. Add it to MODULES_FROM_THE_BOTTOM_UP in eslint.config.mjs.`;

/** @param {string} from @param {string} path */
const target = (from, path) => (path.startsWith('.') ? posix.join(posix.dirname(from), path) : path.replace(/^\//, ''));

/** @param {string} from @param {string} to @param {boolean} asType */
function crossing(from, to, asType) {
	const [here, there] = [partOf(from), partOf(to)];
	if (!here.part || !there.part) return withoutPart(here.part ? to : from);
	const { uses, names = [], ownRoom = [], instead } = BORDERS[here.part];
	const allowed = here.room && here.room === there.room ? ownRoom : asType ? [...uses, ...names] : uses;
	const typesOnly = !asType && to.endsWith('.ts');
	if (!allowed.includes(there.part) || typesOnly || (from.startsWith('js/') && there.part === 'outside'))
		return `${from} may not import ${to}. ${typesOnly ? 'Name a type with @import in a comment.' : instead}`;
	const order = here.part === there.part && here.name && there.name ? MODULES_FROM_THE_BOTTOM_UP[here.part] : [];
	if (order.indexOf(there.name ?? '') > order.indexOf(here.name ?? ''))
		return `${from} may not import ${to}, which builds on it. Pass in what this needs, or move it down into a module both can use.`;
	return null;
}

/** @param {string} text */
const pathsIn = (text) =>
	[...text.matchAll(/\b(?:from|import)(?:[\s(*]|\/\*[^]*?\*\/|\/\/.*)*['"]([^'"]+)['"]/g)].map(([, path]) => path);

/** @param {string} root @param {string} file */
const importsOf = (root, file) =>
	!existsSync(join(root, file))
		? []
		: pathsIn(readFileSync(join(root, file), 'utf8'))
				.filter((path) => path.startsWith('.'))
				.map((path) => target(file, path));

/** @param {string} root @param {string} at @param {string} goal @param {Set<string>} seen @returns {string[] | null} */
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
				circle = !message && file.startsWith('js/') ? wayBack(cwd, to, file) : null;
			if (message) report({ loc, message });
			if (circle)
				report({
					loc,
					message: `These import each other in a circle: ${[file, ...circle].join(' → ')}. Move what both need to the one that can do without the other.`,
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
			for (const path of pathsIn(text)) check(loc, path, true);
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
						message: withoutPart(file),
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
		plugins: { here: { rules: { 'no-any': noAny, 'no-prose': noProse, borders } } },
		rules: {
			'no-warning-comments': noExcuses('@ts-expect-error'),
			'no-unused-vars': ['error', { ignoreRestSiblings: true }],
			'here/no-any': 'error',
			'here/no-prose': 'error',
			'here/borders': 'error',
		},
	},
	{ files: ['test/**', 'tools/**', '*.mjs'], languageOptions: { globals: globals.node } },
	{ files: ['js/**'], ignores: RULES, languageOptions: { globals: globals.browser } },
	{
		files: ['js/**'],
		ignores: [...RULES, 'js/main.js'],
		rules: {
			'no-restricted-properties': [
				'error',
				...['window', 'globalThis', 'self'].map((object) => ({ object, property: 'game', message: TESTS_ONLY })),
				{ property: 'forTests', message: TESTS_ONLY },
				...['parent', 'traverseAncestors'].map((property) => ({ property, message: UPWARDS })),
			],
		},
	},
	{
		files: RULES,
		rules: {
			'no-restricted-globals': ['error', ...['globalThis', 'Date'].map((name) => ({ name, message: RULES_ONLY }))],
			'no-restricted-properties': [
				'error',
				{
					object: 'Math',
					property: 'random',
					message: 'Rules have no dice. List every situation the room can begin with in starts.',
				},
			],
		},
	},
	{
		files: ['test/page/*.js'],
		languageOptions: {
			globals: { ...Object.fromEntries(Object.keys(globals.node).map((k) => [k, 'off'])), ...GLOBALS_OF_THE_PAGE },
		},
	},
	{
		files: ['test/page/*.mjs', 'tools/compare.mjs', 'tools/look.mjs'],
		languageOptions: { globals: GLOBALS_OF_THE_PAGE },
	},
	{ files: ['test/**'], rules: { 'no-restricted-syntax': ['error', ...SKIPPING] } },
	{ files: ['test/mistakes.SPOILERS.js'], rules: { 'no-warning-comments': noExcuses() } },
);
