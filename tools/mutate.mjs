// Breaks the rules on purpose, one small change at a time, and fails if the tests miss too many of them in any file.
// Run: node tools/mutate.mjs [--every N] [--part 1/3] [--show]     --show prints the missed code, which contains spoilers
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';
import { namesIn } from '../js/lists.js';
import { games } from '../test/play.mjs';
import { waitInLine } from './queue.mjs';

const LEAST_CAUGHT = 0.95;
const TESTS = ['facts', 'promises', 'game', 'solver'].map((name) => `test/${name}.test.mjs`);

const root = fileURLToPath(new URL('..', import.meta.url));
const FILES = [
	...namesIn(games).map((room) => `js/rooms.SPOILERS/${room}/rules.js`),
	'js/solver.js',
	'js/turn.js',
	'js/lists.js',
	'js/game.js',
];

/** @type {Record<string, string>} */
const OPPOSITE = {
	'===': '!==',
	'!==': '===',
	'<': '<=',
	'>': '>=',
	'&&': '||',
	'||': '&&',
	'+': '-',
	'-': '+',
	'*': '/',
};
/** @typedef {{ file: string, line: number, kind: string, was: string, code: string }} Break */

/** @param {string} file @returns {Break[]} */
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
		if (node.type === 'ObjectExpression' && node.properties[0]?.type === 'SpreadElement') {
			for (const change of node.properties.slice(1)) add(change, 'skip change', '...{}');
		}
	});
	if (!breaks.length) throw Error(`${file} has nothing to break, so its tests can't be judged`);
	return breaks;
}

const CAUGHT = /** @type {const} */ (['a test failed', 'the game threw', 'it never finished']);
const NOT_CAUGHT = /** @type {const} */ (['the test itself broke', 'no test noticed']);
/** @typedef {typeof CAUGHT[number] | typeof NOT_CAUGHT[number]} Verdict */
/** @param {Verdict} verdict */
const isCaught = (verdict) => CAUGHT.some((how) => how === verdict);

/**
 * Counts seconds of work, not of waiting: on a busy machine every test is slow, but only an endless loop keeps working.
 * @param {string} cwd @param {string} file @param {number} [seconds] @returns {Promise<Verdict>}
 */
export const verdictOf = (cwd, file, seconds = 10) =>
	new Promise((done) => {
		const limited = ['-c', `ulimit -S -t ${seconds} && exec "$0" "$@"`, process.execPath];
		const options = { cwd, env: { ...process.env, QUICK: '1', NODE_TEST_CONTEXT: undefined }, maxBuffer: Infinity };
		execFile('sh', [...limited, '--no-warnings', '--test-reporter=tap', file], options, (error, report) => {
			if (!error) done('no test noticed');
			else if (error.signal === 'SIGXCPU') done('it never finished');
			else if (/^ +name: 'AssertionError'$/m.test(report)) done('a test failed');
			else done(/^ +stack: \|-\n.*\/js\//m.test(report) ? 'the game threw' : 'the test itself broke');
		});
	});

/** The tests of the broken file go first, because they are the likeliest to notice. @param {string} desk @param {string} [broken] */
async function verdictOfAll(desk, broken = '') {
	const own = `test/${basename(broken, '.js')}.test.mjs`;
	/** @type {Verdict} */
	let verdict = 'no test noticed';
	for (const file of TESTS.toSorted((a, b) => Number(b === own) - Number(a === own))) {
		const next = await verdictOf(desk, file);
		if (isCaught(next)) return next;
		if (next !== 'no test noticed') verdict = next;
	}
	return verdict;
}

/**
 * Deals whole files, so that each is still judged by all of its breaks.
 * @template {{ breaks: readonly unknown[] }} F @param {readonly F[]} files @param {number} count
 */
export function partsOf(files, count) {
	const parts = Array.from({ length: count }, () => ({ size: 0, files: /** @type {F[]} */ ([]) }));
	for (const file of files.toSorted((a, b) => b.breaks.length - a.breaks.length)) {
		const smallest = parts.reduce((a, b) => (b.size < a.size ? b : a));
		smallest.files.push(file);
		smallest.size += file.breaks.length;
	}
	return parts.map((part) => part.files);
}

/** @param {string} part */
function filesIn(part) {
	const [number, count] = part.split('/').map(Number);
	const files = FILES.map((file) => ({ file, breaks: breaksIn(file) }));
	return partsOf(files, count)[number - 1] ?? [];
}

async function main() {
	const { values } = parseArgs({
		options: {
			every: { type: 'string', default: '1' },
			part: { type: 'string', default: '1/1' },
			show: { type: 'boolean', default: false },
		},
	});
	const { show } = values;
	await waitInLine('mutate');
	const files = filesIn(values.part);
	const queue = files.flatMap(({ breaks }) => breaks).filter((_, i) => i % Number(values.every) === 0);
	if (!queue.length) throw Error('there is nothing to break');
	/** @type {(Break & { verdict: Verdict })[]} */
	const tried = [];
	const scratch = mkdtempSync(join(tmpdir(), 'mutate-'));
	try {
		const desks = Array.from({ length: availableParallelism() }, (_, i) => join(scratch, String(i)));
		for (const desk of desks) {
			for (const part of ['js', 'test', 'package.json'])
				cpSync(join(root, part), join(desk, part), { recursive: true });
		}
		if ((await verdictOfAll(desks[0])) !== 'no test noticed') throw Error('the tests fail before anything is broken');
		const work = desks.map(async (desk) => {
			for (let next = queue.shift(); next; next = queue.shift()) {
				const whole = readFileSync(join(root, next.file), 'utf8');
				writeFileSync(join(desk, next.file), next.code);
				tried.push({ ...next, verdict: await verdictOfAll(desk, next.file) });
				writeFileSync(join(desk, next.file), whole);
			}
		});
		await Promise.all(work);
	} finally {
		rmSync(scratch, { recursive: true, force: true });
	}

	tried.sort((a, b) => a.line - b.line);
	for (const { file } of files) {
		const inFile = tried.filter((change) => change.file === file);
		const missed = inFile.filter(({ verdict }) => !isCaught(verdict));
		const caught = inFile.length - missed.length;
		console.log(`${file}: ${caught} of ${inFile.length} breaks caught, at least ${LEAST_CAUGHT * 100}% needed`);
		for (const { line, kind, was, verdict } of missed)
			console.log(`  ${verdict}: line ${line} ${kind}${show ? ` | ${was}` : ''}`);
		if (caught < inFile.length * LEAST_CAUGHT) process.exitCode = 1;
	}
	for (const how of [...CAUGHT, ...NOT_CAUGHT])
		console.log(`${how}: ${tried.filter(({ verdict }) => verdict === how).length}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
