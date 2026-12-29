// What every room does around a move: refuse it when it's impossible, and tell the player what came of it.
/** @import { Kind, Result, Rules, Stock, Take, Use } from './room.ts' */

/**
 * What a move causes, before it's put into words for the player. Leave out `spent` when nothing was used up.
 * @template {Kind} K
 * @typedef {{ event: K['event'], now: K['now'], effect: string, spent?: string }
 *   | { ending: K['ending'], effect: string, spent?: string }} Outcome
 */

/** @param {Stock} stock */
export const isAvailable = (stock) => stock !== 'in use' && stock !== 0;

/** @param {object} move */
const impossible = (move) => Error(`impossible move: ${JSON.stringify(move)}`);

/**
 * Lets only the moves through that the player could make: with a supply that is left, on a spot that is there, or taking
 * back what the room offers. `does` says what they lead to, so it never has to check.
 * @template {Kind} K @template {Take<K>} Back what this room lets the player take back
 * @param {Pick<Rules<K>, 'spots' | 'stock'> & { takeBack(now: K['now'], spot: K['spot']): Back | Use<K> | null }} rules
 * @param {{ use(now: K['now'], move: Use<K>): Result<K>, take(now: K['now'], move: Back): Result<K> }} does
 * @returns {Rules<K>['act']}
 */
export const referee = (rules, does) => (now, move) => {
	if ('take' in move) {
		const back = rules.takeBack(now, move.from);
		if (!back || !('take' in back) || back.take !== move.take) throw impossible(move);
		return does.take(now, back);
	}
	if (!rules.spots(now).includes(move.on) || !isAvailable(rules.stock(now, move.use))) throw impossible(move);
	return does.use(now, move);
};

/** @template {Kind} K @param {string} tried @param {Outcome<K>} outcome @returns {Result<K>} */
export const tell = (tried, { effect, spent, ...caused }) => ({
	...caused,
	said: { tried, effect, spent: spent ?? null },
});

/** What an item touches first. @param {string | null} thing @param {string} place */
export const covered = (thing, place) => (thing ? `${thing}, on ${place}` : place);

/** @param {string} thing */
export const cleared = (thing) => `You clear ${thing} off first. `;

/** @param {0 | 1 | 2} supply @returns {0 | 1} */
export const oneLess = (supply) => (supply === 2 ? 1 : 0);

/** @param {string} text */
export const capitalized = (text) => text[0].toUpperCase() + text.slice(1);
