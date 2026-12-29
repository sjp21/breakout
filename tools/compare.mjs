// Plays two versions of the game side by side and reports every difference: rules and words, picture, and speed.
// usage: node tools/compare.mjs <git commit or branch>   (compares it with the files as they are now; output contains no solutions)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, differences } from '../test/page/picture.js';
import { here, open } from '../test/page/page.mjs';
import { after as situationAfter, everyMove, games, layouts } from '../test/play.mjs';
import { compareRules } from './compare-rules.mjs';
import { print } from './print.mjs';
/** @import { Page } from 'playwright' */
/** @import { RoomName } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { AnyKind, Played } from '../test/play.mjs' */
/** @typedef {{ page: Page, sent: Map<string, number>, errors: string[], close: () => Promise<void> }} Opened */
/** @typedef {{ room: RoomName, now: object, item: string, spot: string }} Example */
/** @typedef {(room: RoomName, now: object) => void} Begin */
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

/** @returns {Example[]} */
function examples() {
	const early = /** @type {Map<string, Example>} */ (new Map()),
		late = /** @type {Map<string, Example>} */ (new Map());
	/** @param {RoomName} room @param {Played<AnyKind>[]} moves */
	const add = (room, moves) => {
		for (const { before, move, result } of moves) {
			const kind = `${room} ${'ending' in result ? result.ending : result.event} ${move.use} ${move.on}`,
				example = { room, now: before, item: move.use, spot: move.on };
			if (early.has(kind)) late.set(kind, example);
			else early.set(kind, example);
		}
	};
	add('cell', everyMove(games.cell, layouts.cell[0]));
	add('clot', everyMove(games.clot, layouts.clot[0]));
	return [...early.values(), ...late.values()];
}
/** @param {Page} page @param {Example[]} moves @returns {Promise<Things[][]>} */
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

/** @type {{ room: RoomName, now: object }[]} */
const PHOTOS = [
	...['', 'paste>chip thread>ring', 'thread>ring thread>hook sack>end paste>OTHER'].map((moves) => ({
		room: /** @type {const} */ ('cell'),
		now: situationAfter(games.cell, layouts.cell[0], moves),
	})),
	...['', 'clay>scrap lump>FLUTTER', 'moss>DRAIN'].map((moves) => ({
		room: /** @type {const} */ ('clot'),
		now: situationAfter(games.clot, layouts.clot[0], moves),
	})),
];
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
/** @template T @param {Opened[]} opened @param {(page: Page, nth: number) => Promise<T>} job */
const onEach = (opened, job) => Promise.all(opened.map(({ page }, i) => job(page, i)));

try {
	await compareRules(old, report);
	const before = await Promise.all([open({ root: old }), open({ root: old })]),
		after = await Promise.all([open(), open()]);
	try {
		const all = examples(),
			halves = [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2)],
			moves = halves.flat();
		const [was, is] = (
			await Promise.all([
				onEach(before, (page, i) => watch(page, halves[i])),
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
			shots = await Promise.all([photos(a.page, PHOTOS, 'before'), photos(b.page, PHOTOS, 'after')]),
			pixels = await Promise.all(shots[0].map((s, i) => changedPixels(a.page, s, shots[1][i])));
		report(
			`photos with more than 50 changed pixels (${pixels.join(', ')}), saved in reports/compare`,
			pixels.filter((n) => n > 50).length,
			pixels.length,
		);
		const rooms = [PHOTOS[0], PHOTOS[3]],
			costs = [await speed(a, rooms), await speed(b, rooms)];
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
