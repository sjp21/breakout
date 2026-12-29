// Lists that know what is in them.
/** @import { Names } from './room.ts' */

/**
 * The names in a record, in order. TypeScript reads any keys as plain strings, but here the record's type lists them all.
 * @template {string} T @param {{ readonly [K in T]: unknown }} record
 */
export const namesIn = (record) => /** @type {Names<T>} */ (/** @type {unknown} */ (Object.keys(record)));

/**
 * One thing for each name.
 * @template {string} T, V @param {readonly T[]} names @param {(name: T) => V} make @returns {{ readonly [K in T]: V }}
 */
export const recordOf = (names, make) =>
	/** @type {{ [K in T]: V }} */ (Object.fromEntries(names.map((name) => [name, make(name)])));

/** @template T @param {readonly T[]} list @param {() => number} random */
export const pick = (list, random) => list[Math.floor(random() * list.length)];
