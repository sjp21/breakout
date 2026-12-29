// Reads the rules from before they were split into one file per room (js/rules.js), and says the same in today's shape.
// Only needed to compare with a version that still has that file.
import assert from 'node:assert/strict';
import { layouts, seeded } from '../test/play.mjs';
/** @import { Kind } from '../js/room.ts' */
/** @import { Cell, CellKind, Rig, Root, RootCondition } from '../js/rooms/cell/cell.ts' */
/** @import { Clot, ClotKind, Scrap, Vein } from '../js/rooms/clot/clot.ts' */

/** @typedef {0 | 1} Flag */
/**
 * @typedef {{ ch: 'cell', root: Root, ring: Flag, hook: Flag, cleat: Flag, sack: 'tray' | 'hung' | 'floor', wet: Flag,
 *   hot: Flag, paste: number, water: 0 | 1 | 2, sp: Partial<Record<Root, 'paste' | 'cut'>>, loose: Flag,
 *   chip: '' | 'paste' | 'thread' | 'pebble' | 'cutopen' | 'crushed', done: '' | 'plug' }} OldCell
 * @typedef {'supply' | 'drain' | 'flutter'} Role
 * @typedef {{ ch: 'clot', role: Record<Vein, Role>, lump: 0 | 1 | 2, clay: Flag, moss: Flag,
 *   on: Partial<Record<Vein | 'clot', 'lump' | 'clay' | 'moss'>>, starved: Flag, frozen: Flag, cracked: Flag,
 *   frozenVein?: Vein, scrap: '' | Exclude<Scrap, 'bare'>, done: '' | 'shrivel' | 'shatter' }} OldClot
 */
/** @template S @typedef {{ state: S, fx: string, tried: string, effect: string, spent: string }} OldResult */
/** @template {Kind} K, S @typedef {{ before: S, item: K['item'], spot: K['spot'], result: OldResult<S> }} OldMove */
/** @template {Kind} K, S @typedef {{ start: S, moves(): Generator<OldMove<K, S>, void> }} OldLayout */
/**
 * What js/rules.js could do with the situations of one room.
 * @template {Kind} K, S
 * @typedef {{
 *   spots(state: S): K['spot'][],
 *   count(state: S, item: K['item']): number,
 *   act(state: S, item: K['item'], spot: K['spot']): OldResult<S>,
 *   takeBack(state: S, spot: K['spot']): (OldResult<S> & { item: K['item'] }) | null,
 *   look(state: S, spot: K['spot']): string,
 *   hint(state: S, level: number): string,
 *   spotName(spot: K['spot']): string,
 * }} OldRoom
 */
/**
 * Everything js/rules.js exported.
 * @typedef {OldRoom<CellKind, OldCell> & OldRoom<ClotKind, OldClot> & {
 *   ITEMS: { cell: Record<CellKind['item'], string>, clot: Record<ClotKind['item'], string> },
 *   INFO: { cell: Record<CellKind['item'], string[]>, clot: Record<ClotKind['item'], string[]> },
 *   FILES: { cell: string[][], clot: string[][] },
 *   ROOTS: Root[],
 *   newState(room: 'cell', random: () => number): OldCell,
 *   newState(room: 'clot', random: () => number): OldClot,
 *   itemsIn(room: 'cell'): CellKind['item'][],
 *   itemsIn(room: 'clot'): ClotKind['item'][],
 * }} OldRules
 */

/** @param {OldCell | OldClot} state @returns {never} */
const noPlaceFor = (state) => {
	throw Error(`today's shape has no place for ${JSON.stringify(state)}`);
};

/** @param {OldCell} s @returns {Rig} */
function toRig(s) {
	const knots = { ring: !!s.ring, hook: !!s.hook, cleat: !!s.cleat };
	if (s.sack === 'hung') {
		if (!s.hook || s.cleat || (s.wet && !s.ring) || (s.hot && !s.wet)) return noPlaceFor(s);
		return s.wet ? { sack: 'hanging wet', hot: !!s.hot } : { sack: 'hanging dry', ring: knots.ring };
	}
	if (!!s.wet !== (s.sack === 'floor')) return noPlaceFor(s);
	if (!s.hot) return { sack: s.sack, ...knots, hot: false };
	return s.ring && s.cleat ? { sack: s.sack, ring: true, hook: knots.hook, cleat: true, hot: true } : noPlaceFor(s);
}

/** @param {OldCell} s @returns {Cell} */
function toCell(s) {
	/** @param {Root} root @returns {RootCondition} */
	const condition = (root) => (s.sp[root] === 'paste' ? 'coated' : (s.sp[root] ?? 'whole'));
	const [top, ur, lr, bot, left] = [
		condition('top'),
		condition('ur'),
		condition('lr'),
		condition('bot'),
		condition('left'),
	];
	const roots = { top, ur, lr, bot, left };
	if (!!s.loose !== (roots[s.root] === 'cut') || s.paste !== 2 - Object.keys(s.sp).length) return noPlaceFor(s);
	const piece = s.chip === 'cutopen' ? 'cut open' : s.chip || 'bare';
	return { holding: s.root, roots, rig: toRig(s), water: s.water, piece };
}

