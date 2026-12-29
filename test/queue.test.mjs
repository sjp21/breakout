import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
/** @import { AddressInfo, Socket } from 'node:net' */
/** @import { TestContext } from 'node:test' */

const root = fileURLToPath(new URL('..', import.meta.url));
const queue = join(root, 'tools/queue.mjs');

/** Its own line, so these tests never wait for a real heavy run. @param {TestContext} t */
async function lineFor(t) {
	/** @type {Set<Socket>} */
	const line = new Set();
	const running = createServer((waiting) => {
		line.add(waiting);
		waiting.on('error', () => waiting.destroy()).resume();
		waiting.write('a long run');
	});
	const theLongRunEnds = () => {
		running.close();
		for (const waiting of line) waiting.destroy();
	};
	await once(running.listen(0, '127.0.0.1'), 'listening');
	t.after(theLongRunEnds);
	const env = {
		...process.env,
		QUEUE_PORT: String(/** @type {AddressInfo} */ (running.address()).port),
		HAS_TURN: undefined,
		NODE_TEST_CONTEXT: undefined,
		npm_lifecycle_event: undefined,
	};
	/** @param {string[]} command */
	const start = ([program, ...rest], cwd = root) => {
		const run = spawn(program, rest, { cwd, env, detached: true });
		const said = { out: '', err: '' };
		run.stdout.on('data', (text) => (said.out += text));
		run.stderr.on('data', (text) => (said.err += text));
		const ended = once(run, 'close');
		const kill = () => {
			if (run.pid && run.exitCode === null && run.signalCode === null) process.kill(-run.pid, 'SIGKILL');
			return ended;
		};
		t.after(kill);
		/** @param {'out' | 'err'} where @param {string} words */
		const says = async (where, words) => {
			while (!said[where].includes(words)) {
				const [event] = await Promise.race([once(run.stdout, 'data'), once(run.stderr, 'data'), ended]);
				if (typeof event === 'number' || event === null) break;
			}
			assert(said[where].includes(words), `expected "${words}", but it said: ${said.out}${said.err}`);
		};
		return { said, says, ended, kill };
	};
	return { start, theLongRunEnds };
}

/** @param {TestContext} t */
function folderFor(t) {
	const folder = mkdtempSync(join(tmpdir(), 'queue-'));
	t.after(() => rmSync(folder, { recursive: true, force: true }));
	return folder;
}

const PAGE_TESTS = readdirSync(join(root, 'test/page')).filter((name) => name.endsWith('.test.mjs'));
const HEAVY = [
	['npm', 'run', '--silent', 'mutate'],
	['npm', 'run', '--silent', 'compare', '--', 'HEAD'],
	['npm', 'run', '--silent', 'test:page'],
	...PAGE_TESTS.map((name) => [process.execPath, `test/page/${name}`]),
];
for (const command of HEAVY)
	test(`${command.slice(1).join(' ')} waits while another heavy run is busy`, { timeout: 30_000 }, async (t) => {
		const { start } = await lineFor(t);
		const run = start(command);
		await run.says('err', 'Waiting for a long run');
		assert.equal(run.said.out, '');
	});

test('runs that start at once from different folders go one by one', { timeout: 30_000 }, async (t) => {
	const { start, theLongRunEnds } = await lineFor(t);
	const folder = folderFor(t);
	const [job, log] = [join(folder, 'job.mjs'), join(folder, 'log')];
	writeFileSync(
		job,
		`import { appendFileSync } from 'node:fs';
		const note = (what) => appendFileSync(process.argv[2], what);
		note('<');
		setTimeout(() => note('>'), 200);`,
	);
	const runs = ['a', 'b', 'c', 'd'].map((name) => {
		mkdirSync(join(folder, name));
		return start([process.execPath, queue, job, log], join(folder, name));
	});
	await Promise.all(runs.map((run) => run.says('err', 'Waiting for a long run')));
	theLongRunEnds();
	await Promise.all(runs.map((run) => run.ended));
	assert.equal(readFileSync(log, 'utf8'), '<><><><>');
});

const HOLDS_ON = `
	import { waitInLine } from ${JSON.stringify(pathToFileURL(queue).href)};
	await waitInLine('a run');
	console.log('my turn');
	setInterval(() => {}, 1000);`;

test('a run that crashes, and one that gives up waiting, hold up nobody', { timeout: 30_000 }, async (t) => {
	const { start, theLongRunEnds } = await lineFor(t);
	theLongRunEnds();
	const job = join(folderFor(t), 'job.mjs');
	writeFileSync(job, HOLDS_ON);
	const first = start([process.execPath, job]);
	await first.says('out', 'my turn');
	const impatient = start([process.execPath, job]);
	await impatient.says('err', 'Waiting for a run in');
	await impatient.kill();
	const last = start([process.execPath, job]);
	await last.says('err', 'Waiting for a run in');
	assert.equal(last.said.out, '');
	await first.kill();
	await last.says('out', 'my turn');
});

test(
	'a run passes its turn on to the processes it starts, and fails when they fail',
	{ timeout: 30_000 },
	async (t) => {
		const { start, theLongRunEnds } = await lineFor(t);
		theLongRunEnds();
		const job = join(folderFor(t), 'job.mjs');
		writeFileSync(job, 'process.exitCode = 3;');
		const run = start([process.execPath, queue, queue, job]);
		assert.deepEqual(await run.ended, [3, null]);
		assert.deepEqual(run.said, { out: '', err: '' });
	},
);
