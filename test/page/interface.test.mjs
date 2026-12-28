// Plays the real page the way a player does, through its buttons, and checks what the player sees.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { INFO, ITEMS, ROOTS, act, hint, solve, spotName } from '../../js/rules.js';
import { everyMove, layouts, play } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Game, Item, Particle, Root, Spot, State } from '../../js/types.ts' */

/** @type {Awaited<ReturnType<typeof open>>} */ let game;
/** @type {import('playwright').Page} */ let page;
before(async () => { game = await open(); page = game.page; });
after(() => game.close());

/** @param {string} id */
const text = id => page.locator('#' + id).innerText();
/** @param {string} id */
const press = id => page.evaluate(id => tap(id), id);
const situation = () => page.evaluate(() => window.game.g.s);
/** @param {State} s @param {Partial<Game>} more */
const begin = (s, more = {}) => page.evaluate(({ s, more }) => { /** @type {HTMLElement} */ (document.getElementById('ship')).hidden = true; window.game.begin(s.ch, { ch: s.ch, s, log: [], hints: 0, level: -1, base: '', secs: 0, ...more }); }, { s, more });
/** @returns {Promise<void>} */
const finish = () => page.evaluate(() => finish());
/** @param {Item} item @param {Spot} spot */
async function use(item, spot) {
  if (await page.locator('#it-' + item).getAttribute('aria-pressed') !== 'true') await press('it-' + item);
  await press('sp-' + spot); await finish();
}
const [cell] = layouts.cell, [clot] = layouts.clot;
/** @param {State} s */
const supplies = s => { const /** @type {Record<string, string[]>} */ info = INFO[s.ch]; return Object.entries(ITEMS[s.ch]).map(([item, name]) => ({ item, name, lines: info[item] })); };
// How light the picture is on average, from 0 to 255, without the buttons on top of it.
async function brightness() {
  await page.evaluate(async () => { await run(1); window.game.stage.skip = false; await still(); window.game.stage.skip = true; });
  const png = (await page.screenshot({ clip: { x: 200, y: 120, width: 500, height: 300 } })).toString('base64');
  return page.evaluate(async png => {
    const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), canvas = new OffscreenCanvas(image.width, image.height).getContext('2d'); if (!canvas) throw Error('no canvas');
    canvas.drawImage(image, 0, 0); const { data } = canvas.getImageData(0, 0, image.width, image.height);
    let sum = 0; for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3; return sum / (data.length / 4);
  }, png);
}
const counts = () => page.locator('.it').evaluateAll(all => Object.fromEntries(all.map(b => [b.id.slice(3), b.querySelector('.ct')?.textContent])));

