// Every move and every situation, in the rules of both versions. Also runs by itself: node tools/compare-rules.mjs <old checkout>
// Each layout is a part, and the parts are shared out over the processor's cores.
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Worker, parentPort, workerData } from 'node:worker_threads';
import { namesIn } from '../js/lists.js';
import { games, layouts, seeded } from '../test/play.mjs';
import { print } from './print.mjs';
import { oldMoves, oldRooms, toMove, toNow, toResult } from './before-the-split.SPOILERS.mjs';
/** @import { Kind } from '../js/room.ts' */
/** @import { Playable } from '../js/solver.js' */
/** @import { OldCell, OldClot, OldLayout, OldRoom, OldRules } from './before-the-split.SPOILERS.mjs' */

/** @typedef {{ moves: number, badMoves: number, situations: number, badSituations: number }} Count */

/** @param {string} folder @returns {Promise<OldRules>} */
const readOld = (folder) => import(pathToFileURL(join(folder, 'js/rules.js')).href);

/**
 * @template {Kind} K
 * @template {OldCell | OldClot} S
 * @param {Playable<K>} game @param {OldRoom<K, S>} old @param {OldLayout<K, S>} layout @param {(old: S) => K['now']} translate
 * @returns {Count}
 */
function compareLayout({ rules, words }, old, layout, translate) {
	const items = namesIn(words.items);
	const allSpots = namesIn(words.spots);

	/** @param {S} before @param {K['now']} now */
	const sameSituation = (before, now) => {
		/** @param {K['item']} item */
		const oldStock = (item) => {
			const count = old.count(before, item);
			if (item === 'thread' || item === 'sack') return count ? 'ready' : 'in use';
			return count === Infinity ? 'ready' : count;
		};
		/** @param {K['spot']} spot */
		const oldBack = (spot) => {
			const back = old.takeBack(before, spot);
			if (!back) return null;
			const move = back.item === 'thread' ? toMove(back.item, spot) : { take: back.item, from: spot };
			return { move, result: toResult(back) };
		};
		/** @param {K['spot']} spot */
		const newBack = (spot) => {
			const move = rules.takeBack(now, spot);
			return move && { move, result: rules.act(now, move) };
		};
		return isDeepStrictEqual(
			{
				spots: old.spots(before),
				stock: items.map(oldStock),
				hint: [0, 1, 2].map((level) => old.hint(before, level)),
				look: allSpots.map((spot) => old.look(before, spot)),
				back: allSpots.map(oldBack),
			},
			{
				spots: rules.spots(now),
				stock: items.map((item) => rules.stock(now, item)),
				hint: rules.hint(now),
				look: allSpots.map((spot) => rules.look(now, spot)),
				back: allSpots.map(newBack),
			},
		);
	};

	const count = { moves: 0, badMoves: 0, situations: 0, badSituations: 0 };
	/** @type {S | undefined} */
	let last;
	let now = translate(layout.start);
	for (const { before, item, spot, result } of layout.moves()) {
		if (before !== last) {
			last = before;
			now = translate(before);
			count.situations++;
			if (!sameSituation(before, now)) count.badSituations++;
		}
		count.moves++;
		if (!isDeepStrictEqual(toResult(result), rules.act(now, toMove(item, spot)))) count.badMoves++;
	}
	return count;
}

/** @typedef {[before: unknown, after: unknown]} Pair */
/** @param {readonly Pair[]} pairs */
const different = (pairs) => pairs.filter(([before, after]) => !isDeepStrictEqual(before, after)).length;

/** @template {Kind} K, S @param {Playable<K>} game @param {OldRoom<K, S>} old @returns {Pair[]} */
const spotNames = ({ words }, old) => namesIn(words.spots).map((spot) => [old.spotName(spot), words.spots[spot].name]);

/** @param {OldRules} old @param {'cell' | 'clot'} room @returns {Pair[]} */
function itemsAndFiles(old, room) {
	const items = Object.entries(games[room].words.items);
	const files = games[room].words.files;
	return [
		[Object.entries(old.ITEMS[room]), items.map(([item, { name }]) => [item, name])],
		[Object.entries(old.INFO[room]), items.map(([item, { info }]) => [item, info])],
		[old.FILES[room], files.map(({ title, text }) => [title, text])],
	];
}

/** @param {OldRules} old @returns {Pair[]} */
function fixedTexts(old) {
	const { cell, clot } = games;
	const rooms = oldRooms(old);
	const quiet = Object.entries(cell.words.spots).flatMap(([spot, words]) => (words.quiet ? [spot] : []));
	return [
		...itemsAndFiles(old, 'cell'),
		...itemsAndFiles(old, 'clot'),
		...spotNames(cell, rooms.cell),
		...spotNames(clot, rooms.clot),
		[[...old.ROOTS], quiet],
	];
}

/** @param {OldRules} old @param {number} seed @returns {Pair[]} */
const deals = (old, seed) => [
	[toNow(old.newState('cell', seeded(seed))), games.cell.rules.start(seeded(seed))],
	[toNow(old.newState('clot', seeded(seed))), games.clot.rules.start(seeded(seed))],
];

/** @param {string} folder @param {number} part @returns {Promise<Count>} */
async function comparePart(folder, part) {
	const old = await readOld(folder);
	const { cell, clot } = oldMoves(old);
	const rooms = oldRooms(old);
	return part < cell.length
		? compareLayout(games.cell, rooms.cell, cell[part], (state) => toNow(state))
		: compareLayout(games.clot, rooms.clot, clot[part - cell.length], (state) => toNow(state));
}

/** @param {string} folder @param {number} part @returns {Promise<Count>} */
const inWorker = (folder, part) =>
	new Promise((done, fail) => {
		new Worker(new URL(import.meta.url), { workerData: { folder, part } }).on('message', done).on('error', fail);
	});

/** @param {string} folder @param {(what: string, different: number, total: number) => void} report */
async function compareAll(folder, report) {
	const old = await readOld(folder);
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
	const texts = fixedTexts(old);
	report('files, and names and descriptions of items and spots', different(texts), texts.length);
	const dealt = Array.from({ length: 1000 }, (_, i) => deals(old, i + 1)).flat();
	report('situations the shuffle deals', different(dealt), dealt.length);
}

if (typeof workerData === 'object' && workerData) {
	parentPort?.postMessage(await comparePart(workerData.folder, workerData.part));
} else if (parentPort) {
	await compareAll(workerData, (...line) => parentPort?.postMessage(line));
} else {
	const folder = process.argv[2];
	if (!folder) throw Error('usage: node tools/compare-rules.mjs <folder with an older version>');
	await compareAll(folder, (what, count, total) => {
		print(what, count, total);
		if (count) process.exitCode = 1;
	});
}
