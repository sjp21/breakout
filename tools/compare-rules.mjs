import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Worker, parentPort, workerData } from 'node:worker_threads';
import { namesIn } from '../js/lists.js';
import { games, layouts, playEveryMove } from '../test/play.mjs';
/** @import { Kind } from '../js/room.ts' */
/** @import { Kinds } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from '../test/play.mjs' */

/** @typedef {{ moves: number, badMoves: number, situations: number, badSituations: number }} Count */
/** @typedef {{ cell: Playable<Kinds['cell']>, clot: Playable<Kinds['clot']> }} Games */

/** @param {string} folder @returns {Promise<Games>} */
async function gamesIn(folder) {
	const read = (/** @type {string} */ file) => import(pathToFileURL(join(folder, 'js/rooms.SPOILERS', file)).href);
	const room = async (/** @type {string} */ name) => ({
		rules: (await read(`${name}/rules.js`)).rules,
		words: (await read(`${name}/words.js`)).words,
	});
	return { cell: await room('cell'), clot: await room('clot') };
}

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} now */
const readSituation = ({ rules, words }, now) => ({
	spots: rules.spots(now),
	stock: namesIn(words.items).map((item) => rules.stock(now, item)),
	hint: rules.hint(now),
	look: namesIn(words.spots).map((spot) => rules.look(now, spot)),
	back: namesIn(words.spots).map((spot) => {
		const move = rules.takeBack(now, spot);
		return move && { move, result: rules.act(now, move) };
	}),
});

/** @template {AnyKind} K @param {Playable<K>} old @param {Playable<K>} game @param {K['now']} start @returns {Count} */
function compareLayout(old, game, start) {
	const count = { moves: 0, badMoves: 0, situations: 0, badSituations: 0 };
	/** @type {K['now'] | undefined} */
	let last;
	for (const { before, move, result } of playEveryMove(game, start)) {
		if (before !== last) {
			last = before;
			count.situations++;
			if (!isDeepStrictEqual(readSituation(old, before), readSituation(game, before))) count.badSituations++;
		}
		count.moves++;
		if (!isDeepStrictEqual(old.rules.act(before, move), result)) count.badMoves++;
	}
	return count;
}

/** @param {string} folder @param {number} part @returns {Promise<Count>} */
async function comparePart(folder, part) {
	const old = await gamesIn(folder);
	return part < layouts.cell.length
		? compareLayout(old.cell, games.cell, layouts.cell[part])
		: compareLayout(old.clot, games.clot, layouts.clot[part - layouts.cell.length]);
}

/** @param {string} folder @param {number} part @returns {Promise<Count>} */
const inWorker = (folder, part) =>
	new Promise((done, fail) => {
		new Worker(new URL(import.meta.url), { workerData: { folder, part } }).on('message', done).on('error', fail);
	});

/** @param {string} what @param {number} different @param {number} total */
export function report(what, different, total) {
	console.log(`${different ? `DIFFERENT ${what}: ${different} of` : `same      ${what}:`} ${total}`);
	if (different) process.exitCode = 1;
}

/** @param {string} folder */
export async function compareRules(folder) {
	const old = await gamesIn(folder);
	const parts = Array.from({ length: layouts.cell.length + layouts.clot.length }, (_, part) => part);
	/** @type {Count[]} */
	const counts = [];
	const work = async () => {
		for (let part = parts.shift(); part !== undefined; part = parts.shift()) counts.push(await inWorker(folder, part));
	};
	await Promise.all(Array.from({ length: availableParallelism() }, work));
	/** @param {keyof Count} key */
	const sum = (key) => counts.reduce((total, count) => total + count[key], 0);
	report('result and caption of every move in every situation', sum('badMoves'), sum('moves'));
	report('hints, supplies, spots, looks and taking back in every situation', sum('badSituations'), sum('situations'));
	/** @param {(all: Games) => unknown} read */
	const differs = (read) => Number(!isDeepStrictEqual(read(old), read(games)));
	const rooms = namesIn(games);
	const texts = rooms.map((room) => differs((all) => all[room].words)).reduce((a, b) => a + b);
	report('titles, stories, files, names and descriptions of each room', texts, rooms.length);
	const starts = rooms.map((room) => differs((all) => all[room].rules.starts)).reduce((a, b) => a + b);
	report('situations each room can begin with', starts, rooms.length);
}

if (parentPort) parentPort.postMessage(await comparePart(workerData.folder, workerData.part));
else if (process.argv[1] === import.meta.filename) {
	const folder = process.argv[2];
	if (!folder) throw Error('usage: node tools/compare-rules.mjs <folder with an older version>');
	await compareRules(folder);
}
