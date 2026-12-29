// Finds copied code, also when every name, number and string in the copy was changed.
// It compares syntax trees, so line breaks and comments don't matter. The .ts files hold only types, and are not read.
// Run: node tools/copies.mjs
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';

/** @typedef {'exact' | 'renamed'} How */
/** @typedef {{ file: string, from: number, to: number }} Part */
/** @typedef {{ how: How, size: number, parts: [Part, Part] }} Copy */
/** @typedef {{ file: string, node: acorn.Node, shape: number, nodes: number, steps: number }} Piece */
/** @typedef {{ pieces: Piece[], at: number }} Place */

/**
 * The size from which a copy counts. Every node of the syntax tree weighs 1.
 * In a renamed copy a step (a call, a choice, a sum) weighs 1 more, and a form that repeats counts once.
 * On this code smaller limits start to report lines that only look alike.
 */
const LIMITS = { exact: 24, renamed: 40 };

const NAMES = ['Identifier', 'PrivateIdentifier'];
const VALUES = ['Literal', 'TemplateElement'];
/** What takes no step. Two lists of facts can have the same form without being copies, so a renamed copy needs a step. */
const FACTS =
	/^(Identifier|PrivateIdentifier|ThisExpression|Literal|Template.+|Array.+|Object.+|Property|SpreadElement|RestElement|BlockStatement|ExpressionStatement|VariableDeclaration)$/;
const FUNCTIONS = /^(Arrow)?Function(Declaration|Expression)$/;
const IMPORTS = /^Import(Declaration|.*Specifier)$/;
const NOT_SHAPE = ['type', 'start', 'end', 'shorthand', 'expression', 'kind'];

/** @param {unknown} value @returns {value is acorn.Node} */
const isNode = (value) => typeof value === 'object' && value !== null && 'type' in value && 'start' in value;
/** @param {unknown} value @returns {acorn.Node[]} */
const nodesIn = (value) => (Array.isArray(value) ? value : [value]).filter(isNode);

/** What a name, a number or a string is compared as. A minus belongs to its number. @param {acorn.Node} node */
function leafKind(node) {
	if (NAMES.includes(node.type)) return 'name';
	const isSigned =
		node.type === 'UnaryExpression' && 'argument' in node && nodesIn(node.argument)[0]?.type === 'Literal';
	const isText = node.type === 'TemplateLiteral' && 'expressions' in node && nodesIn(node.expressions).length === 0;
	return VALUES.includes(node.type) || isSigned || isText ? 'value' : null;
}

/** @param {Piece[]} pieces @param {How} how */
function weigh(pieces, how) {
	const counted = how === 'exact' ? pieces : [...new Map(pieces.map((piece) => [piece.shape, piece])).values()];
	const nodes = counted.reduce((sum, piece) => sum + piece.nodes, 0);
	const steps = counted.reduce((sum, piece) => sum + piece.steps, 0);
	return { nodes, steps, size: how === 'exact' ? nodes : steps && nodes + steps };
}

/** Every list of statements, arguments and so on. Two pieces have the same shape when one could be a copy of the other. @param {Record<string, string>} sources @param {How} how */
function listsIn(sources, how) {
	/** @type {Map<string, number>} */
	const shapes = new Map();
	/** @type {Piece[][]} */
	const lists = [];
	for (const [file, source] of Object.entries(sources)) {
		/** @param {acorn.Node} node @returns {Piece} */
		const read = (node) => {
			const kind = leafKind(node);
			const isFunction = FUNCTIONS.test(node.type);
			const type = isFunction ? 'Function' : node.type;
			let text = how === 'exact' && kind ? source.slice(node.start, node.end) : (kind ?? type);
			let nodes = 1;
			let steps = FACTS.test(node.type) ? 0 : 1;
			for (const [key, value] of kind ? [] : Object.entries(node)) {
				const inside = nodesIn(value).map(read);
				if (inside.length) lists.push(inside);
				else if (NOT_SHAPE.includes(key) || typeof value === 'object') continue;
				if (isFunction && key === 'id') continue;
				const weight = weigh(inside, how);
				nodes += weight.nodes;
				steps += weight.steps;
				text += ` ${key}:${inside.length ? inside.map(({ shape }) => shape) : value}`;
			}
			const shape = shapes.get(text) ?? shapes.size;
			shapes.set(text, shape);
			return IMPORTS.test(node.type) ? { file, node, shape, nodes: 0, steps: 0 } : { file, node, shape, nodes, steps };
		};
		read(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true }));
	}
	return lists;
}

/** How many pieces are the same from two places on. @param {Place} a @param {Place} b */
function sameFrom(a, b) {
	const most = a.pieces === b.pieces ? b.at - a.at : a.pieces.length - a.at;
	let count = 0;
	while (count < most && a.pieces[a.at + count].shape === b.pieces[b.at + count]?.shape) count++;
	return count;
}

/** @param {Record<string, string>} sources @param {How} how @returns {Copy[]} */
function repeatsIn(sources, how) {
	/** @type {Map<number, Place[]>} */
	const places = new Map();
	for (const pieces of listsIn(sources, how)) {
		if (weigh(pieces, how).size < LIMITS[how]) continue;
		for (const [at, { shape, nodes }] of pieces.entries()) {
			if (!nodes) continue;
			const same = places.get(shape) ?? [];
			same.push({ pieces, at });
			places.set(shape, same);
		}
	}
	/** @param {Piece[]} run @returns {Part} */
	const partOf = (run) => ({
		file: run[0].file,
		from: run[0].node.loc?.start.line ?? 0,
		to: run[run.length - 1].node.loc?.end.line ?? 0,
	});
	/** @type {Copy[]} */
	const copies = [];
	for (const same of places.values()) {
		for (const [i, a] of same.entries()) {
			for (const b of same.slice(i + 1)) {
				const count = sameFrom(a, b);
				const run = a.pieces.slice(a.at, a.at + count);
				const { size } = weigh(run, how);
				if (size < LIMITS[how]) continue;
				copies.push({ how, size, parts: [partOf(run), partOf(b.pieces.slice(b.at, b.at + count))] });
			}
		}
	}
	return copies;
}

/** @param {Part} part @param {Part} whole */
const isIn = (part, whole) => part.file === whole.file && part.from >= whole.from && part.to <= whole.to;

/** All copies, without the smaller ones inside a larger one. @param {Record<string, string>} sources the text of each file */
export function copiesIn(sources) {
	/** @type {Copy[]} */
	const largest = [];
	for (const how of /** @type {const} */ (['exact', 'renamed'])) {
		for (const copy of repeatsIn(sources, how).sort((a, b) => b.size - a.size)) {
			const [a, b] = copy.parts;
			if (!largest.some(({ parts: [x, y] }) => (isIn(a, x) && isIn(b, y)) || (isIn(a, y) && isIn(b, x))))
				largest.push(copy);
		}
	}
	return largest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const cwd = fileURLToPath(new URL('..', import.meta.url));
	const files = globSync(['*.mjs', '{js,test,tools}/**/*.{js,mjs}'], { cwd }).sort();
	const copies = copiesIn(Object.fromEntries(files.map((file) => [file, readFileSync(join(cwd, file), 'utf8')])));
	for (const { how, parts } of copies) {
		const [a, b] = parts.map(({ file, from, to }) => `${file}:${from}-${to}`);
		console.log(`${a} and ${b} are the same code${how === 'renamed' ? ' with other names or values' : ''}`);
	}
	console.log(
		copies.length ? 'Keep each piece once, and pass in what differs.' : `no copied code in ${files.length} files`,
	);
	if (copies.length) process.exitCode = 1;
}
