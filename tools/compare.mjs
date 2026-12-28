// Plays two versions of the game side by side and reports every difference: rules and words, picture, and speed.
// usage: node tools/compare.mjs <git commit or branch>   (compares it with the files as they are now; output contains no solutions)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { describe, differences } from '../test/page/picture.js';
import { here, open } from '../test/page/page.mjs';
import { everyMove, layouts, play } from '../test/play.mjs';
/** @import { Page } from 'playwright' */
/** @import { Move, RoomName, State } from '../js/types.ts' */
/** @typedef {ReturnType<typeof import('../test/page/picture.js').things>} Things */

const ref = process.argv[2]; if (!ref) throw Error('which commit or branch should I compare with?');
const old = mkdtempSync(join(tmpdir(), 'compare-')), out = join(here, 'reports/compare');
execFileSync('tar', ['-x', '-C', old], { input: execFileSync('git', ['archive', ref], { cwd: here, maxBuffer: 1e9 }) });
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
let different = 0;
/** @param {string} what @param {number} count @param {number} total */
const report = (what, count, total) => { console.log(`${count ? 'DIFFERENT' : 'same     '} ${what}: ${count ? `${count} of ` : ''}${total}`); if (count) different++; };

// One example of each kind of move, watched from start to end four times a second.
/** @param {string} root */
async function watch(root) {
  const game = await open({ root });
  try {
    const moves = /** @type {RoomName[]} */ (['cell', 'clot']).flatMap(ch => [...new Map(everyMove(layouts[ch][0]).map(m => [`${m.fx} ${m.item} ${m.spot}`, m])).values()].map(({ before, item, spot }) => ({ before, item, spot })));
    const frames = await game.page.evaluate(async moves => {
      evenDice(); // three.js throws the same dice for every object it makes, so a different number of objects would change every later throw
      const { things, rest } = await import('/test/page/picture.js'), { stage } = window.game, frames = [], loose = [stage.fire.obj, stage.dust.obj];
      for (const { before, item, spot } of moves) {
        window.game.begin(before.ch, { ch: before.ch, s: structuredClone(before), log: [], hints: 0, level: -1, base: '', secs: 0 }); stage.time = 0; await run(3, 50);
        const film = [], move = window.game.move(item, spot);
        for (let i = 0; window.game.busy && i < 60; i++) { film.push(things(stage, loose)); await run(.25); }
        await move; if (!window.game.g.s.done) { await run(9, 50); await rest(stage); film.push(things(stage, loose)); }
        frames.push(JSON.stringify(film));
      }
      return frames;
    }, moves);
    return { ...game, moves, frames: frames.map(f => /** @type {Things[]} */ (JSON.parse(f))) };
  } catch (e) { await game.close(); throw e; }
}

/** @type {[RoomName, string[]][]} */
const PHOTOS = [['cell', []], ['cell', ['paste>chip', 'thread>ring']], ['cell', ['thread>ring', 'thread>hook', 'sack>end', 'paste>OTHER']], ['clot', []], ['clot', ['clay>scrap', 'lump>FLUTTER']], ['clot', ['moss>DRAIN']]];
/** @param {{ page: Page }} side of the comparison @param {string} side */
async function photos({ page }, side) {
  const shots = [];
  for (const [i, [ch, moves]] of PHOTOS.entries()) {
    await page.evaluate(async s => {
      const { rest } = await import('/test/page/picture.js'), { stage } = window.game;
      window.game.begin(s.ch, { ch: s.ch, s, log: [], hints: 0, level: -1, base: '', secs: 0 }); stage.time = 0; await run(9, 50); await rest(stage); stage.skip = false; await still(); stage.skip = true;
    }, play(layouts[ch][0], moves.join(' ')).state);
    const png = await page.screenshot(); writeFileSync(join(out, `${i + 1}-${ch}-${side}.png`), png); shots.push(png);
  }
  return shots;
}
/** @param {Page} page @param {Buffer} a @param {Buffer} b */
const changedPixels = (page, a, b) => page.evaluate(async shots => {
  const [x, y] = await Promise.all(shots.map(async s => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = /** @type {OffscreenCanvasRenderingContext2D} */ (new OffscreenCanvas(i.width, i.height).getContext('2d')); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }));
  let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2])) > 8) n++;
  return n;
}, [a, b].map(s => s.toString('base64')));
/** @param {{ page: Page, sent: Map<string, number> }} game @returns {Promise<Record<string, number>>} */
const speed = async ({ page, sent }) => ({ kilobytes: [...sent].filter(([p]) => !p.startsWith('/test/')).reduce((a, [, n]) => a + n, 0) / 1000, ...await page.evaluate(async rooms => {
  const { cost, work } = await import('/test/page/cost.js'), r = /** @type {Record<string, number>} */ ({});
  for (const s of rooms) { window.game.begin(s.ch, { ch: s.ch, s, log: [], hints: 0, level: -1, base: '', secs: 0 }); await run(3); const c = await cost(window.game.stage); Object.assign(r, { [`draw calls, ${s.ch}`]: c.calls, [`triangles, ${s.ch}`]: c.triangles, [`ms of work per frame, ${s.ch}`]: work(window.game.stage) }); }
  return r;
}, [layouts.cell[0], layouts.clot[0]]) });

try {
  const rules = new Promise((done, fail) => new Worker(new URL('./compare-rules.mjs', import.meta.url), { workerData: old }).on('message', (/** @type {Parameters<typeof report>} */ line) => report(...line)).on('error', fail).on('exit', done));
  const [, ...sides] = await Promise.all([rules, watch(old), watch(here)]);
  try {
    const [a, b] = sides, bad = a.frames.filter((film, i) => film.length !== b.frames[i].length || film.some((f, k) => differences(f, b.frames[i][k], .02).length));
    report(`every kind of move, watched to the end (${a.frames.flat().length} moments)`, bad.length, a.frames.length);
    writeFileSync(join(out, 'moves.SPOILERS.txt'), a.frames.flatMap((film, i) => bad.includes(film) ? `${JSON.stringify(a.moves[i])}: ${film.length} and ${b.frames[i].length} moments; ${film.map((f, k) => describe(differences(f, b.frames[i][k] ?? [], .02))[0] ?? '-').join(' | ')}` : []).join('\n'));
    const shots = [await photos(a, 'before'), await photos(b, 'after')], pixels = await Promise.all(shots[0].map((s, i) => changedPixels(a.page, s, shots[1][i])));
    report(`photos with more than 50 changed pixels (${pixels.join(', ')}), saved in reports/compare`, pixels.filter(n => n > 50).length, pixels.length);
    const [was, is] = [await speed(a), await speed(b)];
    for (const k of Object.keys(was)) console.log(`          ${k}: ${+was[k].toFixed(3)} before, ${+is[k].toFixed(3)} after`);
    const errors = sides.flatMap(s => s.errors); report('errors in the console', errors.length, errors.length);
  } finally { await Promise.all(sides.map(s => s.close())); }
} finally { rmSync(old, { recursive: true, force: true }); }
if (different) process.exitCode = 1;
