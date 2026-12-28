import { ITEMS, ROOTS, INFO, FILES, look, takeBack, newState, act, spots, spotName, count, hint, solve } from './rules.js';
import { Stage } from './stage.js';
import { audio } from './sound.js';
/** @import { Game, Item, RoomName, Said, Spot, TakenBack } from './types.ts' */

/** @param {string} id */
const $ = id => document.getElementById(id), KEY = 'breakout-game-2';
/** @template {keyof HTMLElementTagNameMap} T @param {T} t @param {string} [c] @param {string} [x] @returns {HTMLElementTagNameMap[T]} */
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
/** @type {Game} */ let g = null;
/** @type {Item} */ let sel = null;
/** @type {Stage} */ let stage;
let busy = false, tab = 'files', mute = false;
/** @param {RoomName} ch @returns {Game} */
const fresh = ch => ({ ch, s: newState(ch), past: [], log: [], hints: 0, level: -1, base: '', secs: 0 });
const NAME = { cell: 'The cell', clot: 'The clot' };
/** @param {Item} k */
const nameOf = k => /** @type {Partial<Record<Item, string>>} */ (ITEMS[g.ch])[k];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch {} };

try { stage = new Stage(/** @type {HTMLCanvasElement} */ ($('view'))); } catch (e) { $('card').hidden = true; $('fail').hidden = false; throw e; }

// The room gets everything the bars don't cover. A long caption may grow over the room for a moment, but never resizes it.
const size = () => { const cap = $('cap').getBoundingClientRect(), tray = $('tray').getBoundingClientRect(), stacked = cap.bottom <= tray.top; stage.resize(innerWidth, innerHeight, tray.height + 14 + (stacked ? 70 : 0), $('ui').hidden ? 0 : $('tools').offsetHeight * .8); };
addEventListener('resize', size);

/** @param {RoomName} ch @param {Parameters<typeof window.game.begin>[1]} [saved] */
function begin(ch, saved) { g = /** @type {Game} */ (saved) || fresh(ch); g.past ??= []; sel = null; info(null); busy = false; stage.reset(g.s); $('card').hidden = true; $('ui').hidden = false; $('title').textContent = NAME[g.ch]; say(g.log.at(-1) || { tried: g.ch === 'cell' ? 'Pick something, then click where to use it' : 'Something soft fills the tunnel', effect: g.ch === 'cell' ? 'A stone slab has grown over the doorway. Five roots grip it, but only one is really holding it.' : 'It swells and sinks. Three veins run into it. Watch them for a moment.', spent: null }); draw(); size(); save(); $('dot').hidden = false; }

/** @param {Said} r */
function say(r) { $('tried').textContent = r.tried; $('effect').textContent = r.effect; $('spent').hidden = !r.spent; $('spent').textContent = r.spent ? 'Used up: ' + r.spent : ''; }

function draw() {
  const tray = $('tray'); tray.replaceChildren();
  for (const [k, name] of /** @type {[Item, string][]} */ (Object.entries(ITEMS[g.ch]))) { const n = count(g.s, k), b = el('button', 'it'); b.id = 'it-' + k; b.disabled = !n; b.setAttribute('aria-pressed', String(sel === k)); const i = el('img'); i.src = stage.thumbs[k]; i.alt = ''; b.append(i, el('span', 'nm', name), el('span', 'ct', n === Infinity || k === 'thread' ? '' : k === 'sack' ? (n ? '' : 'In use') : n ? n + ' left' : 'None left')); b.onclick = () => { if (busy) return; sel = sel === k ? null : k; draw(); }; const q = el('button', 'inf', 'i'); q.id = 'inf-' + k; q.setAttribute('aria-label', `What ${name.toLowerCase()} does`); q.setAttribute('aria-expanded', String(shown === k)); q.onclick = () => info(shown === k ? null : k); const cell = el('div', 'slot'); cell.append(b, q); tray.append(cell); }
  /** @type {HTMLButtonElement} */ ($('undo')).disabled = busy || !g.past.length;
  const box = $('spots'); box.replaceChildren(); box.classList.toggle('armed', !!sel);
  if (!busy) for (const k of spots(g.s)) { const b = el('button', 'sp' + (ROOTS.includes(k) ? ' quiet' : '')); b.id = 'sp-' + k; b.dataset.k = k; const nm = spotName(k).replace(/^the /, ''); b.append(el('i'), el('span', '', nm[0].toUpperCase() + nm.slice(1))); const back = !sel && takeBack(g.s, k); if (back) { b.classList.add('back'); b.lastChild.textContent = 'Take back'; } b.setAttribute('aria-label', sel ? `Use ${nameOf(sel)} on ${spotName(k)}` : back ? `Take back what you put on ${spotName(k)}` : `Look at ${spotName(k)}`); b.onclick = () => sel ? move(sel, k) : back ? move(back.item, k, back) : say({ tried: `You look at ${spotName(k)}`, effect: look(g.s, k), spent: null }); box.append(b); }
  panel();
}

