// Checks what the picture means: each fact in the rules has one look, whichever moves led to it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ROOTS, VEINS, taut } from '../../js/rules.js';
import { everySituation, layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { CellState, ClotState, State } from '../../js/types.ts' */

/** @type {Awaited<ReturnType<typeof open>>} */ let game;
before(async () => { game = await open(); });
after(() => game.close());

// One situation for each combination of the facts that matter here.
/** @template {State} S @param {S[]} all @param {(s: S) => unknown[]} facts */
const oneOfEach = (all, facts) => [...new Map(all.map(s => [JSON.stringify(facts(s)), s])).values()];

test('in the cell: a wet sack is dark, a fallen sack lies on the floor, thread joins what it is tied to, and only the pulled root is straight and hot', async () => {
  const cells = oneOfEach(/** @type {CellState[]} */ (everySituation(layouts.cell[0])), s => [s.ring, s.hook, s.cleat, s.sack, s.wet, s.hot, s.loose]);
  const cases = [...cells, ...layouts.cell.map(s => ({ ...s, ring: /** @type {const} */ (1), hot: /** @type {const} */ (1), cleat: /** @type {const} */ (1) }))].map(s => ({ s, held: taut(s) ? s.root : '' }));
  const wrong = await game.page.evaluate(async ({ cases, ROOTS }) => {
    const { bend, boxes, show } = await import('/test/page/picture.js'), { stage } = window.game, /** @type {string[]} */ wrong = [];
    for (const { s, held } of cases) {
      await show(s); const say = (/** @type {string} */ what) => wrong.push(`${what}: ${JSON.stringify(s)}`);
      if (s.sack !== 'tray') {
        const pebbles = stage.sack.userData.mat.color, light = (pebbles.r + pebbles.g + pebbles.b) / 3, bottom = Math.min(...boxes(stage.sack).map(b => b.min.y));
        if (s.wet ? light > .1 : light < .6) say('the sack looks ' + (s.wet ? 'dry' : 'wet'));
        if (s.sack === 'floor' ? Math.abs(bottom + 2.35) > .15 : bottom < -2.2) say(`the bottom of the sack is at ${bottom.toFixed(2)}`);
      }
      const lines = boxes(stage.thread), joined = (/** @type {'ring' | 'hook' | 'cleat' | 'sack'} */ a, /** @type {'ring' | 'hook' | 'cleat' | 'sack'} */ b) => lines.some(l => [a, b].every(k => l.distanceToPoint(k === 'sack' ? stage.sack.position : stage.at(k)) < .75));
      if (s.ring && s.hook && !joined('ring', 'hook')) say('no thread from the bar to the hook');
      if (s.ring && s.cleat && !s.hook && !joined('ring', 'cleat')) say('no thread from the bar to the cleat');
      if (s.hook && s.sack === 'hung' && !joined('hook', 'sack')) say('no thread from the hook to the sack');
      if (s.hook && s.cleat && s.sack !== 'hung' && !joined('hook', 'cleat')) say('no thread from the hook to the cleat');
      for (const k of ROOTS) {
        const root = stage.sp[k]; if (!root) throw Error('no root ' + k);
        const { m, halves } = root, hot = m.emissiveIntensity > .5, straight = bend(halves[0]) < .28;
        if (hot !== (k === held)) say(`${k} is ${hot ? '' : 'not '}glowing`);
        if (s.sp[k] !== 'cut' && straight !== (k === held)) say(`${k} is ${straight ? 'straight' : 'slack'}`);
      }
    }
    return wrong;
  }, { cases, ROOTS });
  assert(cases.length > 25); assert.deepEqual(wrong, []);
});

test('in the clot: it beats only while it is fed, and each vein keeps its own time', async () => {
  const all = layouts.clot.flatMap(start => oneOfEach(/** @type {ClotState[]} */ (everySituation(start)), s => [s.starved, s.frozen]));
  const wrong = await game.page.evaluate(async ({ all, starts, VEINS }) => {
    const { show } = await import('/test/page/picture.js'), { stage } = window.game, /** @type {string[]} */ wrong = [];
    for (const s of [...starts, ...all]) {
      await show(s); const /** @type {number[]} */ clot = [], /** @type {Record<string, number[]>} */ veins = { vc: [], vl: [], vr: [] };
      for (let i = 0; i < 80; i++) { await run(.05, 50); clot.push(stage.clot.scale.x); for (const v of VEINS) veins[v].push(stage.vein[v]?.m.userData.u.uSwell.value); }
      const away = (/** @type {number[]} */ a) => { const mean = a.reduce((x, y) => x + y, 0) / a.length; return a.map(x => x - mean); }, size = (/** @type {number[]} */ a) => Math.sqrt(away(a).reduce((x, y) => x + y * y, 0) / a.length);
      const together = (/** @type {number[]} */ a, /** @type {number[]} */ b) => away(a).reduce((x, y, i) => x + y * away(b)[i], 0) / a.length / (size(a) * size(b) || 1);
      const say = (/** @type {string} */ what) => wrong.push(`${what}: ${JSON.stringify(s)}`), beats = size(clot) > .02;
      if (beats !== !(s.starved || s.frozen)) say(beats ? 'it still beats' : 'it does not beat');
      if (starts.includes(s)) for (const v of VEINS) {
        const t = together(clot, veins[v]), looks = size(veins[v]) < .01 ? 'still' : t > .9 ? 'drain' : t < -.9 ? 'supply' : 'flutter';
        if (looks !== s.role[v]) say(`${v} moves like a ${looks}`);
      }
    }
    return wrong;
  }, { all, starts: /** @type {ClotState[]} */ (layouts.clot), VEINS });
  assert(new Set(all.map(s => `${s.starved}${s.frozen}`)).size >= 3); assert.deepEqual(wrong, []);
});

test('nothing went wrong in the console', () => assert.deepEqual(game.errors, []));
