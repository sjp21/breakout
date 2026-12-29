/** @template {string} T @typedef {{ includes(name: string): name is T } & readonly T[]} AllNames */

/**
 * TypeScript reads any keys as plain strings, but here the record's type lists them all.
 * @template {string} T @param {{ readonly [K in T]: unknown }} record
 */
export const namesIn = (record) => /** @type {AllNames<T>} */ (/** @type {unknown} */ (Object.keys(record)));

/**
 * @template {string} T, V @param {readonly T[]} names @param {(name: T) => V} make
 * @returns {{ readonly [K in T]: V }}
 */
export const recordOf = (names, make) =>
	/** @type {{ [K in T]: V }} */ (Object.fromEntries(names.map((name) => [name, make(name)])));

/** @template T @param {readonly T[]} list @param {() => number} random */
export const pick = (list, random) => list[Math.floor(random() * list.length)];
