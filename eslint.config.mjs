import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

// Comments nobody should need: unfinished work, and anything that silences a check.
/** @param {string[]} more */
const noComments = (...more) => /** @type {['error', object]} */ (['error', { terms: ['todo', 'fixme', 'hack', 'xxx', '@ts-ignore', '@ts-nocheck', 'eslint-disable', ...more], location: 'anywhere' }]);

// What test/page/page.mjs and the game put into the page.
const PAGE = /** @type {const} */ ({ ...globals.browser, game: 'readonly', run: 'readonly', finish: 'readonly', still: 'readonly', evenDice: 'readonly', tap: 'readonly' });

const SKIPS = '/^(skip|only|todo)$/';
const SKIPPING = [
  `CallExpression[callee.property.name=${SKIPS}]`, `MemberExpression[object.name=/^(test|it|describe|suite)$/]:matches([property.name=${SKIPS}], [property.value=${SKIPS}])`,
  `CallExpression > ObjectExpression > Property:matches([key.name=${SKIPS}], [key.value=${SKIPS}])`, `ImportSpecifier[imported.name=${SKIPS}]`,
].map(selector => ({ selector, message: 'Every test runs, every time.' }));

// `any` switches the type check off for whatever it touches. In JavaScript it can only hide in a type comment.
/** @type {import('eslint').Rule.RuleModule} */
const noAny = { create: ({ sourceCode, filename, report }) => ({ Program(node) {
  const message = 'Say what it is instead of any.';
  if (filename.endsWith('.ts') && /\bany\b/.test(sourceCode.text.replace(/\/\*[^]*?\*\/|\/\/.*/g, ''))) report({ node, message });
  for (const c of sourceCode.getAllComments()) if (c.loc && /@\w/.test(c.value) && /[{<(|&:,=]\s*any\b|\{\s*[*?]\s*\}/.test(c.value)) report({ loc: c.loc, message });
} }) };

// ESLint can't read TypeScript. js/types.ts holds only types, which tsc checks, so here only its comments and its text matter.
const commentsOnly = { parse(/** @type {string} */ text) {
  const at = (/** @type {number} */ i) => { const lines = text.slice(0, i).split('\n'); return { line: lines.length, column: lines[lines.length - 1].length }; };
  const place = (/** @type {number} */ start, /** @type {number} */ end) => ({ start, end, range: [start, end], loc: { start: at(start), end: at(end) } });
  const comments = [...text.matchAll(/\/\*([^]*?)\*\/|\/\/(.*)/g)].map(m => ({ type: m[1] === undefined ? 'Line' : 'Block', value: m[1] ?? m[2], ...place(m.index, m.index + m[0].length) }));
  return { type: 'Program', sourceType: 'module', body: [], tokens: [], comments, ...place(0, text.length) };
} };

export default defineConfig(
  globalIgnores(['vendor/', 'playtest-1/', 'reports/']),
  { files: ['**/*.ts'], languageOptions: { parser: commentsOnly } },
  js.configs.recommended,
  {
    linterOptions: { noInlineConfig: true },
    plugins: { here: { rules: { 'no-any': noAny } } },
    rules: { 'no-warning-comments': noComments('@ts-expect-error'), 'no-unused-vars': ['error', { ignoreRestSiblings: true }], 'no-empty': ['error', { allowEmptyCatch: true }], 'here/no-any': 'error' },
  },
  { files: ['test/**', 'tools/**', '*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['js/**'], ignores: ['js/rules.js'], languageOptions: { globals: globals.browser } },
  { files: ['test/page/*.js'], languageOptions: { globals: { ...Object.fromEntries(Object.keys(globals.node).map(k => [k, 'off'])), ...PAGE } } },
  { files: ['test/page/*.mjs', 'tools/compare.mjs', 'tools/look.js'], languageOptions: { globals: PAGE } },
  { files: ['tools/look.js'], languageOptions: { sourceType: 'commonjs' } },
  // The rules know nothing about graphics, sound or the page: no globals of the browser, and none of these files.
  { files: ['js/rules.js'], rules: {
    'no-restricted-imports': ['error', { patterns: [{ regex: '(^|/)(three|stage|kit|main|sound)(\\.|/|$)', message: 'The rules stay free of graphics.' }] }],
    'no-restricted-syntax': ['error', { selector: 'ImportExpression', message: 'The rules stay free of graphics.' }],
  } },
  { files: ['test/**'], rules: { 'no-restricted-syntax': ['error', ...SKIPPING] } },
  { files: ['test/types.check.js'], rules: { 'no-warning-comments': noComments() } },
);
