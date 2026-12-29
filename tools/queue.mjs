// Heavy runs take turns on one computer, whichever copy of the game they come from.
// Usage: node tools/queue.mjs <what node should run once it is our turn>
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// Whoever listens on this port has the turn. The system frees a port when its process ends, even after a crash.
const PORT = Number(process.env.QUEUE_PORT ?? 21747);
const HOST = '127.0.0.1';

/** @param {string} what @returns {Promise<boolean>} */
const claim = (what) =>
	new Promise((done, fail) => {
		const server = createServer((waiting) => {
			waiting.on('error', () => waiting.destroy());
			waiting.unref().resume().write(`${what} in ${process.cwd()} (process ${process.pid})`);
		});
		server.on('error', (error) => ('code' in error && error.code === 'EADDRINUSE' ? done(false) : fail(error)));
		server.listen(PORT, HOST, () => done(true)).unref();
	});

const untilItEnds = () =>
	new Promise((done) => {
		const running = connect(PORT, HOST);
		const noAnswer = () =>
			console.error(`Waiting for port ${PORT}, but the program that has it doesn't say what it is.`);
		running.setTimeout(10_000, noAnswer);
		running.once('data', (name) => {
			running.setTimeout(0);
			console.error(`Heavy runs take turns on this computer. Waiting for ${name}.`);
		});
		let reached = false;
		running.on('connect', () => (reached = true));
		running.on('error', () => running.destroy());
		running.on('close', () => {
			if (reached && !running.bytesRead) noAnswer();
			done(null);
		});
	});

/** Resolves when no other heavy run is left. This one then has the turn until its process ends, and so do the processes it starts. @param {string} what */
export async function waitInLine(what) {
	if (process.env.HAS_TURN) return;
	while (!(await claim(what))) {
		await untilItEnds();
		await pause(500);
	}
	process.env.HAS_TURN = 'yes';
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const job = process.argv.slice(2);
	await waitInLine(process.env.npm_lifecycle_event ?? job.join(' '));
	const run = spawn(process.execPath, job, { stdio: 'inherit' });
	for (const signal of /** @type {const} */ (['SIGINT', 'SIGTERM', 'SIGHUP']))
		process.on(signal, () => run.kill(signal));
	const [code] = await once(run, 'exit');
	process.exitCode = code ?? 1;
}