// The properties of one supply, opened from its info icon.
/** @type {Item} */
let shown = null;
/** @param {Item} k */
function info(k) {
  shown = k; const p = $('info'); p.hidden = !k; for (const b of document.querySelectorAll('.inf')) b.setAttribute('aria-expanded', String(b.id === 'inf-' + k)); if (!k) return;
  const i = el('img'), ul = el('ul'), x = el('button', 'q', 'Close'); i.src = stage.thumbs[k]; i.alt = ''; x.id = 'info-close'; x.onclick = () => { info(null); $('inf-' + k).focus(); }; for (const line of /** @type {Partial<Record<Item, string[]>>} */ (INFO[g.ch])[k]) ul.append(el('li', '', line));
  const d = el('div'); d.append(el('h3', '', nameOf(k)), ul); p.replaceChildren(i, d, x);
}

function undo() {
  if (busy || !g.past.length) return; const r = g.log.pop(); g.s = g.past.pop(); stage.sync(g.s, true); $('again').classList.remove('call'); g.base = ''; g.level = -1;
  say({ tried: 'Undone: ' + r.tried, effect: 'Everything is back to how it was before that move.', spent: null }); draw(); save();
}

/** @param {Item} it @param {Spot} k @param {TakenBack} [back] */
async function move(it, k, back) {
  if (busy) return; busy = true; info(null); const r = back || act(g.s, it, k); $('card').hidden = true; say({ tried: r.tried, effect: '…', spent: null }); draw();
  const t0 = performance.now(); await stage.play(r.fx, it, k, r.state); g.secs += (performance.now() - t0) / 1000;
  g.past.push(g.s); g.s = r.state; g.log.push({ tried: r.tried, effect: r.effect, spent: r.spent }); stage.S && !g.s.done && stage.sync(g.s); say(r); busy = false; if (back || !count(g.s, it)) sel = null; const b = hint(g.s, 0); if (b !== g.base) { g.base = b; g.level = -1; } draw(); save();
  if (g.s.done) return finish();
  if (r.spent && !solve(g.s, true).wins.length) { say({ ...r, effect: r.effect + ' The ship’s computer can’t find a way out with what’s left. Undo a move or two.' }); $('again').classList.add('call'); }
}

/** @param {string} h @param {string[]} p @param {[label: string, press: () => void, quiet: 0 | 1, id: string][]} btns */
function card(h, p, btns) { const c = $('card'); c.replaceChildren(el('h1', '', h)); for (const x of p) c.append(el('p', '', x)); const row = el('div', 'row'); btns.forEach(([t, f, q, id]) => { const b = el('button', q ? 'q' : 'go', t); b.id = id; b.onclick = f; row.append(b); }); c.append(row); c.hidden = false; $('ui').hidden = true; /** @type {HTMLElement} */ (row.firstChild).focus({ preventScroll: true }); }
function finish() {
  const st = `${g.log.length} moves, ${g.hints} ${g.hints === 1 ? 'hint' : 'hints'}.`, was = g.ch; try { localStorage.removeItem(KEY); } catch {} 
  if (was === 'cell') card('You’re out of the cell', ['Behind you, pale stone is already closing the doorway. Ahead, the tunnel slopes down, and something in it is pulsing.', st], [['Go down the tunnel', () => begin('clot'), 0, 'go-clot'], ['Play the cell again', () => begin('cell'), 1, 'go-cell']]);
  else card('You’re through', ['Cold air pours past you from somewhere higher up. This is as far as the first version goes: the hangar isn’t built yet.', st], [['Play again from the cell', () => begin('cell'), 0, 'go-cell'], ['Play the clot again', () => begin('clot'), 1, 'go-clot']]);
}