/** @param {OldClot} s @returns {Clot} */
function toClot(s) {
	const jobs = layouts.clot
		.map((layout) => layout.jobs)
		.find((j) => s.role[j.supply] === 'supply' && s.role[j.drain] === 'drain' && s.role[j.flutter] === 'flutter');
	if (!jobs) return noPlaceFor(s);

	/** @param {Vein | 'clot'} place */
	const on = (place) => {
		const thing = s.on[place] ?? 'nothing';
		return thing === 'moss' ? noPlaceFor(s) : thing;
	};
	/** @param {Vein | 'clot'} place */
	const onIce = (place) => {
		const thing = on(place);
		return thing === 'lump' ? noPlaceFor(s) : thing;
	};
	const mossy = /** @type {const} */ ({ is: 'full of moss' });
	/** @param {Vein} vein @returns {Clot['drain']} */
	const side = (vein) => (s.on[vein] === 'moss' ? mossy : { is: 'open', on: on(vein) });

	const iced = s.frozenVein === jobs.supply;
	const blocked = iced || s.on[jobs.supply] === 'moss';
	if ((s.frozenVein && !iced) || (iced && s.on[jobs.supply] === 'moss')) return noPlaceFor(s);
	if (!!s.starved !== blocked || (s.frozen && !blocked) || (s.cracked && !s.frozen)) return noPlaceFor(s);
	/** @type {Scrap} */
	const scrap = s.scrap || 'bare';
	const { lump, clay, moss } = s;
	const rest = { jobs, drain: side(jobs.drain), flutter: side(jobs.flutter), lump, clay, moss, scrap };
	if (!blocked) return { ...rest, supply: { is: 'open', on: on(jobs.supply) }, clot: { is: 'soft', on: on('clot') } };
	return {
		...rest,
		supply: iced ? { is: 'frozen', on: onIce(jobs.supply) } : mossy,
		clot: s.frozen ? { is: 'frozen', cracked: !!s.cracked, on: onIce('clot') } : { is: 'soft', on: on('clot') },
	};
}

/**
 * An old situation in today's shape. Throws when it wouldn't fit, and for a finished room, which has no situation now.
 * @overload @param {OldCell} old @returns {Cell}
 * @overload @param {OldClot} old @returns {Clot}
 * @overload @param {OldCell | OldClot} old @returns {Cell | Clot}
 * @param {OldCell | OldClot} old
 */
export function toNow(old) {
	if (old.done) return noPlaceFor(old);
	return old.ch === 'cell' ? toCell(old) : toClot(old);
}

/** @template Item, Spot @param {Item} item @param {Spot} spot */
export const toMove = (item, spot) => ({ use: item, on: spot });

/** What an old move led to, in today's shape. @param {OldResult<OldCell | OldClot>} old */
export function toResult({ state, fx, tried, effect, spent }) {
	const said = { tried, effect, spent: spent || null };
	if (state.done) {
		assert.equal(fx, state.done === 'plug' ? 'win' : state.done, 'the animation and the ending disagree');
		return { ending: state.done, said };
	}
	assert(!['win', 'shrivel', 'shatter', 'none'].includes(fx), `${fx} without an ending`);
	return { event: fx, now: toNow(state), said };
}

/**
 * @template {Kind} K
 * @template {OldCell | OldClot} S
 * @param {OldRoom<K, S>} old @param {K['item'][]} items @param {S} start @returns {Generator<OldMove<K, S>, void>}
 */
function* movesFrom(old, items, start) {
	/** @param {S} state */
	const real = (state) => JSON.stringify({ ...state, chip: '', scrap: '' });
	const seen = new Set([JSON.stringify(start)]);
	const queue = [start];
	for (const before of queue) {
		for (const item of items) {
			for (const spot of old.spots(before)) {
				if (!old.count(before, item)) continue;
				const result = old.act(before, item, spot);
				yield { before, item, spot, result };
				const key = JSON.stringify(result.state);
				const isTest = spot === 'chip' || spot === 'scrap';
				if (result.state.done || seen.has(key) || (isTest && real(before) !== real(start))) continue;
				seen.add(key);
				queue.push(result.state);
			}
		}
	}
}

/**
 * The old rules seen as one room at a time.
 * @param {OldRules} old @returns {{ cell: OldRoom<CellKind, OldCell>, clot: OldRoom<ClotKind, OldClot> }}
 */
export const oldRooms = (old) => ({ cell: old, clot: old });

/**
 * Every layout of both rooms in the old rules, in the order of `layouts` in test/play.mjs. `moves()` finds every move in
 * every situation of a layout, the way the tests did before the split.
 * @param {OldRules} old @returns {{ cell: OldLayout<CellKind, OldCell>[], clot: OldLayout<ClotKind, OldClot>[] }}
 */
export function oldMoves(old) {
	const rooms = oldRooms(old);
	return {
		cell: layouts.cell.map(({ holding }) => {
			const start = { ...old.newState('cell', seeded(1)), root: holding };
			return { start, moves: () => movesFrom(rooms.cell, old.itemsIn('cell'), start) };
		}),
		clot: layouts.clot.map(({ jobs }) => {
			/** @param {Vein} vein @returns {Role} */
			const role = (vein) => (vein === jobs.supply ? 'supply' : vein === jobs.drain ? 'drain' : 'flutter');
			const start = { ...old.newState('clot', seeded(1)), role: { vc: role('vc'), vl: role('vl'), vr: role('vr') } };
			return { start, moves: () => movesFrom(rooms.clot, old.itemsIn('clot'), start) };
		}),
	};
}
