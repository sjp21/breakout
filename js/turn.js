/** @import { Kind, Left, Result, Rules, Stock, Take, Use } from './room.ts' */

/**
 * @template {Kind} K
 * @typedef {{ event: K['event'], now: K['now'], effect: string, spent?: string }
 *   | { ending: K['ending'], effect: string, spent?: string }} Outcome
 */

/** @param {Stock} stock */
export const isAvailable = (stock) => stock !== 'in use' && stock !== 0;

/**
 * @template {Kind} K @param {Pick<Rules<K>, 'spots' | 'stock'>} rules @param {K['now']} now
 * @returns {(use: Use<K>) => boolean}
 */
export function possibleUse({ spots, stock }, now) {
	const there = spots(now);
	return ({ use, on }) => there.includes(on) && isAvailable(stock(now, use));
}

/**
 * @template {Kind} K @template {Take<K>} Back
 * @param {Pick<Rules<K>, 'spots'> & { takeBack(now: K['now'], spot: K['spot']): Back | Use<K> | null }} rules
 * @param {K['now']} now
 */
export const possibleTakes = ({ spots, takeBack }, now) =>
	spots(now).flatMap((spot) => {
		const back = takeBack(now, spot);
		return back && 'take' in back ? [back] : [];
	});

/** @param {object} move */
const impossible = (move) => Error(`impossible move: ${JSON.stringify(move)}`);

/**
 * @template {Kind} K @template {Take<K>} Back
 * @param {Pick<Rules<K>, 'spots' | 'stock'> & { takeBack(now: K['now'], spot: K['spot']): Back | Use<K> | null }} rules
 * @param {{ use(now: K['now'], move: Use<K>): Result<K>, take(now: K['now'], move: Back): Result<K> }} does
 * @returns {Rules<K>['act']}
 */
export const referee = (rules, does) => (now, move) => {
	if ('take' in move) {
		const back = possibleTakes(rules, now).find(({ take, from }) => take === move.take && from === move.from);
		if (!back) throw impossible(move);
		return does.take(now, back);
	}
	if (!possibleUse(rules, now)(move)) throw impossible(move);
	return does.use(now, move);
};

/** @template {Kind} K @param {string} tried @param {Outcome<K>} outcome @returns {Result<K>} */
export const tell = (tried, { effect, spent, ...caused }) => ({
	...caused,
	said: { tried, effect, spent: spent ?? null },
});

/** @param {string} item @param {string} place */
export const usedOn = (item, place) => `${item} on ${place}`;

/** @param {string | null} thing @param {string} place */
export const covered = (thing, place) => (thing ? `${thing}, on ${place}` : place);

/** @param {string} thing */
export const cleared = (thing) => `You clear ${thing} off first. `;

const ONE_LESS = /** @type {const} */ ({ 0: 0, 1: 0, 2: 1 });
/** @template {Left} N @param {N} supply @returns {(typeof ONE_LESS)[N]} */
export const oneLess = (supply) => ONE_LESS[supply];

/** @param {string} text */
export const capitalized = (text) => text[0].toUpperCase() + text.slice(1);
