// Helpers for playing the rules without a page. Situations are written the way a player would describe them.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { namesIn } from '../js/lists.js';
import { ROOTS, rules as cellRules } from '../js/rooms/cell/rules.js';
import { words as cellWords } from '../js/rooms/cell/words.js';
import { rules as clotRules } from '../js/rooms/clot/rules.js';
import { words as clotWords } from '../js/rooms/clot/words.js';
import { uses } from '../js/solver.js';
/** @import { Result, Use } from '../js/room.ts' */
/** @import { Cell, CellKind } from '../js/rooms/cell/cell.ts' */
/** @import { Clot, ClotKind, Jobs } from '../js/rooms/clot/clot.ts' */
/** @import { Kinds, RoomName } from '../js/rooms/rooms.js' */
/** @import { Playable } from '../js/solver.js' */

/** @typedef {Kinds[RoomName]} AnyKind */
/**
 * One move that was played, the situation it was played in, and what came of it.
 * @template {AnyKind} K @typedef {{ before: K['now'], move: Use<K>, result: Result<K> }} Played
 */

/** @type {{ readonly [N in RoomName]: Playable<Kinds[N]> }} */
export const games = { cell: { rules: cellRules, words: cellWords }, clot: { rules: clotRules, words: clotWords } };

/** Where trying something out is free and never decides the outcome. @param {string} spot */
export const isTestPiece = (spot) => spot === 'chip' || spot === 'scrap';

/** @param {number} seed */
export const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** @type {Jobs[]} */
const JOBS = [
	{ supply: 'vc', drain: 'vl', flutter: 'vr' },
	{ supply: 'vc', drain: 'vr', flutter: 'vl' },
	{ supply: 'vl', drain: 'vc', flutter: 'vr' },
	{ supply: 'vl', drain: 'vr', flutter: 'vc' },
	{ supply: 'vr', drain: 'vc', flutter: 'vl' },
	{ supply: 'vr', drain: 'vl', flutter: 'vc' },
];

// A move that changes the situation it starts from fails at once.
/** @template T @param {T} value @returns {T} */
function deepFreeze(value) {
	if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
	Object.values(value).forEach(deepFreeze);
	return Object.freeze(value);
}

// Every layout the shuffle can deal: five in the cell, six in the clot.
/** @type {{ readonly [N in RoomName]: readonly Kinds[N]['now'][] }} */
export const layouts = deepFreeze({
	cell: ROOTS.map((holding) => ({ ...cellRules.start(seeded(1)), holding })),
	clot: JOBS.map((jobs) => ({ ...clotRules.start(seeded(1)), jobs })),
});

/** Mutation testing (QUICK) tries one layout of each room. */
export const someLayouts = process.env.QUICK
	? { cell: layouts.cell.slice(0, 1), clot: layouts.clot.slice(0, 1) }
	: layouts;

/** @template {string} T @param {{ readonly [K in T]: unknown }} spots @param {string | undefined} name */
function spotIn(spots, name = 'nowhere') {
	const names = namesIn(spots);
	assert(names.includes(name), `there is no spot called ${name}`);
	return name;
}
/** @param {Cell} now @param {string} name */
function placeInCell({ holding }, name) {
	if (name === 'HOLDING') return holding;
	return spotIn(cellWords.spots, name === 'OTHER' ? ROOTS.find((root) => root !== holding) : name);
}
/** @param {Clot} now @param {string} name */
function placeInClot({ jobs }, name) {
	if (name === 'SUPPLY') return jobs.supply;
	if (name === 'DRAIN') return jobs.drain;
	return name === 'FLUTTER' ? jobs.flutter : spotIn(clotWords.spots, name);
}

/**
 * HOLDING, OTHER, SUPPLY, DRAIN and FLUTTER stand for whichever spot has that job in this layout.
 * @overload @param {Cell} now @param {string} name @returns {CellKind['spot']}
 * @overload @param {Clot} now @param {string} name @returns {ClotKind['spot']}
 * @overload @param {Cell | Clot} now @param {string} name @returns {CellKind['spot'] | ClotKind['spot']}
 * @param {Cell | Clot} now @param {string} name
 */
export function place(now, name) {
	return 'holding' in now ? placeInCell(now, name) : placeInClot(now, name);
}

/**
 * Plays "item>spot item>spot" and returns the result of every move. Fails if a player couldn't make one of them.
 * @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves
 */
function results(game, start, moves) {
	/** @type {Result<K>[]} */
	const all = [];
	let now = start;
	for (const move of moves.split(' ').filter(Boolean)) {
		const last = all.at(-1);
		assert(!last || 'now' in last, `the room is already finished before ${move}`);
		if (last) now = last.now;
		const [item, name] = move.split('>');
		const spot = place(start, name);
		const use = uses(game, now).find((u) => u.use === item && u.on === spot);
		assert(use, `the player can't make the move ${move}`);
		all.push(game.rules.act(now, use));
	}
	return all;
}

/** The last result of some moves. @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves */
export function play(game, start, moves) {
	const last = results(game, start, moves).at(-1);
	assert(last, 'no moves to play');
	return last;
}

/** The situation after some moves, or after none. @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves @returns {K['now']} */
export function after(game, start, moves) {
	if (!moves) return start;
	const last = play(game, start, moves);
	assert('now' in last, `the room is finished after ${moves}`);
	return last.now;
}

// The four roots that hold nothing behave alike, so mutation testing (QUICK) explores only one of them.
/** @param {Cell | Clot} now @returns {string[]} */
const idle = (now) =>
	process.env.QUICK && 'holding' in now ? ROOTS.filter((root) => root !== now.holding).slice(1) : [];

/**
 * Every use the player can make, in every real situation of a layout. Test pieces are tried everywhere, but only the
 * real situation at the start explores all their combinations.
 * @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @returns {Generator<Played<K>, void>}
 */
export function* eachMove(game, start) {
	const { rules } = game;
	const seen = new Set([JSON.stringify(start)]);
	const queue = [deepFreeze(start)];
	const atStart = rules.gist(start);
	const skipped = idle(start);
	for (const before of queue) {
		const testing = isDeepStrictEqual(rules.gist(before), atStart);
		for (const move of uses(game, before)) {
			if (skipped.includes(move.on)) continue;
			const result = rules.act(before, move);
			yield { before, move, result };
			if ('ending' in result || (isTestPiece(move.on) && !testing)) continue;
			const key = JSON.stringify(result.now);
			if (seen.has(key)) continue;
			seen.add(key);
			queue.push(deepFreeze(result.now));
		}
	}
}

/** The moves found from each start. @type {Map<unknown, unknown>} */
const found = new Map();
/** The same as a list, found once per layout and shared by the tests. @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
export function everyMove(game, start) {
	const known = /** @type {Played<K>[] | undefined} */ (found.get(start)) ?? [...eachMove(game, start)];
	found.set(start, known);
	return known;
}

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
export const everySituation = (game, start) => [...new Set(everyMove(game, start).map((m) => m.before))];
