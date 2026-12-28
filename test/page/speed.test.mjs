// Keeps the game light. These numbers don't depend on the machine; tools/compare.mjs measures time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Item, Spot } from '../../js/types.ts' */

// About a tenth above what the rooms cost on 2026-12-28. Raising a limit is a decision, not a fix.
const LIMITS = { calls: 200, triangles: 280_000, programs: 38, kilobytes: 930 };

test('drawing and loading stay within the limits, and playing on never piles up memory', async () => {
  const { page, sent, errors, close } = await open({ viewport: { width: 450, height: 320 } });
  try {
    const kilobytes = [...sent.values()].reduce((a, b) => a + b, 0) / 1000;
    assert(kilobytes < LIMITS.kilobytes, `the game loads ${Math.round(kilobytes)} kB`);
    const rounds = await page.evaluate(async rooms => {
      const { cost } = await import('/test/page/cost.js'), rounds = [];
      /** @param {Item} item @param {Spot} spot */
      const play = async (item, spot) => { const move = game.move(item, spot); await run(.6); await cost(game.stage); await finish(); await move; await cost(game.stage); };
      for (let i = 0; i < 3; i++) for (const s of rooms) {
        game.begin(s.ch, { ch: s.ch, s: structuredClone(s), log: [], hints: 0, level: -1, base: '', secs: 0 });
        for (const [item, spot] of /** @type {[Item, Spot][]} */ (s.ch === 'cell' ? [['thread', 'ring'], ['paste', 'chip'], ['wrench', 'ring'], ['torch', 'chip']] : [['clay', 'scrap'], ['wrench', 'scrap'], ['lump', 'scrap'], ['torch', 'scrap']])) await play(item, spot);
        await run(8); rounds.push({ room: s.ch, ...await cost(game.stage) });
      }
      return rounds;
    }, [layouts.cell[0], layouts.clot[0]]);
    for (const r of rounds) for (const what of /** @type {const} */ (['calls', 'triangles', 'programs'])) assert(r[what] <= LIMITS[what], `the ${r.room} needs ${r[what]} ${what}, the limit is ${LIMITS[what]}`);
    const [, , cell, clot, laterCell, laterClot] = rounds;
    for (const what of /** @type {const} */ (['geometries', 'textures'])) assert.deepEqual([laterCell[what], laterClot[what]], [cell[what], clot[what]], `${what} pile up when the game is played again`);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
