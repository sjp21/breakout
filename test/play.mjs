// Helpers for playing the rules without a page. Situations are written the way a player would describe them.
import assert from 'node:assert/strict';
import { ITEMS, ROOTS, VEINS, act, count, newState, spots } from '../js/rules.js';

export const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const ROLES = [['supply', 'drain', 'flutter'], ['supply', 'flutter', 'drain'], ['drain', 'supply', 'flutter'], ['flutter', 'supply', 'drain'], ['drain', 'flutter', 'supply'], ['flutter', 'drain', 'supply']];

// Every layout the shuffle can deal: five in the cell, six in the clot.
export const layouts = {
  cell: ROOTS.map(root => ({ ...newState('cell', seeded(1)), root })),
  clot: ROLES.map(roles => ({ ...newState('clot', seeded(1)), role: Object.fromEntries(VEINS.map((v, i) => [v, roles[i]])) })),
};

export const someLayouts = process.env.QUICK ? [layouts.cell[0], layouts.clot[0]] : [...layouts.cell, ...layouts.clot];

// HOLDING, OTHER, SUPPLY, DRAIN and FLUTTER stand for whichever spot has that job in this layout.
export function place(state, name) {
  if (name === 'HOLDING') return state.root;
  if (name === 'OTHER') return ROOTS.find(r => r !== state.root);
  const role = name.toLowerCase();
  return name === name.toUpperCase() ? VEINS.find(v => state.role[v] === role) : name;
}

// Plays "item>spot item>spot" and returns the last result. Fails if a player couldn't make one of the moves.
export function play(state, moves) {
  let result = { state };
  for (const move of moves.split(' ').filter(Boolean)) {
    const [item, name] = move.split('>'), spot = place(state, name);
    assert(spots(result.state).includes(spot), `can't point at ${spot} for ${move}`);
    assert(count(result.state, item) > 0, `none left for ${move}`);
    result = act(result.state, item, spot);
  }
  return result;
}

// Every move a player can make in every real situation, found once per layout and shared by the tests.
// Test pieces are tried everywhere, but only one real situation explores all their combinations.
// The four roots that hold nothing behave alike, so mutation testing (QUICK) explores only one of them.
const idle = state => process.env.QUICK && state.root ? ROOTS.filter(r => r !== state.root).slice(1) : [];
const found = new Map();
export function everyMove(start) {
  if (found.has(start)) return found.get(start);
  const seen = new Set([JSON.stringify(start)]), queue = [start], moves = [];
  for (const state of queue) for (const item of Object.keys(ITEMS[state.ch])) for (const spot of spots(state).filter(s => !idle(state).includes(s))) {
    if (!count(state, item)) continue;
    const result = act(state, item, spot), key = JSON.stringify(result.state), test = spot === 'chip' || spot === 'scrap';
    moves.push({ ...result, before: state, item, spot });
    if (result.state.done || seen.has(key) || test && JSON.stringify({ ...state, chip: '', scrap: '' }) !== JSON.stringify({ ...start, chip: '', scrap: '' })) continue;
    seen.add(key); queue.push(result.state);
  }
  found.set(start, moves);
  return moves;
}
export const everySituation = start => [...new Set(everyMove(start).map(m => m.before))];
