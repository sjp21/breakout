// Breaks the rules on purpose, one small change at a time, and fails if the tests miss too many of the breaks.
// Run: node tools/mutate.mjs [--every N] [--show]     --show prints the missed code, which contains spoilers
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const LEAST_CAUGHT = 0.95;
const TIME_LIMIT = 10_000;
const FILES = ['js/rooms/cell/rules.js', 'js/rooms/clot/rules.js', 'js/solver.js', 'js/turn.js', 'js/lists.js'];
const TESTS = ['facts', 'promises', 'solver'].map((name) => `test/${name}.test.mjs`);

const root = fileURLToPath(new URL('..', import.meta.url));
const show = process.argv.includes('--show');
const every = process.argv.includes('--every') ? Number(process.argv[process.argv.indexOf('--every') + 1]) : 1;

/** @type {Record<string, string>} */
const OPPOSITE = { '===': '!==', '!==': '===', '<': '<=', '>': '>=', '&&': '||', '||': '&&', '+': '-', '-': '+' };
/** @typedef {{ file: string, line: number, kind: string, was: string, code: string }} Break */

/** Every way to break one file. @param {string} file @returns {Break[]} */
function breaksIn(file) {
	const source = readFileSync(join(root, file), 'utf8');
	/** @type {Break[]} */
	const breaks = [];
	/** @param {acorn.Node} node */
	const text = (node) => source.slice(node.start, node.end);
	/** @param {acorn.Node} node @param {string} kind @param {string} replacement */
	const add = (node, kind, replacement) => {
		const code = source.slice(0, node.start) + replacement + source.slice(node.end);
		breaks.push({ file, line: acorn.getLineInfo(source, node.start).line, kind, was: text(node), code });
	};
	walk.full(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module' }), (node) => {
		if (node.type === 'IfStatement') {
			add(node.test, 'always', 'true');
			add(node.test, 'never', 'false');
		}
		if ((node.type === 'LogicalExpression' || node.type === 'BinaryExpression') && OPPOSITE[node.operator]) {
			add(node, node.operator, `(${text(node.left)} ${OPPOSITE[node.operator]} ${text(node.right)})`);
		}
		if (node.type === 'UnaryExpression' && node.operator === '!') add(node, 'not', `!!(${text(node.argument)})`);
		if (node.type === 'ConditionalExpression') {
			add(node, 'swap', `(${text(node.test)} ? ${text(node.alternate)} : ${text(node.consequent)})`);
		}
		if (node.type === 'Literal' && typeof node.value === 'boolean') add(node, 'flip', String(!node.value));
		// A new situation is the old one with some fields replaced. Without the replacement, that change never happens.
		if (node.type === 'ObjectExpression' && node.properties[0]?.type === 'SpreadElement') {
			for (const change of node.properties.slice(1)) add(change, 'skip change', '...{}');
		}
	});
	return breaks;
}

/** @param {string} cwd @param {string} file @returns {Promise<boolean>} */
const passes = (cwd, file) =>
	new Promise((done) => {
		const options = { cwd, timeout: TIME_LIMIT, env: { ...process.env, QUICK: '1' } };
		execFile(process.execPath, ['--no-warnings', file], options, (error) => done(!error));
	});

/** @param {string} desk a copy of the game to break */
async function survives(desk) {
	for (const file of TESTS) if (!(await passes(desk, file))) return false;
	return true;
}

const scratch = mkdtempSync(join(tmpdir(), 'mutate-'));
const queue = FILES.flatMap(breaksIn).filter((_, i) => i % every === 0);
const total = queue.length;
/** @type {Break[]} */
const missed = [];
try {
	const desks = Array.from({ length: availableParallelism() }, (_, i) => join(scratch, String(i)));
	for (const desk of desks) {
		for (const part of ['js', 'test', 'package.json']) cpSync(join(root, part), join(desk, part), { recursive: true });
	}
	if (!(await survives(desks[0]))) throw Error('the tests fail before anything is broken');
	const work = desks.map(async (desk) => {
		for (let next = queue.shift(); next; next = queue.shift()) {
			const whole = readFileSync(join(root, next.file), 'utf8');
			writeFileSync(join(desk, next.file), next.code);
			if (await survives(desk)) missed.push(next);
			writeFileSync(join(desk, next.file), whole);
		}
	});
	await Promise.all(work);
} finally {
	rmSync(scratch, { recursive: true, force: true });
}

const caught = (total - missed.length) / total;
const percent = (caught * 100).toFixed(1);
console.log(`${total} breaks, ${total - missed.length} caught (${percent}%), at least ${LEAST_CAUGHT * 100}% needed`);
missed.sort((a, b) => FILES.indexOf(a.file) - FILES.indexOf(b.file) || a.line - b.line);
for (const { file, line, kind, was } of missed) console.log(`missed ${file}:${line} ${kind}${show ? ` | ${was}` : ''}`);
if (!(caught >= LEAST_CAUGHT)) process.exitCode = 1;
