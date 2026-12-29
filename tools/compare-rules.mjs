import { existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Worker, parentPort, workerData } from 'node:worker_threads';
import { namesIn } from '../js/lists.js';
import { games, layouts, playEveryMove } from '../test/play.mjs';
/** @import { Kind } from '../js/room.ts' */
/** @import { Kinds, RoomName } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from '../test/play.mjs' */

/** @typedef {{ moves: number, badMoves: number, situations: number, badSituations: number }} Count */
/** @typedef {{ folder: string, room: RoomName, layout: number }} Part */

/** @param {string} folder @param {string} file */
const inRooms = (folder, file) => join(folder, 'js/rooms.SPOILERS', file);

/** @template {RoomName} N @param {string} folder @param {N} name @returns {Promise<Playable<Kinds[N]>>} */
async function gameIn(folder, name) {
	const read = (/** @type {string} */ file) => import(pathToFileURL(inRooms(folder, `${name}/${file}`)).href);
	return { rules: (await read('rules.js')).rules, words: (await read('words.js')).words };
}

/** @param {string} folder */
export function roomsInBoth(folder) {
	const rooms = namesIn(games).filter((name) => existsSync(inRooms(folder, name)));
	if (!rooms.length) throw Error('the older version has none of these rooms');
	return rooms;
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

/** @template {RoomName} N @param {Part & { room: N }} part */
const comparePart = async ({ folder, room, layout }) =>
	compareLayout(await gameIn(folder, room), games[room], layouts[room][layout]);

/** @param {Part} workerData @returns {Promise<Count>} */
const inWorker = (workerData) =>
	new Promise((done, fail) => {
		new Worker(new URL(import.meta.url), { workerData }).on('message', done).on('error', fail);
	});

/** @param {string} what @param {number} different @param {number} total */
export function report(what, different, total) {
	console.log(`${different ? `DIFFERENT ${what}: ${different} of` : `same      ${what}:`} ${total}`);
	if (different) process.exitCode = 1;
}

/** @param {string} folder */
export async function compareRules(folder) {
	const rooms = roomsInBoth(folder);
	for (const room of namesIn(games))
		if (!rooms.includes(room)) console.log(`new       the ${room}: nothing to compare with`);
	const parts = rooms.flatMap((room) => layouts[room].map((_, layout) => ({ folder, room, layout })));
	/** @type {Count[]} */
	const counts = [];
	const work = async () => {
		for (let part = parts.shift(); part; part = parts.shift()) counts.push(await inWorker(part));
	};
	await Promise.all(Array.from({ length: availableParallelism() }, work));
	/** @param {keyof Count} key */
	const sum = (key) => counts.reduce((total, count) => total + count[key], 0);
	report('result and caption of every move in every situation', sum('badMoves'), sum('moves'));
	report('hints, supplies, spots, looks and taking back in every situation', sum('badSituations'), sum('situations'));
	const pairs = await Promise.all(rooms.map(async (room) => ({ old: await gameIn(folder, room), now: games[room] })));
	/** @param {(game: { words: unknown, rules: { starts: unknown } }) => unknown} read */
	const differing = (read) => pairs.filter(({ old, now }) => !isDeepStrictEqual(read(old), read(now))).length;
	report(
		'titles, stories, files, names and descriptions of each room',
		differing((game) => game.words),
		rooms.length,
	);
	report(
		'situations each room can begin with',
		differing((game) => game.rules.starts),
		rooms.length,
	);
}

if (parentPort) parentPort.postMessage(await comparePart(workerData));
else if (process.argv[1] === import.meta.filename) {
	const folder = process.argv[2];
	if (!folder) throw Error('usage: node tools/compare-rules.mjs <folder with an older version>');
	await compareRules(folder);
}