function panel() {
  const p = $('body'); p.replaceChildren(); for (const t of ['files', 'log', 'hint']) $('tab-' + t).setAttribute('aria-pressed', String(tab === t));
  if (tab === 'files') for (const [h, x] of FILES[g.ch]) { const d = el('article', 'file'); d.append(el('h3', '', h)); d.append(el('p', '', x)); p.append(d); }
  if (tab === 'files') for (const [k, lines] of /** @type {[Item, string[]][]} */ (Object.entries(INFO[g.ch]))) { const d = el('article', 'file'), ul = el('ul'); for (const x of lines) ul.append(el('li', '', x)); d.append(el('h3', '', nameOf(k)), ul); p.append(d); }
  if (tab === 'log') { if (!g.log.length) p.append(el('p', 'mut', 'Everything you try will be listed here.')); [...g.log].reverse().forEach(r => { const d = el('article', 'try'); d.append(el('h3', '', r.tried), el('p', '', r.effect)); if (r.spent) d.append(el('p', 'lost', 'Used up: ' + r.spent)); p.append(d); }); }
  if (tab === 'hint') { if (g.level < 0) p.append(el('p', 'mut', 'I can point you in the right direction. Each hint says a little more than the last.')); for (let i = 0; i <= g.level; i++) p.append(el('p', 'say', hint(g.s, i))); if (g.level < 2) { const b = el('button', 'go', g.level < 0 ? 'Give me a hint' : 'Tell me more'); b.id = 'hint-more'; b.onclick = () => { g.level++; g.hints++; g.base = hint(g.s, 0); panel(); save(); }; p.append(b); } }
}
/** @param {boolean} v */
const open = v => { $('ship').hidden = !v; $('open').setAttribute('aria-expanded', String(v)); if (v) { $('dot').hidden = true; panel(); } };
$('open').onclick = () => open(!!$('ship').hidden); $('close').onclick = () => { open(false); $('open').focus(); }; for (const t of ['files', 'log', 'hint']) $('tab-' + t).onclick = () => { tab = t; panel(); };
$('undo').onclick = undo; $('again').onclick = () => { if (!busy) { $('again').classList.remove('call'); begin(g.ch); } }; $('mute').onclick = () => { mute = !mute; audio(!mute); $('mute').textContent = mute ? 'Sound off' : 'Sound on'; };
addEventListener('keydown', e => { if (e.key === 'Escape') { if (shown) info(null); else if (!$('ship').hidden) open(false); else if (sel && !busy) { sel = null; draw(); } } });
addEventListener('pointerdown', () => audio(!mute), { once: true });

let last = performance.now();
/** @param {number} now */
function loop(now) { const dt = (now - last) / 1000; last = now; stage.frame(dt); if (!$('ui').hidden) for (const b of /** @type {Iterable<HTMLElement>} */ ($('spots').children)) { const [x, y] = stage.screen(/** @type {Spot} */ (b.dataset.k)); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } requestAnimationFrame(loop); }

/** @param {Game} [d] */
function boot(d) {
  let v = d?.s ? d : null; if (!v) try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} if (!v?.s || v.s.done) v = null;
  stage.reset(newState(v?.ch || 'cell')); size(); 
  /** @type {Parameters<typeof card>[2]} */
  const btns = [['Start in the cell', () => begin('cell'), 0, 'go-cell'], ['Skip to the clot', () => begin('clot'), 1, 'go-clot']]; if (v?.log?.length) btns.unshift(['Continue', () => begin(v.ch, v), 0, 'go-on']);
  card('Break out of the healing prison', ['The people down here believe the universe is solid rock, and that empty space is a wound. You arrived talking about an endless sky, so they are kindly sealing you in.', 'Your ship’s computer has worked out what it can about this place and your supplies. Open it whenever you’re stuck.'], btns); requestAnimationFrame(loop);
}
window.claude?.hot?.snapshot(() => g); const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.game = { get g() { return g; }, get busy() { return busy; }, stage, move, begin };
