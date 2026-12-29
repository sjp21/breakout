// Plays two versions of the game side by side and reports every difference: rules and words, picture, and speed.
// usage: node tools/compare.mjs <git commit or branch>   (compares it with the files as they are now; output contains no solutions)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { describe, differences } from '../test/page/picture.js';
import { here, open } from '../test/page/page.mjs';
import { layouts, place } from '../test/play.mjs';
import { print } from './print.mjs';
import { oldMoves, toNow } from './before-the-split.SPOILERS.mjs';
/** @import { Page } from 'playwright' */
/** @import { RoomName } from '../js/rooms/rooms.js' */
/** @import { OldCell, OldClot, OldRules } from './before-the-split.SPOILERS.mjs' */
/** @typedef {{ page: Page, sent: Map<string, number>, errors: string[], close: () => Promise<void> }} Opened */
/** @typedef {{ room: RoomName, old: OldCell | OldClot, now: object, item: string, spot: string }} Example */
/** Each version of the game takes situations in its own shape. @typedef {(room: RoomName, now: object) => void} Begin */
/** @typedef {ReturnType<typeof import('../test/page/picture.js').things>} Things */

const ref = process.argv[2];
if (!ref) throw Error('which commit or branch should I compare with?');
const old = mkdtempSync(join(tmpdir(), 'compare-')),
	out = join(here, 'reports/compare');
execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', ref], { cwd: here, maxBuffer: 1e9 }) });
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let different = 0;
/** @param {string} what @param {number} count @param {number} total */
const report = (what, count, total) => {
	print(what, count, total);
	if (count) different++;
};

/** @type {OldRules} */
const oldRules = await import(pathToFileURL(join(old, 'js/rules.js')).href);
const starts = oldMoves(oldRules);

// Opens a version of the game, so that both can be driven the same way.
/** @param {string} root @param {boolean} isOld */
async function openVersion(root, isOld) {
	const game = await open({ root });
	if (isOld)
		await game.page.evaluate(async () => {
			(await import('/test/page/before-the-split.js')).modernize();
			window.game.stage.drawing = false;
		});
	return game;
}

// An early and a late example of each kind of move, watched from start to end four times a second.
/** @returns {Example[]} */
function examples() {
	const kinds = /** @type {Map<string, Example>} */ (new Map()),
		late = /** @type {Map<string, Omit<Example, 'now'>>} */ (new Map());
	/** @param {RoomName} room @param {Iterable<{ before: OldCell | OldClot, item: string, spot: string, result: { fx: string } }>} moves */
	const add = (room, moves) => {
		for (const { before, item, spot, result } of moves) {
			const kind = `${room} ${result.fx} ${item} ${spot}`,
				example = { room, old: before, item, spot };
			if (!kinds.has('first ' + kind)) kinds.set('first ' + kind, { ...example, now: toNow(before) });
			else late.set('last ' + kind, example);
		}
	};
	add('cell', starts.cell[0].moves());
	add('clot', starts.clot[0].moves());
	return [...kinds.values(), ...[...late.values()].map((e) => ({ ...e, now: toNow(e.old) }))];
}
/** @param {Page} page @param {{ room: RoomName, now: object, item: string, spot: string }[]} moves @returns {Promise<Things[][]>} */
async function watch(page, moves) {
	const films = await page.evaluate(async (moves) => {
		const { LOOSE, rest, things } = await import('/test/page/picture.js'),
			{ game } = window,
			begin = /** @type {Begin} */ (game.begin),
			films = [];
		evenDice(); // three.js throws the same dice for every object it makes, so a different number of objects would change every later throw
		for (const { room, now, item, spot } of moves) {
			begin(room, structuredClone(now));
			game.stage.time = 0;
			await run(3, 50);
			const film = [],
				move = game.use(item, spot);
			for (let i = 0; game.busy && i < 60; i++) {
				film.push(things(game.stage, LOOSE));
				await run(0.25);
			}
			await move;
			if (!game.isOver) {
				await run(9, 50);
				await rest(game.stage);
				film.push(things(game.stage, LOOSE));
			}
			films.push(JSON.stringify(film));
		}
		return films;
	}, moves);
	return films.map((f) => JSON.parse(f));
}

