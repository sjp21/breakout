// Helpers for playing the rules without a page. Situations are written the way a player would describe them.
import assert from 'node:assert/strict';
import { namesIn } from '../js/lists.js';
import { ROOTS, rules as cellRules } from '../js/rooms.SPOILERS/cell/rules.js';
import { words as cellWords } from '../js/rooms.SPOILERS/cell/words.js';
import { rules as clotRules } from '../js/rooms.SPOILERS/clot/rules.js';
import { words as clotWords } from '../js/rooms.SPOILERS/clot/words.js';
import { solve, uses } from '../js/solver.js';
/** @import { Move, Result, Use } from '../js/room.ts' */
/** @import { Jobs } from '../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Kinds, RoomName } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { Playable } from '../js/solver.js' */

/** @typedef {Kinds[RoomName]} AnyKind */
/** @template {AnyKind} K @typedef {{ before: K['now'], move: Use<K>, result: Result<K> }} Played */

/** @type {{ readonly [N in RoomName]: Playable<Kinds[N]> }} */
export const games = { cell: { rules: cellRules, words: cellWords }, clot: { rules: clotRules, words: clotWords } };

/** @param {string} spot */
export const isTestPiece = (spot) => spot === 'chip' || spot === 'scrap';

/** @type {Jobs[]} */
const JOBS = [
	{ supply: 'vc', drain: 'vl', flutter: 'vr' },
	{ supply: 'vc', drain: 'vr', flutter: 'vl' },
	{ supply: 'vl', drain: 'vc', flutter: 'vr' },
	{ supply: 'vl', drain: 'vr', flutter: 'vc' },
	{ supply: 'vr', drain: 'vc', flutter: 'vl' },
	{ supply: 'vr', drain: 'vl', flutter: 'vc' },
];

/** @template T @param {T} value @returns {T} */
function deepFreeze(value) {
	if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
	Object.values(value).forEach(deepFreeze);
	return Object.freeze(value);
}

// Every layout the shuffle can deal: five in the cell, six in the clot.
/** @type {{ readonly [N in RoomName]: readonly Kinds[N]['now'][] }} */
export const layouts = deepFreeze({
	cell: ROOTS.map((holding) => ({ ...cellRules.starts[0], holding })),
	clot: JOBS.map((jobs) => ({ ...clotRules.starts[0], jobs })),
});

export const someLayouts = process.env.QUICK
	? { cell: layouts.cell.slice(0, 1), clot: layouts.clot.slice(0, 1) }
	: layouts;

/**
 * What holds for every room is checked here, so that a new room can't be left out.
 * @param {<N extends RoomName>(game: Playable<Kinds[N]>, starts: readonly Kinds[N]['now'][], name: N) => void} check
 */
export function inEveryRoom(check, starts = layouts) {
	/** @template {RoomName} N @param {N} name */
	const checkIn = (name) => check(games[name], starts[name], name);
	namesIn(games).forEach(checkIn);
}

/** What tests call a spot whose place the shuffle decides. @param {AnyKind['now']} now @returns {Record<string, string | undefined>} */
function nicknames(now) {
	if ('holding' in now) return { HOLDING: now.holding, OTHER: ROOTS.find((root) => root !== now.holding) };
	if ('jobs' in now) return { SUPPLY: now.jobs.supply, DRAIN: now.jobs.drain, FLUTTER: now.jobs.flutter };
	return {};
}
/** @param {AnyKind['now']} now @param {string} name */
export const place = (now, name) => nicknames(now)[name] ?? name;

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves */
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

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves */
export function play(game, start, moves) {
	const last = results(game, start, moves).at(-1);
	assert(last, 'no moves to play');
	return last;
}

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves @returns {K['now']} */
export function after(game, start, moves) {
	if (!moves) return start;
	const last = play(game, start, moves);
	assert('now' in last, `the room is finished after ${moves}`);
	return last.now;
}

// The four roots that hold nothing behave alike, so mutation testing (QUICK) explores only one of them.
/** @param {AnyKind['now']} now @returns {string[]} */
const idle = (now) =>
	process.env.QUICK && 'holding' in now ? ROOTS.filter((root) => root !== now.holding).slice(1) : [];

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @returns {Generator<Played<K>, void>} */
export function* playEveryMove(game, start) {
	const { rules } = game;
	const seen = new Set([JSON.stringify(start)]);
	const queue = [deepFreeze(start)];
	const onlyTested = new Set(queue);
	const skipped = idle(start);
	for (const before of queue) {
		for (const move of uses(game, before)) {
			if (skipped.includes(move.on)) continue;
			const result = rules.act(before, move);
			yield { before, move, result };
			const isTest = isTestPiece(move.on);
			if ('ending' in result || (isTest && !onlyTested.has(before))) continue;
			const key = JSON.stringify(result.now);
			if (seen.has(key)) continue;
			seen.add(key);
			const now = deepFreeze(result.now);
			queue.push(now);
			if (isTest) onlyTested.add(now);
		}
	}
}

/** @typedef {WeakMap<object, WeakMap<object, unknown>>} Answers by game, then by start */

/** @template T @param {Answers} answers @param {object} game @param {object} start @param {() => T} workOut */
function once(answers, game, start, workOut) {
	const ofGame = answers.get(game) ?? new WeakMap();
	answers.set(game, ofGame);
	if (!ofGame.has(start)) ofGame.set(start, workOut());
	return /** @type {T} */ (ofGame.get(start));
}

/** @type {Answers} */
const waysOut = new WeakMap();
/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @returns {Move<K>[]} */
export const shortestWayOut = (game, start) =>
	once(waysOut, game, start, () => {
		const { best } = solve(game, start);
		assert(best, 'there is no way out');
		return best;
	});

/** @type {Answers} */
const moves = new WeakMap();
/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @returns {Played<K>[]} */
export const everyMove = (game, start) => once(moves, game, start, () => [...playEveryMove(game, start)]);

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
export function earlyAndLateMoves(game, start) {
	const early = /** @type {Map<string, Played<K> & { kind: string }>} */ (new Map());
	const late = /** @type {typeof early} */ (new Map());
	for (const played of everyMove(game, start)) {
		const { move, result } = played;
		const kind = `${'ending' in result ? result.ending : result.event}, ${move.use} on ${move.on}`;
		(early.has(kind) ? late : early).set(kind, { ...played, kind });
	}
	return [...early.values(), ...late.values()];
}

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
export const everySituation = (game, start) => [...new Set(everyMove(game, start).map((m) => m.before))];
