import { namesIn } from './lists.js';
import { isAvailable } from './turn.js';
/** @import { Kind, Room, Use } from './room.ts' */

/** @template {Kind} K @typedef {Pick<Room<K>, 'rules' | 'words'>} Playable */
/** @template {Kind} K @typedef {{ now: K['now'], came: { by: Use<K>, from: Step<K> } | null }} Step */

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} now @returns {Use<K>[]} */
export function uses({ rules, words }, now) {
	const spots = rules.spots(now);
	const items = namesIn(words.items).filter((item) => isAvailable(rules.stock(now, item)));
	return items.flatMap((use) => spots.map((on) => ({ use, on })));
}

/** @template {Kind} K @param {Step<K>} step @returns {Use<K>[]} */
const pathTo = ({ came }) => (came ? [...pathTo(came.from), came.by] : []);

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} start */
function explore(game, start) {
	const { rules } = game;
	const key = (/** @type {K['now']} */ now) => JSON.stringify(rules.gist(now));
	const seen = new Set([key(start)]);
	function* waysOut() {
		/** @type {Step<K>[]} */
		const steps = [{ now: start, came: null }];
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
	return { seen, waysOut: waysOut() };
}

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} start */
export function solve(game, start) {
	const { seen, waysOut } = explore(game, start);
	const wins = [...waysOut];
	return { wins, states: seen.size, best: wins.at(0) };
}

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} now */
export const winnable = (game, now) => !explore(game, now).waysOut.next().done;
