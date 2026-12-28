import { ITEMS, SPIRALS, LOOK, FILES, newState, act, spots, spotName, count, hint, solve } from './rules.js';
import { Stage, markPath } from './stage.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id), KEY = 'breakout-game-1', el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
let g = null, sel = null, busy = false, stage, tab = 'files', mute = false;
const fresh = ch => ({ ch, s: newState(ch), log: [], hints: 0, level: -1, base: '', secs: 0 });
const NAME = { cell: 'The cell', clot: 'The clot' };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch {} };

try { stage = new Stage($('view')); } catch (e) { $('card').hidden = true; $('fail').hidden = false; throw e; }

const size = () => { const w = innerWidth, h = innerHeight; const hud = $('hud').offsetHeight; document.documentElement.style.setProperty('--hud', hud + 'px'); stage.resize(w, h, Math.min(h * .4, hud + 8)); };
addEventListener('resize', size);

function begin(ch, saved) { g = saved || fresh(ch); sel = null; busy = false; stage.reset(g.s); $('card').hidden = true; $('ui').hidden = false; $('title').textContent = NAME[g.ch]; say(g.log.at(-1) || { tried: g.ch === 'cell' ? 'Pick something, then click where to use it' : 'Something alive fills the tunnel', effect: g.ch === 'cell' ? 'The doorway has healed over. One root is holding the plug in place.' : 'It swells and sinks. Three veins run into it. Watch them for a moment.', spent: null }); draw(); size(); save(); $('dot').hidden = false; }

function say(r) { $('tried').textContent = r.tried; $('effect').textContent = r.effect; const p = $('spent'); p.hidden = r.spent === null || r.spent === undefined; p.textContent = r.spent ? 'Used up: ' + r.spent : 'Nothing used up'; p.className = r.spent ? 'lost' : ''; }

function draw() {
  const tray = $('tray'); tray.replaceChildren();
  for (const [k, name] of Object.entries(ITEMS[g.ch])) { const n = count(g.s, k), b = el('button', 'it'); b.id = 'it-' + k; b.disabled = !n; b.setAttribute('aria-pressed', sel === k); const i = el('img'); i.src = stage.thumbs[k]; i.alt = ''; b.append(i, el('span', 'nm', name), el('span', 'ct', n === Infinity || k === 'thread' ? 'Reusable' : k === 'sack' ? (n ? '1 sack' : 'In use') : n ? n + ' left' : 'None left')); b.onclick = () => { if (busy) return; sel = sel === k ? null : k; draw(); }; tray.append(b); }
  const box = $('spots'); box.replaceChildren(); box.classList.toggle('armed', !!sel);
  if (!busy) for (const k of spots(g.s)) { const b = el('button', 'sp' + (SPIRALS.includes(k) ? ' quiet' : '')); b.id = 'sp-' + k; b.dataset.k = k; const nm = spotName(k).replace(/^the /, ''); b.append(el('i'), el('span', '', nm[0].toUpperCase() + nm.slice(1))); b.setAttribute('aria-label', sel ? `Use ${ITEMS[g.ch][sel]} on ${spotName(k)}` : `Look at ${spotName(k)}`); b.onclick = () => sel ? move(sel, k) : say({ tried: `You look at ${spotName(k)}`, effect: LOOK[k], spent: null }); box.append(b); }
  panel();
}

async function move(it, k) {
  if (busy) return; busy = true; const r = act(g.s, it, k); $('card').hidden = true; say({ tried: r.tried, effect: '…', spent: null }); draw();
  const t0 = performance.now(); await stage.play(r.fx, it, k, r.state); g.secs += (performance.now() - t0) / 1000;
  g.s = r.state; g.log.push({ tried: r.tried, effect: r.effect, spent: r.spent }); stage.S && !g.s.done && stage.sync(g.s); say(r); busy = false; if (!count(g.s, it)) sel = null; const b = hint(g.s, 0); if (b !== g.base) { g.base = b; g.level = -1; } draw(); save();
  if (g.s.done) return finish();
  if (r.spent && !solve(g.s, true).wins.length) { say({ ...r, effect: r.effect + ' The ship’s computer can’t find a way out with what’s left.' }); $('again').classList.add('call'); }
}

