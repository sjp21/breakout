import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import test from 'node:test';
import { ROOTS, VEINS, pulling, spots, takeBack, taut } from '../js/rules.js';
import { everyMove, everySituation, layouts, place, play } from './play.mjs';
/** @import { Fields, Fx, Item, Spot, State, Supply } from '../js/types.ts' */

/** @type {Supply[]} */
const SUPPLIES = ['paste', 'water', 'lump', 'clay', 'moss'];
/** @type {Fx[]} */
const WINS = ['win', 'shrivel', 'shatter'];
/** @type {Fx[]} */
const CHANGES_NOTHING = ['touch', 'hit', 'scrape', 'strain', 'tug', 'thud', 'scorch', 'scorchClot', 'shrinkFree', 'cutTwitch', 'cutHeal'];
/** @param {Fields} a @param {Fields} b @param {string[]} but @param {string} message */
const same = (a, b, but, message) => { const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => !but.includes(k) && a[k] !== b[k] && !isDeepStrictEqual(a[k], b[k])); if (changed.length) assert.fail(`${message}: ${changed}`); };

test('every move in every situation keeps the promises made to the player', () => {
  for (const { before, item, spot, state, fx, tried, effect, spent } of [...everyMove(layouts.cell[0]), ...everyMove(layouts.clot[0])]) {
    const at = `${item} on ${spot}`, /** @type {Fields} */ was = before, /** @type {Fields} */ now = state, isTest = spot === 'chip' || spot === 'scrap';
    assert(fx && tried && effect, `${at} says nothing`);
    if (isTest) same(state, before, [spot, 'hot'], `${at}: a test changed the real thing`);
    if (CHANGES_NOTHING.includes(fx)) same(state, before, ['hot'], `${at}: ${fx} changed something`);
    const used = SUPPLIES.filter(s => s in now && now[s] !== was[s]);
    assert(used.every(s => s === item), `${at}: wrong supply used`);
    if (used.length) { assert.equal(Number(was[item]) - Number(now[item]), 1, `${at}: used more than one`); assert(spent, `${at}: supply lost without telling the player`); }
    assert.equal(!!state.done, WINS.includes(fx), `${at}: won and ${fx} disagree`);
  }
});

test('you can point at exactly the things that are there', () => {
  for (const s of everySituation(layouts.cell[0])) {
    const here = spots(s);
    assert.equal(here.includes('sack'), s.sack !== 'tray');
    assert.equal(here.includes('end'), !!(s.sack === 'tray' && s.hook && !s.cleat));
    assert.equal(here.includes('thread'), !!(s.ring && (s.hook || s.cleat)));
    for (const k of /** @type {Spot[]} */ (['ring', 'hook', 'cleat', 'chip', ...ROOTS])) assert(here.includes(k));
  }
  assert.deepEqual(spots(layouts.clot[0]).sort(), ['clot', 'scrap', ...VEINS].sort());
  assert.deepEqual(spots({ ...layouts.clot[0], done: 'shatter' }), []);
});

test('the door is pulled, and its root goes tight, exactly when a weight or a shrunk thread pulls on it', () => {
  for (const s of everySituation(layouts.cell[0])) {
    const weight = !!(s.ring && s.hook && s.sack === 'hung' && s.wet);
    assert.equal(pulling(s), weight); assert.equal(taut(s), !s.loose && (weight || !!s.hot));
  }
});

test('anything placed can be taken back, and nothing else can', () => {
  for (const { before, item, spot, state, fx } of [...everyMove(layouts.cell[0]), ...everyMove(layouts.clot[0])]) {
    const placed = fx === 'put' || fx === 'hang' || fx === 'tie' && /** @type {Fields} */ (state)[spot];
    if (!placed) continue;
    const back = takeBack(state, item === 'sack' ? 'sack' : spot);
    assert.equal(back?.item, item, `can't take back ${item} from ${spot}`); assert(back.tried && back.effect);
    if (!(before.ch === 'cell' && item === 'thread' && before.sack === 'hung')) same(back.state, before, ['hot'], `taking back ${item} left a trace`);
  }
  /** @param {State} start @param {string} moves @param {string} spot */
  const nothing = (start, moves, spot) => assert.equal(takeBack(play(start, moves).state, place(start, spot)), null, `took back ${spot} after ${moves}`);
  const [cell] = layouts.cell, [clot] = layouts.clot;
  for (const k of ['ring', 'hook', 'cleat', 'sack', 'chip', 'HOLDING']) nothing(cell, '', k);
  nothing(cell, 'paste>HOLDING', 'HOLDING'); nothing(cell, 'thread>ring thread>hook sack>end water>sack', 'sack');
  for (const k of ['clot', 'scrap', ...VEINS]) nothing(clot, '', k);
  nothing(clot, 'moss>DRAIN', 'DRAIN'); nothing(clot, 'lump>scrap', 'scrap');
});