/** @type {[RoomName, string[]][]} */
const PHOTOS = [
	['cell', []],
	['cell', ['paste>chip', 'thread>ring']],
	['cell', ['thread>ring', 'thread>hook', 'sack>end', 'paste>OTHER']],
	['clot', []],
	['clot', ['clay>scrap', 'lump>FLUTTER']],
	['clot', ['moss>DRAIN']],
];
/** The situation on each photo, in the shape of both versions. */
const posed = PHOTOS.map(([room, moves]) => {
	/** @type {OldCell | OldClot} */ let old = starts[room][0].start;
	const { act } = /** @type {{ act(state: object, item: string, spot: string): { state: OldCell | OldClot } }} */ (
		oldRules
	);
	for (const move of moves) {
		const [item, name] = move.split('>');
		old = act(old, item, place(layouts[room][0], name)).state;
	}
	return { room, old, now: toNow(old) };
});
/** @param {Page} page @param {{ room: RoomName, now: object }[]} poses @param {string} side */
async function photos(page, poses, side) {
	const shots = [];
	for (const [i, pose] of poses.entries()) {
		await page.evaluate(async ({ room, now }) => {
			const { rest } = await import('/test/page/picture.js'),
				{ game } = window,
				begin = /** @type {Begin} */ (game.begin);
			begin(room, now);
			game.stage.time = 0;
			await run(9, 50);
			await rest(game.stage);
			game.stage.drawing = true;
			await still();
			game.stage.drawing = false;
		}, pose);
		const png = await page.screenshot();
		writeFileSync(join(out, `${i + 1}-${pose.room}-${side}.png`), png);
		shots.push(png);
	}
	return shots;
}
/** @param {Page} page @param {Buffer} a @param {Buffer} b */
const changedPixels = (page, a, b) =>
	page.evaluate(
		async (shots) => {
			const { pixels } = await import('/test/page/picture.js'),
				[x, y] = await Promise.all(shots.map(pixels));
			let n = 0;
			for (let i = 0; i < x.length; i += 4)
				if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 8) n++;
			return n;
		},
		[a, b].map((s) => s.toString('base64')),
	);
/** @param {Opened} game @param {{ room: RoomName, now: object }[]} rooms @returns {Promise<Record<string, number>>} */
const speed = async ({ page, sent }, rooms) => ({
	kilobytes: [...sent].filter(([p]) => !p.startsWith('/test/')).reduce((a, [, n]) => a + n, 0) / 1000,
	...(await page.evaluate(async (rooms) => {
		const { cost, work } = await import('/test/page/cost.js'),
			r = /** @type {Record<string, number>} */ ({}),
			{ game } = window,
			begin = /** @type {Begin} */ (game.begin);
		for (const { room, now } of rooms) {
			begin(room, now);
			await run(3);
			const c = await cost(game.stage);
			Object.assign(r, {
				[`draw calls, ${room}`]: c.calls,
				[`triangles, ${room}`]: c.triangles,
				[`ms of work per frame, ${room}`]: work(game.stage),
			});
		}
		return r;
	}, rooms)),
});
/** The same thing in the shape of the old version. @template {{ old: object }} T @param {T} example */
const inOldShape = (example) => ({ ...example, now: example.old });

/** Runs one job after another on each page. @template T @param {Opened[]} games @param {(page: Page, nth: number) => Promise<T>} job */
const onEach = (games, job) => Promise.all(games.map((game, i) => job(game.page, i)));

try {
	const rules = new Promise((done, fail) =>
		new Worker(new URL('./compare-rules.mjs', import.meta.url), { workerData: old })
			.on('message', (/** @type {Parameters<typeof report>} */ line) => report(...line))
			.on('error', fail)
			.on('exit', done),
	);
	await rules;
	const before = await Promise.all([openVersion(old, true), openVersion(old, true)]),
		after = await Promise.all([openVersion(here, false), openVersion(here, false)]);
	try {
		const all = examples(),
			halves = [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2)],
			moves = halves.flat();
		const [was, is] = (
			await Promise.all([
				onEach(before, (page, i) => watch(page, halves[i].map(inOldShape))),
				onEach(after, (page, i) => watch(page, halves[i])),
			])
		).map((films) => films.flat());
		const bad = was.filter(
			(film, i) => film.length !== is[i].length || film.some((f, k) => differences(f, is[i][k], 0.02).length),
		);
		report(`every kind of move, watched to the end (${was.flat().length} moments)`, bad.length, was.length);
		writeFileSync(
			join(out, 'moves.SPOILERS.txt'),
			was
				.flatMap((film, i) =>
					bad.includes(film)
						? `${JSON.stringify(moves[i])}: ${film.length} and ${is[i].length} moments; ${film
								.map(
									(f, k) =>
										describe(differences(f, is[i][k] ?? [], 0.02))
											.slice(0, 3)
											.join(', ') || '-',
								)
								.join(' | ')}`
						: [],
				)
				.join('\n'),
		);
		const [a, b] = [before[0], after[0]],
			shots = await Promise.all([photos(a.page, posed.map(inOldShape), 'before'), photos(b.page, posed, 'after')]),
			pixels = await Promise.all(shots[0].map((s, i) => changedPixels(a.page, s, shots[1][i])));
		report(
			`photos with more than 50 changed pixels (${pixels.join(', ')}), saved in reports/compare`,
			pixels.filter((n) => n > 50).length,
			pixels.length,
		);
		const rooms = [posed[0], posed[3]],
			costs = [await speed(a, rooms.map(inOldShape)), await speed(b, rooms)];
		for (const k of Object.keys(costs[0]))
			console.log(`          ${k}: ${+costs[0][k].toFixed(3)} before, ${+costs[1][k].toFixed(3)} after`);
		const errors = [...before, ...after].flatMap((g) => g.errors);
		report('errors in the console', errors.length, errors.length);
		writeFileSync(join(out, 'errors.SPOILERS.txt'), errors.join('\n'));
	} finally {
		await Promise.all([...before, ...after].map((g) => g.close()));
	}
} finally {
	rmSync(old, { recursive: true, force: true });
}
if (different) process.exitCode = 1;
