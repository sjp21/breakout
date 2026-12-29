// Opens the real game in a browser with its clock and its dice under our control, so every run is the same.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { basename, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { waitInLine } from '../../tools/queue.mjs';

/** @type {Record<string, string>} */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' };
export const here = fileURLToPath(new URL('../..', import.meta.url));

// Before the first test starts, so waiting never counts as test time. A single picture from tools/look.mjs is light and doesn't wait.
if (process.argv[1]?.startsWith(import.meta.dirname)) await waitInLine(`page test ${basename(process.argv[1])}`);

// Serves the game from `root`. The test helpers always come from this folder, so an older game can be opened with today's helpers.
/** @param {string} root */
async function serve(root) {
	const /** @type {Map<string, number>} */ sent = new Map(),
		server = createServer(async (req, res) => {
			const path = normalize(new URL(req.url ?? '/', 'http://x').pathname);
			try {
				const body = await readFile(join(path.startsWith('/test/') ? here : root, path));
				sent.set(path, body.length);
				res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
			} catch {
				res.writeHead(404).end();
			}
		});
	await new Promise((done) => server.listen(0, '127.0.0.1', () => done(null)));
	return {
		server,
		sent,
		url: `http://127.0.0.1:${/** @type {import('node:net').AddressInfo} */ (server.address()).port}/index.html`,
	};
}

// The game's own fonts from disk. Without them every machine would lay out the page in a different font.
const FONTS = { 'Familjen Grotesk': [400, 600, 700], 'Chakra Petch': [600, 700] };
async function fonts() {
	const faces = Object.entries(FONTS).flatMap(([family, weights]) =>
		weights.map(async (weight) => {
			const name = family.toLowerCase().replace(' ', '-'),
				file = await readFile(
					join(here, `node_modules/@fontsource/${name}/files/${name}-latin-${weight}-normal.woff2`),
				);
			return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${file.toString('base64')}) format("woff2")}`;
		}),
	);
	return (await Promise.all(faces)).join('\n');
}

function control() {
	let clock = 0,
		seed = 1;
	/** @type {FrameRequestCallback[]} */ let waiting = [];
	Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	performance.now = () => clock;
	window.requestAnimationFrame = (f) => waiting.push(f);
	/** @param {number} ms */
	const step = (ms) => {
		clock += ms;
		const now = waiting;
		waiting = [];
		for (const f of now) f(clock);
		return new Promise((done) => {
			const c = new MessageChannel();
			c.port1.onmessage = done;
			c.port2.postMessage(0);
		});
	};
	window.run = async (seconds, ms = 25) => {
		for (let t = 0; t < seconds * 1000; t += ms) await step(ms);
	};
	window.finish = async () => {
		for (let i = 0; game.busy; i++) {
			if (i > 1200) throw Error('a move never finished');
			await step(25);
		}
	};
	window.still = () => step(0);
	window.tap = (id) => {
		const e = document.getElementById(id);
		if (!e) throw Error('nothing to click: ' + id);
		e.click();
	};
	window.evenDice = () => {
		Math.random = () => 0.37;
	};
}

export async function open({ root = here, viewport = { width: 900, height: 640 }, scale = 1 } = {}) {
	const { server, sent, url } = await serve(root),
		/** @type {string[]} */ errors = [];
	const browser = await chromium.launch({
		args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
	});
	const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
	page.on('pageerror', (e) => errors.push(e.message));
	page.on(
		'console',
		(m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push(m.text()),
	);
	await page.route(
		(u) => u.hostname !== '127.0.0.1',
		(r) => r.abort(),
	);
	await page.route('https://fonts.googleapis.com/**', async (r) =>
		r.fulfill({ contentType: 'text/css', body: await fonts() }),
	);
	await page.addInitScript(control);
	await page.goto(url);
	const ready = async () => {
		await page.waitForFunction(() => window.game);
		await page.evaluate(() => {
			window.game.stage.drawing = false;
		});
	};
	await ready();
	const missing = await page.evaluate(
		async (all) => {
			await Promise.all(all.map((f) => document.fonts.load(f)));
			return all.filter((f) => !document.fonts.check(f));
		},
		Object.entries(FONTS).flatMap(([family, weights]) => weights.map((w) => `${w} 16px "${family}"`)),
	);
	if (missing.length) throw Error('missing fonts: ' + missing);
	const reload = async () => {
		await page.reload();
		await ready();
	};
	return {
		page,
		errors,
		sent,
		reload,
		close: async () => {
			await browser.close();
			server.close();
		},
	};
}
