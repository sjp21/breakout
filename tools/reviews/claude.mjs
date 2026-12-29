import { spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NotReviewed } from './change.mjs';
/** @import { Question } from './questions.mjs' */

const MODEL = 'claude-opus-5-6',
	EFFORT = 'high',
	LONGEST = 240_000,
	MOST_DOLLARS = 3,
	CLAUDE = fileURLToPath(new URL('node_modules/.bin/claude', import.meta.url));

/** @param {string} lines */
const parsed = (lines) =>
	lines.split('\n').flatMap((line) => {
		try {
			return [JSON.parse(line)];
		} catch {
			return [];
		}
	});

// A terminal breaks the long token over two lines, and a copy of it keeps the break.
const joined = (token = '') => token.replace(/\s/g, '');

/** @type {Record<string, string>} */
const REASONS = {
	rate_limit: 'the Claude usage limit is reached',
	authentication_failed: 'the Claude token is missing or refused',
	model_not_found: 'this Claude account can’t use the model',
	overloaded: 'Claude is overloaded, so try again later',
	server_error: 'Claude has trouble, so try again later',
};

/** @param {{ result?: unknown, api_error_status?: unknown }} answer @param {string} [kind] */
function reason({ result, api_error_status: status }, kind = '') {
	if (/^Invalid auth token/.test(String(result))) return 'the Claude token is damaged';
	return REASONS[kind] ?? `Claude gave no answer${typeof status === 'number' ? ` (error ${status})` : ''}`;
}

// The names come from the answers themselves, because Claude Code's own totals repeat the name it asked for.
/** @param {string} check @param {string[]} models @param {{ input_tokens?: number, cache_creation_input_tokens?: number, cache_read_input_tokens?: number, output_tokens?: number }} used */
const note = (check, models, used) => {
	const text = `${check}: answered by ${models.join(', ') || 'nobody'} at ${EFFORT} effort: ${(used.input_tokens ?? 0) + (used.cache_creation_input_tokens ?? 0) + (used.cache_read_input_tokens ?? 0)} tokens read, ${used.output_tokens ?? 0} written.\n\n`;
	if (process.env.NOTES) appendFileSync(process.env.NOTES, text);
	else console.error(text.trim());
};

/** Asks Claude one question. It gets no tools, no settings and an empty folder, so it can only answer. @param {Question} question @param {string} code @returns {Promise<never[]>} */
export async function askClaude({ check, prompt, answer: item }, code, program = CLAUDE) {
	const schema = {
		type: 'object',
		required: ['findings'],
		additionalProperties: false,
		properties: { findings: { type: 'array', items: item } },
	};
	const empty = mkdtempSync(join(tmpdir(), 'reviewer-'));
	try {
		const args = [
			'-p',
			'--safe-mode',
			'--tools',
			'',
			'--strict-mcp-config',
			'--no-session-persistence',
			'--model',
			MODEL,
			'--effort',
			EFFORT,
			'--max-budget-usd',
			String(MOST_DOLLARS),
			'--system-prompt',
			readFileSync(prompt, 'utf8'),
			'--output-format',
			'stream-json',
			'--verbose',
			'--json-schema',
			JSON.stringify(schema),
		];
		const claude = spawn(program, args, {
			cwd: empty,
			timeout: LONGEST,
			stdio: ['pipe', 'pipe', 'ignore'],
			env: {
				...process.env,
				HOME: empty,
				DISABLE_AUTOUPDATER: '1',
				CLAUDE_CODE_OAUTH_TOKEN: joined(process.env.CLAUDE_CODE_OAUTH_TOKEN),
			},
		});
		let said = '';
		claude.stdout.setEncoding('utf8').on('data', (part) => (said += part));
		claude.stdin.on('error', () => {}).end(code);
		const { code: exit, signal } = await new Promise((done, fail) =>
			claude.on('error', fail).on('close', (code, signal) => done({ code, signal })),
		);
		if (signal) throw new NotReviewed('Claude took too long');
		const messages = parsed(said),
			answer = messages.findLast((m) => m.type === 'result') ?? {};
		/** @type {string[]} */ const models = [
			...new Set(messages.filter((m) => m.type === 'assistant').map((m) => m.message.model)),
		].filter((m) => m !== '<synthetic>');
		note(check, models, answer.usage ?? {});
		if (models.some((m) => !m.startsWith(MODEL)))
			throw new NotReviewed('another model answered than the one that was measured');
		if (exit === 0 && !answer.is_error && answer.subtype === 'success' && answer.structured_output)
			return answer.structured_output.findings;
		throw new NotReviewed(reason(answer, messages.findLast((m) => m.type === 'assistant')?.error));
	} finally {
		rmSync(empty, { recursive: true, force: true });
	}
}
