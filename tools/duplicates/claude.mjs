import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NotReviewed } from './change.mjs';

const MODEL = 'claude-opus-5-6', EFFORT = 'high', LONGEST = 240_000;
const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));

const place = { type: 'object', properties: { file: { type: 'string' }, first: { type: 'integer' }, last: { type: 'integer' } }, required: ['file', 'first', 'last'], additionalProperties: false };
const ANSWER = { type: 'object', required: ['duplicates'], additionalProperties: false, properties: { duplicates: { type: 'array', items: { type: 'object', required: ['job', 'change', 'places'], additionalProperties: false, properties: {
  job: { type: 'string', description: 'The job both places do' }, change: { type: 'string', description: 'A change that would have to be made in both' }, places: { type: 'array', items: place, minItems: 2, maxItems: 2 },
} } } } };

/** @param {string} text */
const parsed = text => { try { return JSON.parse(text); } catch { return {}; } };

/** @typedef {{ file: string, first: number, last: number }} Place */
/** @typedef {{ job: string, change: string, places: [Place, Place] }} Duplicate */

/**
 * Asks Claude for the duplicates. It gets no tools, no settings and an empty folder, so it can only answer.
 * @param {string} code @returns {Promise<Duplicate[]>}
 */
export async function askClaude(code, program = here('node_modules/.bin/claude')) {
  const empty = mkdtempSync(join(tmpdir(), 'reviewer-'));
  try {
    const args = ['-p', '--safe-mode', '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--model', MODEL, '--effort', EFFORT, '--system-prompt', readFileSync(here('prompt.md'), 'utf8'), '--output-format', 'json', '--json-schema', JSON.stringify(ANSWER)];
    const claude = spawn(program, args, { cwd: empty, timeout: LONGEST, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, HOME: empty, DISABLE_AUTOUPDATER: '1' } });
    let said = '';
    claude.stdout.setEncoding('utf8').on('data', part => said += part);
    claude.stdin.on('error', () => {}).end(code);
    const { code: exit, signal } = await new Promise((done, fail) => claude.on('error', fail).on('close', (code, signal) => done({ code, signal })));
    if (signal) throw new NotReviewed('Claude took too long');
    const answer = parsed(said);
    if (exit === 0 && !answer.is_error && answer.subtype === 'success' && answer.structured_output) return answer.structured_output.duplicates;
    const why = answer.is_error ? String(answer.result) : '';
    throw new NotReviewed(/limit/i.test(why) ? 'the Claude usage limit is reached' : /authenticat|log(ged)? ?in|401/i.test(why) ? 'the Claude token is missing or refused' : 'Claude gave no answer');
  } finally { rmSync(empty, { recursive: true, force: true }); }
}