describe('the page', () => {
  beforeEach(() => begin(cell));

  test('a move with the mouse shows its caption, uses up the supply and goes in the log', async () => {
    await page.click('#it-paste'); await page.click('#sp-chip'); await finish();
    const told = act(cell, 'paste', 'chip');
    assert.equal(await text('tried'), told.tried); assert.equal(await text('effect'), told.effect); assert.deepEqual(await situation(), told.state);
    await use('paste', cell.root);
    const next = act(told.state, 'paste', cell.root);
    assert.equal(await text('spent'), 'Used up: ' + next.spent); assert.equal((await counts()).paste, next.state.paste + ' left');
    await press('open'); await press('tab-log');
    const log = await page.locator('.try').allInnerTexts();
    assert.equal(log.length, 2); assert(log[0].includes(next.tried) && log[0].includes(next.effect) && log[0].includes(next.spent) && log[1].includes(told.effect));
    await press('undo'); assert.equal(await page.locator('.try').count(), 1, 'the undone move is still in the log'); assert.equal((await counts()).paste, cell.paste + ' left'); assert(await page.locator('#spent').isHidden());
  });

  test('a supply that has run out can no longer be picked', async () => {
    await begin({ ...cell, paste: 0 });
    assert.equal((await counts()).paste, 'None left'); assert(await page.locator('#it-paste').isDisabled()); assert(await page.locator('#it-torch').isEnabled());
  });

  test('clicks during a move are ignored', async () => {
    await press('it-paste');
    await page.evaluate(spot => { tap('sp-' + spot); window.game.move('torch', 'chip'); tap('undo'); tap('again'); }, cell.root);
    await finish(); assert.deepEqual(await situation(), act(cell, 'paste', cell.root).state);
  });

  test('looking at something with nothing in hand is free', async () => {
    await press('sp-ring'); assert.equal(await text('tried'), 'You look at ' + spotName('ring')); assert.deepEqual(await situation(), cell); assert(await page.locator('#undo').isDisabled());
  });

  test('there are three hints for each situation, each one counted', async () => {
    await press('open'); await press('tab-hint');
    for (let i = 0; i < 3; i++) await press('hint-more');
    assert.deepEqual(await page.locator('.say').allInnerTexts(), [0, 1, 2].map(i => hint(cell, i)));
    assert.equal(await page.locator('#hint-more').count(), 0); assert.equal(await page.evaluate(() => window.game.g.hints), 3);
    const moved = everyMove(cell).find(m => !m.state.done && hint(m.state, 0) !== hint(m.before, 0)); assert(moved);
    await begin(moved.before); await press('open'); await press('hint-more'); assert.equal(await page.locator('.say').count(), 1);
    await use(moved.item, moved.spot); assert.equal(await page.locator('.say').count(), 0, 'old hints stay after the situation changed');
  });

  test('the computer has a file on every supply', async () => {
    for (const s of [cell, clot]) {
      await begin(s); await press('open'); await press('tab-files'); const files = await page.locator('#body').textContent() ?? '';
      for (const { item, name, lines } of supplies(s)) assert(files.includes(name) && lines.every(line => files.includes(line)), 'no file on ' + item);
    }
  });

  test('every supply explains itself through its info icon', async () => {
    for (const s of [cell, clot]) {
      await begin(s);
      for (const { item, name, lines } of supplies(s)) { await page.click('#inf-' + item); assert.deepEqual(await page.locator('#info li').allInnerTexts(), lines); assert.equal(await page.locator('#info h3').innerText(), name); }
      await page.click('#info-close'); assert(await page.locator('#info').isHidden());
      const first = '#inf-' + supplies(s)[0].item; await page.click(first); assert(await page.locator('#info').isVisible()); await page.click(first); assert(await page.locator('#info').isHidden(), 'a second press leaves the info box open');
    }
  });

  test('Escape closes one thing at a time', async () => {
    await press('it-paste'); await press('open'); await press('inf-paste');
    for (const [id, what] of [['info', 'the info box'], ['ship', 'the computer']]) { await page.keyboard.press('Escape'); assert(await page.locator('#' + id).isHidden(), what + ' is still open'); }
    assert.equal(await page.locator('#it-paste').getAttribute('aria-pressed'), 'true'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#it-paste').getAttribute('aria-pressed'), 'false');
  });

  test('undo goes back one move at a time, all the way to the start', async () => {
    let s = cell; const steps = [s]; for (const [item, spot] of /** @type {[Item, Spot][]} */ ([['paste', 'chip'], ['torch', 'chip'], ['thread', 'ring'], ['water', 'cleat']])) { await use(item, spot); s = act(s, item, spot).state; steps.push(s); }
    for (const s of steps.reverse()) { assert.deepEqual(await situation(), s); await press('undo'); }
    assert(await page.locator('#undo').isDisabled());
  });

  test('something you placed comes back in one click', async () => {
    await begin(clot); await use('lump', 'vl'); await page.keyboard.press('Escape'); await press('sp-vl'); await finish(); assert.deepEqual(await situation(), clot);
  });

  test('restart gives everything back, in the same room', async () => {
    for (const s of /** @type {State[]} */ ([cell, clot])) {
      await begin(s); await use('torch', s.ch === 'cell' ? 'chip' : 'scrap'); await use(s.ch === 'cell' ? 'paste' : 'lump', s.ch === 'cell' ? 'top' : 'vl'); await press('again');
      const hidden = { root: '', role: '' }; assert.deepEqual({ ...await situation(), ...hidden }, { ...s, ...hidden }); assert.equal(await page.evaluate(() => window.game.g.log.length), 0); assert(await page.locator('#undo').isDisabled());
    }
  });

  test('the computer warns when there is no way out any more, and only then', async () => {
    const warned = async () => [/can’t find a way out/.test(await text('effect')), await page.locator('#again').evaluate(b => b.classList.contains('call'))];
    const spends = everyMove(clot).filter(m => m.spent && !m.state.done), lost = spends.find(m => solve(m.before, true).wins.length && !solve(m.state, true).wins.length), fine = spends.find(m => solve(m.state, true).wins.length); assert(lost && fine);
    await begin(fine.before); await use(fine.item, fine.spot); assert.deepEqual(await warned(), [false, false]);
    await begin(lost.before); await use(lost.item, lost.spot); assert.deepEqual(await warned(), [true, true]);
    await press('undo'); assert.deepEqual(await warned(), [false, false]);
  });

  test('both rooms can be played from the first screen to the last card', async () => {
    await page.reload(); await page.waitForFunction(() => window.game); await page.evaluate(() => { window.game.stage.skip = true; });
    for (const [room, start, next] of [['cell', 'go-cell', 'go-clot'], ['clot', 'go-clot', 'go-cell']]) {
      await page.click('#' + start); assert(await page.locator('#ui').isVisible()); assert.equal((await situation()).ch, room, `${start} opens the wrong room`); assert(await brightness() > 12, `the ${room} is dark`);
      const { best } = solve(await situation()); for (const m of best) await use(.../** @type {[Item, Spot]} */ (m.split('>')));
      assert(await page.locator('#card').isVisible(), 'no card at the end of the ' + room); assert.match(await text('card'), new RegExp(`${best.length} moves, 0 hints`)); assert(await page.locator('#' + next).isVisible());
      assert.equal(await page.evaluate(() => Object.keys(localStorage).length), 0, 'a finished game is still saved');
      const again = '#go-' + room; if (room === 'clot') { await page.click(again); assert.equal((await situation()).ch, room); }
    }
  });

  test('a saved game carries on where it stopped, with its log and undo', async () => {
    await use('paste', 'chip'); await use('thread', 'ring'); const was = await page.evaluate(() => window.game.g);
    await page.reload(); await page.waitForFunction(() => window.game); await page.evaluate(() => { window.game.stage.skip = true; });
    await page.click('#go-on'); assert.deepEqual(await page.evaluate(() => window.game.g), was);
    await press('undo'); assert.deepEqual(await situation(), act(cell, 'paste', 'chip').state);
  });
});

describe('while a move plays', () => {
  test('pulling the bar tightens the root that holds the door, and only that one', async () => {
    for (const [i, root] of ROOTS.entries()) {
      await begin(layouts.cell[i]);
      const tight = await page.evaluate(async ROOTS => { const peak = /** @type {Partial<Record<Root, number>>} */ ({}), { stage } = window.game, move = window.game.move('wrench', 'ring'); while (window.game.busy) { await run(.05); for (const r of ROOTS) peak[r] = Math.max(peak[r] ?? 0, stage.S['tight' + r].x); } await move; return ROOTS.filter(r => (peak[r] ?? 0) > .5); }, ROOTS);
      assert.deepEqual(tight, [root]); assert((await text('effect')).includes(spotName(root)));
    }
  });

  test('water falls right above the thing it is poured on', async () => {
    const hung = play(cell, 'thread>ring thread>hook sack>end').state;
    for (const [s, spot] of /** @type {[State, Spot][]} */ ([[cell, 'chip'], [cell, 'ring'], [hung, 'sack']])) {
      await begin(s);
      const off = await page.evaluate(async spot => { const { stage } = window.game, x = spot === 'sack' ? stage.sack.position.x : stage.at(spot).x, /** @type {number[]} */ drops = [], { emit } = stage.dust; stage.dust.emit = function (/** @type {Particle} */ o) { if (o.life === .26) drops.push(Math.abs(o.p[0] - x)); return emit.call(this, o); }; const move = window.game.move('water', spot); await finish(); await move; stage.dust.emit = emit; return drops.length ? Math.max(...drops) : Infinity; }, spot);
      assert(off < .15, `water on ${spot} lands ${off} away`);
    }
  });
});

describe('the look', () => {
  /** @param {string} css @param {string} property */
  const styles = (css, property) => page.locator(css).evaluateAll((all, p) => all.map(e => getComputedStyle(e).getPropertyValue(p)), property);
  test('the item in your hand stands out, and the spots then show their names', async () => {
    for (const s of [cell, clot]) {
      await begin(s); assert(new Set(await styles('.it', 'border-top-color')).size === 1);
      await press('it-torch'); const [held] = await styles('#it-torch', 'border-top-color'), others = await styles('.it:not(#it-torch)', 'border-top-color');
      assert(!others.includes(held), 'the picked item looks like the others');
      assert((await styles('.sp:not(.quiet) span', 'opacity')).every(o => o === '1'), 'spots without a name');
    }
  });
  test('on a phone, every supply can be reached by swiping the tray', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const s of [cell, clot]) {
      await begin(s); const tray = await page.locator('#tray').boundingBox(); assert(tray); await page.mouse.move(tray.x + 100, tray.y + 40); await page.mouse.wheel(1000, 0);
      const last = page.locator('.slot').last(); await page.waitForFunction(() => { const all = document.querySelectorAll('.slot'); return all[all.length - 1].getBoundingClientRect().right <= innerWidth; }, null, { timeout: 3000, polling: 50 }).catch(() => assert.fail('the last supply stays out of view'));
      assert(await last.isVisible());
    }
    await page.setViewportSize({ width: 900, height: 640 });
  });
});

describe('the layout', () => {
  for (const [width, height] of [[937, 734], [1440, 900], [390, 844]]) test(`the room and every spot stay in view at ${width}x${height}`, async () => {
    await page.setViewportSize({ width, height });
    for (const s of [cell, clot]) {
      await begin(s); await page.evaluate(() => run(1));
      const seen = await page.evaluate(() => {
        const box = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id)).getBoundingClientRect(), top = box('tools').bottom, low = Math.min(box('cap').top, box('tray').top);
        const covered = [.../** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.sp'))].filter(b => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.sp') !== b; }).map(b => b.dataset.k);
        return { free: (low - top) / innerHeight, covered, sideways: document.documentElement.scrollWidth > innerWidth };
      });
      assert(seen.free > .7, `only ${Math.round(seen.free * 100)}% of the height is free`); assert.deepEqual(seen.covered, []); assert(!seen.sideways, 'the page scrolls sideways');
    }
  });
});

test('nothing went wrong in the console', () => assert.deepEqual(game.errors, []));
