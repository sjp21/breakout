// Runs beside tools/compare.mjs: every move and every situation, in the rules of both versions.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { parentPort, workerData } from 'node:worker_threads';
import * as after from '../js/rules.js';
import { everyMove, everySituation, layouts } from '../test/play.mjs';

/** @param {[what: string, count: number, total: number]} line */
const report = (...line) => parentPort?.postMessage(line);
/** @type {typeof after} */
const before = await import(pathToFileURL(join(workerData, 'js/rules.js')).href);
let moves = 0, situations = 0, badMoves = 0, badSituations = 0;
for (const start of [...layouts.cell, ...layouts.clot]) {
  for (const m of everyMove(start)) { moves++; const { before: s, item, spot, ...now } = m; if (!isDeepStrictEqual(before.act(s, item, spot), now)) badMoves++; }
  for (const s of everySituation(start)) {
    situations++;
    /** @param {typeof after} r */
    const all = r => ({ spots: r.spots(s), hints: [0, 1, 2].map(i => r.hint(s, i)), count: after.itemsIn(s.ch).map(i => r.count(s, i)), each: r.spots(s).map(k => [r.look(s, k), r.takeBack(s, k), r.spotName(k)]) });
    if (!isDeepStrictEqual(all(before), all(after))) badSituations++;
  }
}
report('result and caption of every move in every situation', badMoves, moves);
report('hints, supplies, spots and descriptions in every situation', badSituations, situations);
report('files and item descriptions', +!isDeepStrictEqual([before.FILES, before.INFO, before.ITEMS], [after.FILES, after.INFO, after.ITEMS]), 1);
