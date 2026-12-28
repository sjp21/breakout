// Takes a picture of the game after some moves, without needing a server.
// usage: node tools/look.mjs <file.png> <width>x<height> <cell|clot> ["item>spot item>spot"] [seconds into the last move]
import { layouts, play } from '../test/play.mjs';
import { open } from '../test/page/page.mjs';
/** @import { Item, RoomName, Spot } from '../js/types.ts' */

const [file, size = '900x640', room = 'cell', moves = '', seconds] = process.argv.slice(2), [width, height] = size.split('x').map(Number);
if (!file) throw Error('usage: node tools/look.mjs <file.png> <width>x<height> <cell|clot> ["item>spot item>spot"] [seconds into the last move]');
const list = moves.split(' ').filter(Boolean), last = seconds ? list.pop() : undefined, { page, errors, close } = await open({ viewport: { width, height }, scale: 2 });
try {
  await page.evaluate(async ({ s, last, seconds }) => {
    game.begin(s.ch, { ch: s.ch, s, log: [], hints: 0, level: -1, base: '', secs: 0 }); await run(5, 50);
    if (last) { const [item, spot] = /** @type {[Item, Spot]} */ (last.split('>')); void game.move(item, spot); await run(seconds); }
    game.stage.skip = false; await still();
  }, { s: play(layouts[/** @type {RoomName} */ (room)][0], list.join(' ')).state, last, seconds: Number(seconds) });
  await page.screenshot({ path: file });
} finally { await close(); }
for (const e of errors) console.error(e);
if (errors.length) process.exitCode = 1;
