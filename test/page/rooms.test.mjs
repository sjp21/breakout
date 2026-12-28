// Checks that the room on screen always shows the situation in the rules, for every kind of move.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { everyMove, layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { State } from '../../js/types.ts' */

// One early and one late example of each result, item and spot.
/** @param {State} start */
function examples(start) {
  const first = new Map(), last = new Map();
  for (const m of everyMove(start)) { const kind = `${m.fx}, ${m.item} on ${m.spot}`; if (!first.has(kind)) first.set(kind, m); last.set(kind, m); }
  return [...first, ...last].map(([kind, { before, item, spot }]) => ({ kind, before, item, spot }));
}

// What the player can't see until they try something, and what the tray shows instead of the room.
const UNSEEN = ['root', 'role', 'paste', 'water', 'lump', 'clay', 'moss'];

describe('the room shows the situation', { concurrency: true }, () => {
  for (const room of /** @type {const} */ (['cell', 'clot'])) test(room, async () => {
    const { page, errors, close } = await open();
    try {
      const wrong = await page.evaluate(async ({ cases, UNSEEN }) => {
        const { picture, differences, same, describe, settle } = await import('/test/page/picture.js'), { stage } = game, wrong = [], seen = new Map(), loaded = new Map();
        /** @param {State} s */
        const show = async s => { game.begin(s.ch, { ch: s.ch, s: structuredClone(s), log: [], hints: 0, level: -1, base: '', secs: 0 }); await settle(); return picture(stage); };
        /** @param {State | State & { hot: number }} s */
        const visible = s => JSON.stringify(Object.entries(s).filter(([k]) => !UNSEEN.includes(k)).sort());
        for (const { kind, before, item, spot } of cases) {
          /** @param {string} why @param {Parameters<typeof describe>[0]} things */
          const fail = (why, things) => wrong.push(`${kind}: ${why}: ${describe(things).slice(0, 4).join('; ')}`);
          const start = await show(before), at = stage.at(spot), move = game.move(item, spot);
          seen.set(visible(before), { s: before, pic: start });
          await finish(); await move;
          if (game.g.s.done) continue;
          await settle();
          const after = structuredClone(game.g.s), played = await picture(stage), changed = differences(start, played);
          if (visible({ ...before, hot: 0 }) !== visible({ ...after, hot: 0 }) && !changed.some(t => t.box && t.box.distanceToPoint(at) < .7)) fail('nothing changed where the player pointed', changed);
          tap('undo'); await settle();
          const undone = differences(start, await picture(stage)); if (undone.length) fail('undo leaves something behind', undone);
          const key = JSON.stringify(after), fresh = loaded.get(key) ?? await show(after), extra = differences(played, fresh); if (extra.length) fail('playing the move and loading a saved game look different', extra);
          loaded.set(key, fresh); seen.set(visible(after), { s: after, pic: fresh });
        }
        const all = [...seen]; // situations a player should be able to tell apart by looking
        for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) if (same(all[i][1].pic, all[j][1].pic)) wrong.push(`these look the same: ${all[i][0]} and ${all[j][0]}`);
        return wrong;
      }, { cases: examples(layouts[room][0]), UNSEEN });
      assert.deepEqual(wrong, []); assert.deepEqual(errors, []);
    } finally { await close(); }
  });
});
