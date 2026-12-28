// Helpers for playing the rules without a page. Situations are written the way a player would describe them.
import assert from 'node:assert/strict';
import { ROOTS, VEINS, act, count, itemsIn, newState, spots } from '../js/rules.js';
/** @import { CellState, ClotState, Item, Move, Result, Role, Spot, State, Vein } from '../js/types.ts' */

/** @param {number} seed */
export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** @type {Role[][]} */
const ROLES = [['supply', 'drain', 'flutter'], ['supply', 'flutter', 'drain'], ['drain', 'supply', 'flutter'], ['flutter', 'supply', 'drain'], ['drain', 'flutter', 'supply'], ['flutter', 'drain', 'supply']];

// Every layout the shuffle can deal: five in the cell, six in the clot.
/** @type {{ cell: CellState[], clot: ClotState[] }} */
export const layouts = {
  cell: ROOTS.map(root => ({ ...newState('cell', seeded(1)), root })),
  clot: ROLES.map(roles => ({ ...newState('clot', seeded(1)), role: /** @type {Record<Vein, Role>} */ (Object.fromEntries(VEINS.map((v, i) => [v, roles[i]]))) })),
};

/** @type {State[]} */
export const someLayouts = process.env.QUICK ? [layouts.cell[0], layouts.clot[0]] : [...layouts.cell, ...layouts.clot];

// HOLDING, OTHER, SUPPLY, DRAIN and FLUTTER stand for whichever spot has that job in this layout.
/** @param {State} state @param {string} name @returns {Spot} */
export function place(state, name) {
  const spot = state.ch === 'cell' ? name === 'HOLDING' ? state.root : name === 'OTHER' ? ROOTS.find(r => r !== state.root) : name
    : name === name.toUpperCase() ? VEINS.find(v => state.role[v] === name.toLowerCase()) : name;
  return /** @type {Spot} */ (spot); // play() checks that the player can point at it
}

// Plays "item>spot item>spot" and returns the last result. Fails if a player couldn't make one of the moves.
/** @template {State} S @param {S} state @param {string} moves @returns {Partial<Result<S>> & { state: S }} */
export function play(state, moves) {
  /** @type {Partial<Result<S>> & { state: S }} */ let result = { state };
  for (const move of moves.split(' ').filter(Boolean)) {
    const [item, name] = /** @type {[Item, string]} */ (move.split('>')), spot = place(state, name);
    assert(spots(result.state).includes(spot), `can't point at ${spot} for ${move}`);
    assert(count(result.state, item) > 0, `none left for ${move}`);
    result = act(result.state, item, spot);
  }
  return result;
}

// Every move a player can make in every real situation, found once per layout and shared by the tests.
// Test pieces are tried everywhere, but only one real situation explores all their combinations.
// The four roots that hold nothing behave alike, so mutation testing (QUICK) explores only one of them.
/** @param {State} state @returns {Spot[]} */
const idle = state => process.env.QUICK && state.ch === 'cell' ? ROOTS.filter(r => r !== state.root).slice(1) : [];
/** @type {Map<State, Move[]>} */
const found = new Map();
/** @template {State} S @param {S} start @returns {Move<S>[]} */
export function everyMove(start) {
  const known = /** @type {Move<S>[] | undefined} */ (found.get(start)); if (known) return known;
  const seen = new Set([JSON.stringify(start)]), queue = [start], /** @type {Move<S>[]} */ moves = [];
  for (const state of queue) for (const item of itemsIn(state.ch)) for (const spot of spots(state).filter(s => !idle(state).includes(s))) {
    if (!count(state, item)) continue;
    const result = act(state, item, spot), key = JSON.stringify(result.state), test = spot === 'chip' || spot === 'scrap';
    moves.push({ ...result, before: state, item, spot });
    if (result.state.done || seen.has(key) || test && JSON.stringify({ ...state, chip: '', scrap: '' }) !== JSON.stringify({ ...start, chip: '', scrap: '' })) continue;
    seen.add(key); queue.push(result.state);
  }
  found.set(start, moves);
  return moves;
}
/** @template {State} S @param {S} start */
export const everySituation = start => [...new Set(everyMove(start).map(m => m.before))];
