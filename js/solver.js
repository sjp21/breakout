// Finds the ways out of any room, by trying everything the player could use.
import { namesIn } from './lists.js';
import { isAvailable } from './turn.js';
/** @import { Kind, Room, Use } from './room.ts' */

/**
 * The part of a room that can be played without graphics.
 * @template {Kind} K @typedef {Pick<Room<K>, 'rules' | 'words'>} Playable
 */
/** @template {Kind} K @typedef {{ now: K['now'], came: { by: Use<K>, from: Step<K> } | null }} Step */

/** Every use the player can make now. @template {Kind} K @param {Playable<K>} game @param {K['now']} now @returns {Use<K>[]} */
export function uses({ rules, words }, now) {
	const spots = rules.spots(now);
	const items = namesIn(words.items).filter((item) => isAvailable(rules.stock(now, item)));
	return items.flatMap((use) => spots.map((on) => ({ use, on })));
}

/** @template {Kind} K @param {Step<K>} step @returns {Use<K>[]} */
const pathTo = ({ came }) => (came ? [...pathTo(came.from), came.by] : []);

/**
 * Yields the shortest way out through each situation, the shortest of all first, and collects the situations it has been in.
 * @template {Kind} K @param {Playable<K>} game @param {K['now']} start @param {Set<string>} seen
 */
function* waysOut(game, start, seen) {
	const { rules } = game;
	const key = (/** @type {K['now']} */ now) => JSON.stringify(rules.gist(now));
	/** @type {Step<K>[]} */
	const steps = [{ now: start, came: null }];
	seen.add(key(start));
	for (const step of steps) {
		for (const use of uses(game, step.now)) {
			const result = rules.act(step.now, use);
			const came = { by: use, from: step };
			if ('ending' in result) {
				yield pathTo({ now: step.now, came });
				continue;
			}
			const known = key(result.now);
			if (seen.has(known)) continue;
			seen.add(known);
			steps.push({ now: result.now, came });
		}
	}
}

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} start */
export function solve(game, start) {
	/** @type {Set<string>} */
	const seen = new Set();
	const wins = [...waysOut(game, start, seen)];
	return { wins, states: seen.size, best: wins.at(0) };
}

/** Whether there is still a way out. Stops at the first one. @template {Kind} K @param {Playable<K>} game @param {K['now']} now */
export const winnable = (game, now) => !waysOut(game, now, new Set()).next().done;
