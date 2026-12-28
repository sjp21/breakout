import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { act, count, hint, itemsIn, look, newState, spots } from '../js/rules.js';
import { layouts, place, play, seeded } from './play.mjs';
import { scenarios } from './scenarios.SPOILERS.mjs';
/** @import { Fields, RoomName } from '../js/types.ts' */

const ROOMS = /** @type {RoomName[]} */ (Object.keys(scenarios));

const SUPPLIES = ['paste', 'water', 'lump', 'clay', 'moss'];

for (const room of ROOMS) test(`${room}: every move does what it should, in every layout`, () => {
  for (const start of layouts[room]) scenarios[room].forEach(([moves, facts], row) => {
    /** @type {Fields} */ const state = play(start, moves).state;
    for (const [name, want] of Object.entries({ done: '', ...facts })) {
      const [field, spot] = name.split('.'), got = spot ? /** @type {Fields} */ (state[field])[place(start, spot)] : state[field];
      assert.equal(got, name === 'frozenVein' && want ? place(start, String(want)) : want, `${room} row ${row + 1}, ${field}`);
    }
  });
});

test('moves never change the situation they start from', () => {
  for (const start of [layouts.cell[0], layouts.clot[0]]) {
    /** @type {<T extends object>(o: T) => T} */
    const freeze = o => { Object.values(o).forEach(v => typeof v === 'object' && freeze(v)); return Object.freeze(o); };
    for (const [moves] of scenarios[start.ch]) play(freeze(structuredClone(start)), moves);
  }
});

test('supplies run out, tools do not', () => {
  for (const s of [layouts.cell[0], layouts.clot[0]]) for (const item of itemsIn(s.ch)) {
    if (SUPPLIES.includes(item)) {
      assert.equal(count({ ...s, [item]: 0 }, item), 0);
      const out = act({ ...s, [item]: 0 }, item, spots(s)[0]);
      assert.equal(out.fx, 'none'); assert.deepEqual(out.state, { ...s, [item]: 0 });
    } else assert.equal(count(s, item), ['torch', 'wrench'].includes(item) ? Infinity : 1);
  }
  assert.equal(count({ ...layouts.cell[0], sack: 'hung' }, 'sack'), 0);
});

test('the shuffle deals every layout, and always the same supplies', () => {
  const roots = new Set(), roles = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const cell = newState('cell', seeded(seed * 7919)), clot = newState('clot', seeded(seed * 7919));
    roots.add(cell.root); roles.add(JSON.stringify(clot.role));
    assert.deepEqual([cell.paste, cell.water, clot.lump, clot.clay, clot.moss], [2, 2, 2, 1, 1]);
  }
  assert.equal(roots.size, 5); assert.equal(roles.size, 6);
});

// Every word the player can read, written out for review. After changing words on purpose: npm run words
test('captions, looks and hints read as reviewed', () => {
  const file = new URL('./transcript.SPOILERS.txt', import.meta.url), /** @type {string[]} */ lines = [], start = { cell: layouts.cell[2], clot: layouts.clot[2] };
  for (const room of ROOMS) for (const [moves] of [/** @type {const} */ (['', {}]), ...scenarios[room]]) {
    const { state, tried, effect, spent } = play(start[room], moves);
    lines.push(`## ${room}: ${moves || 'start'}`);
    if (moves) lines.push(`${tried}. ${effect}${spent ? ` [${spent}]` : ''}`);
    for (const spot of spots(state)) { const words = look(state, spot); if (words !== look(start[room], spot)) lines.push(`  look ${spot}: ${words}`); }
    if (!state.done) for (const level of [0, 1, 2]) lines.push(`  hint ${level + 1}: ${hint(state, level)}`);
  }
  const now = lines.join('\n') + '\n';
  if (process.env.UPDATE_WORDS) writeFileSync(file, now);
  assert.equal(now, readFileSync(file, 'utf8'), 'the words changed');
});