function card(h, p, btns) { const c = $('card'); c.replaceChildren(el('h1', '', h)); for (const x of p) c.append(el('p', '', x)); const row = el('div', 'row'); btns.forEach(([t, f, q, id]) => { const b = el('button', q ? 'q' : 'go', t); b.id = id; b.onclick = f; row.append(b); }); c.append(row); c.hidden = false; $('ui').hidden = true; row.firstChild.focus({ preventScroll: true }); }
function finish() {
  const st = `${g.log.length} moves, ${g.hints} ${g.hints === 1 ? 'hint' : 'hints'}.`, was = g.ch; try { localStorage.removeItem(KEY); } catch {} 
  if (was === 'cell') card('You’re out of the cell', ['Behind you, pale stone is already closing the doorway. Ahead, the tunnel slopes down, and something in it is pulsing.', st], [['Go down the tunnel', () => begin('clot'), 0, 'go-clot'], ['Play the cell again', () => begin('cell'), 1, 'go-cell']]);
  else card('You’re through', ['Cold air pours past you from somewhere higher up. This is as far as the first version goes: the hangar isn’t built yet.', st], [['Play again from the cell', () => begin('cell'), 0, 'go-cell'], ['Play the clot again', () => begin('clot'), 1, 'go-clot']]);
}

function panel() {
  const p = $('body'); p.replaceChildren(); for (const t of ['files', 'log', 'hint']) $('tab-' + t).setAttribute('aria-pressed', tab === t);
  if (tab === 'files') for (const [h, x, mark] of FILES[g.ch]) { const d = el('article', 'file'); d.append(el('h3', '', h)); if (mark) { const m = g.s.marks[g.s.root], pts = markPath(m).map(q => q.map(v => v.toFixed(1)).join(' ')).join('L'); const w = el('div'); w.innerHTML = `<svg viewBox="-48 -48 96 96" role="img" aria-label="Survey drawing of a spiral"><g transform="rotate(${+g.s.turn})" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"><path d="M${pts}"/>${m.dot ? '<circle r="2.8" fill="currentColor"/>' : ''}${m.bar ? '<path d="M36 -13V13"/>' : ''}</g></svg>`; d.append(w); } d.append(el('p', '', x)); p.append(d); }
  if (tab === 'log') { if (!g.log.length) p.append(el('p', 'mut', 'Everything you try will be listed here.')); [...g.log].reverse().forEach(r => { const d = el('article', 'try'); d.append(el('h3', '', r.tried), el('p', '', r.effect)); if (r.spent) d.append(el('p', 'lost', 'Used up: ' + r.spent)); p.append(d); }); }
  if (tab === 'hint') { if (g.level < 0) p.append(el('p', 'mut', 'I can point you in the right direction. Each hint says a little more than the last.')); for (let i = 0; i <= g.level; i++) p.append(el('p', 'say', hint(g.s, i))); if (g.level < 2) { const b = el('button', 'go', g.level < 0 ? 'Give me a hint' : 'Tell me more'); b.id = 'hint-more'; b.onclick = () => { g.level++; g.hints++; g.base = hint(g.s, 0); panel(); save(); }; p.append(b); } }
}
const open = v => { $('ship').hidden = !v; $('open').setAttribute('aria-expanded', v); if (v) { $('dot').hidden = true; panel(); } };
$('open').onclick = () => open($('ship').hidden); $('close').onclick = () => { open(false); $('open').focus(); }; for (const t of ['files', 'log', 'hint']) $('tab-' + t).onclick = () => { tab = t; panel(); };
$('again').onclick = () => { if (!busy) { $('again').classList.remove('call'); begin(g.ch); } }; $('mute').onclick = () => { mute = !mute; audio(!mute); $('mute').textContent = mute ? 'Sound off' : 'Sound on'; };
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('ship').hidden) open(false); else if (sel && !busy) { sel = null; draw(); } } });
addEventListener('pointerdown', () => audio(!mute), { once: true });

let last = performance.now();
function loop(now) { const dt = (now - last) / 1000; last = now; stage.frame(dt); if (!$('ui').hidden) for (const b of $('spots').children) { const [x, y] = stage.screen(b.dataset.k); b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } requestAnimationFrame(loop); }

function boot(d) {
  let v = d?.s ? d : null; if (!v) try { v = JSON.parse(localStorage.getItem(KEY)); } catch {} if (!v?.s || v.s.done) v = null;
  stage.reset(newState(v?.ch || 'cell')); size(); 
  const btns = [['Start in the cell', () => begin('cell'), 0, 'go-cell'], ['Skip to the clot', () => begin('clot'), 1, 'go-clot']]; if (v?.log?.length) btns.unshift(['Continue', () => begin(v.ch, v), 0, 'go-on']);
  card('Break out of the healing prison', ['The people down here believe the universe is solid rock, and that empty space is a wound. You arrived talking about an endless sky, so they are kindly sealing you in.', 'Your ship’s computer has found some files. It was built to handle freight, so everything looks like cargo to it.'], btns); requestAnimationFrame(loop);
}
window.claude?.hot?.snapshot(() => g); const hot = window.claude?.hot; hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.game = { get g() { return g; }, get busy() { return busy; }, stage, move, begin };
