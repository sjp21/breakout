import { namesIn } from './lists.js';
import { possibleTakes, possibleUse } from './turn.js';
/** @import { Kind, Move, Room, Use } from './room.ts' */

/** @template {Kind} K @typedef {Pick<Room<K>, 'rules' | 'words'>} Playable */
/** @template {Kind} K @typedef {{ now: K['now'], came: { by: Move<K>, from: Step<K> } | null }} Step */

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} now @returns {Use<K>[]} */
export function uses({ rules, words }, now) {
	const spots = rules.spots(now);
	const all = namesIn(words.items).flatMap((use) => spots.map((on) => ({ use, on })));
	return all.filter(possibleUse(rules, now));
}

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} now @returns {Move<K>[]} */
export const possibleMoves = (game, now) => [...uses(game, now), ...possibleTakes(game.rules, now)];

/** @template {Kind} K @param {Step<K>} step @returns {Move<K>[]} */
const pathTo = ({ came }) => (came ? [...pathTo(came.from), came.by] : []);

/** @template {Kind} K @param {Playable<K>} game @param {K['now']} start */
function explore(game, start) {
	const { rules } = game;
	const seen = new Set([JSON.stringify(start)]);
	function* waysOut() {
		/** @type {Step<K>[]} */
		const steps = [{ now: start, came: null }];
		for (const step of steps) {
			for (const move of possibleMoves(game, step.now)) {
				const result = rules.act(step.now, move);
				const came = { by: move, from: step };
				if ('ending' in result) {
					yield pathTo({ now: step.now, came });
					continue;
				}
				const known = JSON.stringify(result.now);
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
