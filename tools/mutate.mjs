// Breaks the rules on purpose, one small change at a time, and fails if the tests miss too many of the breaks.
// Run: node tools/mutate.mjs [--every N] [--show]     --show prints the missed code, which contains spoilers
import { execFile } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const LEAST_CAUGHT = 0.95, TIME_LIMIT = 10_000, FILE = 'js/rules.js', TESTS = ['facts', 'promises', 'solver'].map(t => `test/${t}.test.mjs`);
const root = fileURLToPath(new URL('..', import.meta.url)), source = readFileSync(join(root, FILE), 'utf8');
const every = process.argv.includes('--every') ? Number(process.argv[process.argv.indexOf('--every') + 1]) : 1;

/** @type {Record<string, string>} */
const OPPOSITE = { '===': '!==', '!==': '===', '<': '<=', '>': '>=', '&&': '||', '||': '&&', '+': '-', '-': '+' };
/** @typedef {acorn.Node & { kind: string, code: string }} Break */
/** @param {acorn.Node} node */
const text = node => source.slice(node.start, node.end);
/** @type {Break[]} */
const breaks = [];
/** @param {acorn.Node} node @param {string} kind @param {string} replacement */
const add = (node, kind, replacement) => breaks.push({ ...node, kind, code: source.slice(0, node.start) + replacement + source.slice(node.end) });
walk.full(acorn.parse(source, { ecmaVersion: 'latest', sourceType: 'module', locations: true }), node => {
  const test = node.type === 'IfStatement' && node.test;
  if (test) { add(test, 'always', 'true'); add(test, 'never', 'false'); }
  if ((node.type === 'LogicalExpression' || node.type === 'BinaryExpression') && OPPOSITE[node.operator]) add(node, node.operator, `(${text(node.left)} ${OPPOSITE[node.operator]} ${text(node.right)})`);
  if (node.type === 'UnaryExpression' && node.operator === '!') add(node, 'not', `!!(${text(node.argument)})`);
  if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression' || node.type === 'UnaryExpression' && node.operator === 'delete') add(node, 'skip change', '0');
  if (node.type === 'ConditionalExpression') add(node, 'swap', `(${text(node.test)} ? ${text(node.alternate)} : ${text(node.consequent)})`);
});

/** @param {string} cwd @param {string} file @returns {Promise<boolean>} */
const run = (cwd, file) => new Promise(done => execFile(process.execPath, ['--no-warnings', file], { cwd, timeout: TIME_LIMIT, env: { ...process.env, QUICK: '1' } }, error => done(!error)));
/** @param {string} cwd @param {string} code */
const survives = async (cwd, code) => { writeFileSync(join(cwd, FILE), code); for (const t of TESTS) if (!await run(cwd, t)) return false; return true; };
const scratch = mkdtempSync(join(tmpdir(), 'mutate-')), queue = breaks.filter((_, i) => i % every === 0), total = queue.length, /** @type {Break[]} */ missed = [];
try {
  const desks = Array.from({ length: availableParallelism() }, (_, i) => { const desk = join(scratch, String(i)); for (const d of ['js', 'test', 'package.json']) cpSync(join(root, d), join(desk, d), { recursive: true }); return desk; });
  if (!await survives(desks[0], source)) throw Error('the tests fail before anything is broken');
  await Promise.all(desks.map(async desk => { for (let b = queue.shift(); b; b = queue.shift()) if (await survives(desk, b.code)) missed.push(b); }));
} finally { rmSync(scratch, { recursive: true, force: true }); }

const caught = (total - missed.length) / total;
console.log(`${total} breaks, ${total - missed.length} caught (${(caught * 100).toFixed(1)}%), at least ${LEAST_CAUGHT * 100}% needed`);
for (const b of missed.sort((x, y) => x.start - y.start)) console.log(`missed ${FILE}:${b.loc?.start.line} ${b.kind}${process.argv.includes('--show') ? ` | ${text(b)}` : ''}`);
if (!(caught >= LEAST_CAUGHT)) process.exitCode = 1;
