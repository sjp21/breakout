import assert from 'node:assert/strict';
import test from 'node:test';
import { solve } from '../js/rules.js';
import { everyMove, everySituation, layouts, play, someLayouts } from './play.mjs';
/** @import { Fields, State } from '../js/types.ts' */

/** @param {Fields} state @param {string[]} fields */
const without = (state, ...fields) => Object.fromEntries(Object.entries(state).filter(([k]) => !fields.includes(k)));

test('every layout can be won, in more than one way, and the solver sees when it cannot', () => {
  for (const start of someLayouts) {
    const { wins, best } = solve(start), kits = new Set(wins.map(w => [...new Set(w.map(m => m.split('>')[0]))].sort().join()));
    assert(best.length >= 3, 'too short to be a puzzle'); assert(kits.size > 1, 'only one way to win');
    for (const win of wins.slice(0, 20)) assert(play(start, win.join(' ')).state.done);
    assert.equal(solve(start, true).wins.length, 1);
  }
  assert.equal(solve({ ...layouts.clot[0], lump: 0, moss: 0 }).wins.length, 0);
});

if (!process.env.QUICK) test('the solver tells apart any two situations that differ in more than a test piece', () => {
  const onlyForShow = ['chip', 'scrap', 'cracked'];
  for (const start of [layouts.cell[0], layouts.clot[0]]) {
    /** @param {Fields[string]} v */
    const sorted = v => typeof v === 'object' ? Object.entries(v).sort() : v, real = new Set();
    for (const state of [...everySituation(start), ...everyMove(start).map(m => m.state).filter(s => s.done)]) real.add(JSON.stringify(Object.entries(without(state, ...onlyForShow)).map(([k, v]) => [k, sorted(v)]).sort()));
    assert.equal(solve(start).states, real.size, 'the solver merges situations that are different, or splits ones that are the same');
  }
});
