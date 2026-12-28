// The whole game as pure logic: no graphics, no clock, no randomness except newState(rand).
// act(state, item, spot) never changes its input; it returns {state, fx, tried, effect, spent}.
/** @import { CellFx, CellItem, CellSpot, CellState, ClotFx, ClotItem, ClotPlace, ClotSpot, ClotState, Fields, Fx, Item, Names, Out, Result, Role, RoomName, Root, Spot, State, Supply, TakenBack, Vein } from './types.ts' */

/** @type {{ cell: Record<CellItem, string>, clot: Record<ClotItem, string> }} */
export const ITEMS = {
  cell: { thread:'Pale thread', sack:'Chalky pebbles', paste:'Grey paste', water:'Water', torch:'Blowtorch', wrench:'Wrench' },
  clot: { lump:'Black lumps', clay:'Red clay', moss:'Dry moss', torch:'Blowtorch', wrench:'Wrench' },
};
export const ROOTS = /** @type {Names<Root>} */ (['top','ur','lr','bot','left']);
export const VEINS = /** @type {Names<Vein>} */ (['vc','vl','vr']);
const PLACES = /** @type {Names<ClotPlace>} */ (['clot', ...VEINS]);
/** @param {RoomName} ch */
export const itemsIn = ch => /** @type {Item[]} */ (Object.keys(ITEMS[ch]));
/** @type {Record<Spot, string>} */
const SPOT_NAMES = { ring:'the door handle', hook:'the ceiling hook', cleat:'the floor cleat', chip:'the loose piece of root', end:'the loose end', thread:'the thread', sack:'the sack',
  top:'the top root', ur:'the upper right root', lr:'the lower right root', bot:'the bottom root', left:'the left root',
  clot:'the clot', vc:'the ceiling vein', vl:'the left vein', vr:'the right vein', scrap:'the scrap of clot' };
/** @param {Spot} s */
export const spotName = s => SPOT_NAMES[s];

/** @template {State} S @param {S} s */
const copy = s => { const c = { ...s }; for (const k in c) if (typeof c[k] === 'object') c[k] = { ...c[k] }; return c; };
/** @param {string} t */
const cap = t => t[0].toUpperCase() + t.slice(1);
/** @template T @param {T[]} a @param {() => number} rand */
const shuffle = (a, rand) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/**
 * @overload @param {'cell'} ch @param {() => number} [rand] @returns {CellState}
 * @overload @param {'clot'} ch @param {() => number} [rand] @returns {ClotState}
 * @overload @param {RoomName} ch @param {() => number} [rand] @returns {State}
 * @param {RoomName} ch
 * @returns {State}
 */
export function newState(ch, rand = Math.random) {
  if (ch === 'cell') {
    return { ch, root: ROOTS[Math.floor(rand() * 5)],
      ring:0, hook:0, cleat:0, sack:'tray', wet:0, hot:0, paste:2, water:2, sp:{}, loose:0, chip:'', done:'' };
  }
  const roles = shuffle(/** @type {Role[]} */ (['supply','drain','flutter']), rand), role = /** @type {Record<Vein, Role>} */ ({}); VEINS.forEach((v, i) => role[v] = roles[i]);
  return { ch, role, lump:2, clay:1, moss:1, on:{}, starved:0, frozen:0, cracked:0, scrap:'', done:'' };
}

/** @param {State} s @param {Item} item */
export function count(s, item) {
  if (item === 'torch' || item === 'wrench') return Infinity;
  if (item === 'thread') return 1;
  if (item === 'sack') return s.ch === 'cell' && s.sack === 'tray' ? 1 : 0;
  /** @type {Partial<Record<Supply, number>>} */ const left = s;
  return left[item] ?? 0;
}

// Where you can point right now.
/** @param {State} s @returns {Spot[]} */
export function spots(s) {
  if (s.done) return [];
  if (s.ch === 'clot') return [...PLACES, 'scrap'];
  /** @type {Spot[]} */ const a = ['ring', ...ROOTS, 'hook', 'cleat', 'chip'];
  if (s.sack !== 'tray') a.push('sack'); else if (s.hook && !s.cleat) a.push('end');
  if (s.ring && (s.hook || s.cleat)) a.push('thread');
  return a;
}

// Steady pull on the door, with nobody touching anything.
/** @param {CellState} s */
export const pulling = s => !!(s.ring && s.hook && s.sack === 'hung' && s.wet);
// The root that holds the door stretches tight whenever something pulls. The other four stay slack.
/** @param {CellState} s */
export const taut = s => !s.loose && !!(s.hot || pulling(s));
/** @param {CellState} s */
const anchored = s => !!(s.ring && (s.cleat || pulling(s)));

/** @type {Record<string, string>} */
export const LOOK = {
  ring:'An iron bar, bolted to the slab. You could pull on it.', hook:'A hook in the ceiling, worn smooth. It would take a lot of weight.', cleat:'A cleat fixed to the floor. It doesn’t budge.',
  chip:'A broken-off piece of one of the roots. Try things here first: tests never use up supplies.', end:'The free end of the thread, hanging from the hook.', thread:'Your thread. It hums a little when you touch it.', sack:'Your sack of pebbles.',
  top:'A stone root, grown from the wall into the slab. At rest, all five look the same.', clot:'Warm, rubbery and swelling about every four seconds.',
  vc:'Watch it against the clot. When does it swell?', scrap:'A torn-off scrap, connected to nothing. Try things here first: tests never use up supplies.' };
for (const k of ROOTS) LOOK[k] = LOOK.top; for (const k of VEINS) LOOK[k] = LOOK.vc;

/** @type {Record<string, string>} */
const THINGS = { lump:'the black lump', clay:'the red clay', moss:'the moss', paste:'the grey paste', thread:'the thread', pebble:'the pebble' };
// What an item really touches: whatever already sits on the spot, then the spot itself.
/** @param {State} s @param {Item} item @param {Spot} spot */
function target(s, item, spot) {
  const place = spotName(spot);
  if (spot === 'chip' || spot === 'scrap') {
    const on = s.ch === 'cell' ? s.chip : s.scrap;
    if (!['torch','wrench','water'].includes(item)) return place; // a new test clears the old one off first
    if (on === 'drunk') return `${THINGS.moss}, on ${place}`;
    if (on === 'frozen' || on === 'cracked') return `the ${on} scrap of clot`;
    if (on === 'cutopen') return 'the cut piece of root';
    if (on === 'crushed') return place;
    return on ? `${THINGS[on]}, on ${place}` : place;
  }
  if (s.ch === 'clot' && PLACES.includes(spot)) return s.on[spot] ? `${THINGS[s.on[spot]]}, on ${place}` : s.frozenVein === spot || spot === 'clot' && s.frozen ? place.replace('the ', 'the frozen ') : place;
  return place;
}

// What you see when you look at a spot with nothing in your hand.
/** @param {State} s @param {Spot} spot */
export function look(s, spot) {
  if (s.ch === 'cell' && ROOTS.includes(spot)) {
    if (s.sp[spot] === 'cut') return 'Cut through, with paste on both ends. It can’t grow back.';
    if (taut(s)) return spot === s.root ? 'Stretched tight and shedding dust. This one is holding the door.' : 'Slack. It isn’t holding anything.';
    if (s.sp[spot]) return 'Coated in paste. The stone underneath has stopped growing.';
  }
  if (s.ch === 'clot' && PLACES.includes(spot)) {
    const on = s.on[spot];
    if (s.frozenVein === spot) return 'Frozen solid. Nothing gets through to the clot, and nothing warm comes back to thaw it.';
    if (on === 'moss') return s.role[/** @type {Vein} */ (spot)] === 'supply' ? 'The moss is full and the vein is flat. Nothing refills it.' : 'The moss is full. The clot keeps this vein filled.';
    if (spot === 'clot' && s.frozen) return 'Frozen hard, like glass.';
    if (spot !== 'clot' && s.starved) return s.role[spot] === 'supply' ? LOOK.vc : 'It hangs still. No more fluid comes out of the clot.';
  }
  return LOOK[spot];
}

// Taking back something you placed, with nothing in your hand. Returns null if there is nothing to take.
/** @param {State} prev @param {Spot} spot @returns {TakenBack | null} */
export function takeBack(prev, spot) {
  const s = copy(prev);
  if (s.ch === 'cell') {
    if ((spot === 'ring' || spot === 'hook' || spot === 'cleat') && s[spot]) return { ...act(prev, 'thread', spot), item: 'thread' };
    if (spot === 'sack' && s.sack === 'hung' && !s.wet) { s.sack = 'tray'; s.hot = 0; return { state: s, item: 'sack', fx: 'take', tried: 'You take back the chalky pebbles', effect: 'The sack is off the thread again.', spent: '' }; }
    return null;
  }
  if (!PLACES.includes(spot)) return null;
  const on = s.on[spot]; if (on !== 'lump' && on !== 'clay') return null;
  delete s.on[spot]; s[on]++;
  return { state: s, item: on, fx: 'take', tried: `You take ${THINGS[on]} off ${spotName(spot)}`, effect: 'You have it back, as good as new.', spent: '' };
}

/** @template {State} S @param {S} prev @param {Item} item @param {Spot} spot @returns {Result<S>} */
export function act(prev, item, spot) {
  /** @type {Partial<Record<Item, string>>} */ const names = ITEMS[prev.ch];
  const s = copy(prev), name = names[item], wasHot = s.ch === 'cell' ? s.hot : 0; if (s.ch === 'cell') s.hot = 0;
  /** @param {Fx} fx @param {string} effect */
  const out = (fx, effect, spent = '') => ({ state: /** @type {State} */ (s), fx, tried: `${name} on ${target(prev, item, spot)}`, effect, spent });
  if (!count(s, item)) return { ...out('none', 'You have none left.'), state: prev };
  // A player can only pick and point at what is in the room, so the names fit the state.
  return /** @type {Result<S>} */ (s.ch === 'cell' ? cell(s, /** @type {CellItem} */ (item), /** @type {CellSpot} */ (spot), out, wasHot)
    : clot(s, /** @type {ClotItem} */ (item), /** @type {ClotSpot} */ (spot), out));
}

/** @param {CellState} s @param {CellItem} item @param {CellSpot} spot @param {Out<CellFx>} out @param {0 | 1} wasHot */
function cell(s, item, spot, out, wasHot) {
  /** @param {string} effect */
  const win = effect => { s.done = 'plug'; return out('win', effect); };
  const isRoot = ROOTS.includes(spot);
  const drop = () => { if (s.sack === 'hung' && s.wet && !(s.ring && s.hook)) { s.sack = 'floor'; s.hook = 0; return true; } return false; };

  if (spot === 'chip') {
    let had = s.chip, note = ''; if (had === 'crushed' || had === 'cutopen' && item !== 'torch') { had = s.chip = ''; note = 'You pick up a fresh piece. '; }
    if (item === 'torch') {
      if (had === 'paste') { s.chip = 'cutopen'; return out('chipCutOpen', 'The paste ignores the flame. The stone under it splits, and this time the cut stays open.'); }
      if (had === 'cutopen') return out('chipCutOpen', 'The cut is already open. It stays that way.');
      if (had === 'thread') { s.chip = 'crushed'; return out('chipCrush', 'The thread shrinks hard in the heat and snaps the piece in two.'); }
      s.chip = ''; return out('chipHeal', note + 'The flame cuts straight through. Three seconds later, the cut has closed.');
    }
    if (item === 'water') {
      if (had === 'pebble') { s.chip = 'crushed'; return out('chipCrush', 'The pebble drinks a single drop, turns dark, and crushes the piece under its new weight.'); }
      return out('chipSplash', note + 'The water runs off. Nothing else happens.');
    }
    if (item === 'wrench') return out('chipHit', note + (had === 'paste' ? 'You leave a dent in the paste. It holds.' : had ? 'You knock it. Nothing happens.' : 'You leave a dent. It fills itself in.'));
    if (had) note = `You clear ${THINGS[had]} off first. `;
    s.chip = /** @type {const} */ ({ paste:'paste', thread:'thread', sack:'pebble' })[item];
    return out('chipPut', note + { paste:'A smear of paste goes on. The stone under it stops moving.', thread:'You wrap a short strand around it. It hangs loose.', sack:'You set one pebble on top. It weighs nothing.' }[item]);
  }

  if (item === 'thread') {
    if (spot === 'ring') {
      s.ring = s.ring ? 0 : 1;
      if (!s.ring && drop()) return out('drop', 'You untie the handle, and the sack drags the thread down with it. It hits the floor hard.');
      return out('tie', s.ring ? 'The thread is tied to the handle.' : 'You untie the thread from the handle.');
    }
    if (spot === 'hook') {
      if (s.sack === 'hung' && s.wet) return out('strain', 'There’s far too much weight on it to unhook.');
      if (s.sack === 'hung') { s.sack = 'tray'; s.hook = 0; return out('tie', 'You take the thread and the sack down.'); }
      s.hook = s.hook ? 0 : 1; return out('tie', s.hook ? 'The thread now runs over the hook.' : 'You take the thread off the hook.');
    }
    if (spot === 'cleat') {
      if (s.sack === 'hung' && s.wet) return out('strain', 'The end is tied to the sack, and you can’t lift the sack.');
      if (s.sack === 'hung') s.sack = 'tray';
      s.cleat = s.cleat ? 0 : 1; return out('tie', s.cleat ? 'The end is tied off at the cleat.' : 'You untie the thread from the cleat.');
    }
    return out('touch', isRoot ? 'There’s nothing here to tie it to. It’s grown tight against the slab.' : 'You retie the knot. Nothing changes.');
  }

  if (item === 'sack') {
    if (spot === 'end' || spot === 'thread' && s.hook && !s.cleat) { s.sack = 'hung'; return out('hang', 'The sack hangs from the thread. It’s so light that the line stays slack.'); }
    return out('touch', 'You hold the sack against it. It weighs next to nothing, so nothing happens.');
  }

  if (item === 'paste') {
    if (!isRoot) return out('touch', 'It wouldn’t do much here, so you scrape it back into the tin.');
    if (s.sp[spot]) return out('touch', 'That root is already coated.');
    s.sp[spot] = 'paste'; s.paste--;
    return out('paste', 'That root goes still and dull. The paste has set for good.', `1 dab of paste, ${s.paste} left`);
  }

  if (item === 'water') {
    s.water--; const spent = `1 pour of water, ${s.water} left`;
    if (spot === 'sack') {
      if (s.wet) return out('pour', 'The pebbles are already full. The water runs off onto the floor.', spent);
      s.wet = 1;
      if (drop()) return out('drop', 'The pebbles drink and turn enormously heavy. With nothing holding the other end, the sack drags the thread down.', spent);
      if (pulling(s)) return s.loose ? { ...win('The sack plunges. No root is holding the door now, so it tears free.'), spent } : out('soak', `The pebbles drink and turn enormously heavy. The door lurches forward, then ${spotName(s.root)} snaps straight and holds it.`, spent);
      return out('soak', 'The pebbles drink and turn enormously heavy.', spent);
    }
    return out('pour', 'The water runs down and pools on the floor.', spent);
  }

  if (item === 'torch') {
    if (isRoot) {
      const root = spot === s.root, pull = pulling(s) || wasHot && anchored(s);
      if (root && pull) return win('The pull yanks the cut ends apart before they can grow back together. Nothing else holds the door, and it tears free.');
      if (s.sp[spot]) {
        s.sp[spot] = 'cut';
        if (root) { s.loose = 1; return out('cutLoose', 'You cut right through, and the ends can’t grow back. The door drops a little in its frame. It’s loose, but very heavy.'); }
        return out('cutOpen', 'You cut right through, and the ends can’t grow back. The door doesn’t move. This root wasn’t holding it.');
      }
      return root ? out('cutTwitch', 'The door shudders as you cut. But the two ends still touch, and three seconds later they’ve grown back together.') : out('cutHeal', 'You cut right through, and the door doesn’t move. The two ends still touch, and three seconds later they’ve grown back together.');
    }
    if (spot === 'thread') {
      if (!anchored(s)) return out('shrinkFree', 'The thread shrinks fast. The loose end whips up, with nothing to pull against.');
      s.hot = 1;
      if (s.loose) return win('The thread shrinks and hauls the loose door right out of the wall.');
      return out('shrink', `The thread shrinks and hauls on the door. ${cap(spotName(s.root))} snaps straight and holds it. The thread is still tight, but it’s cooling.`);
    }
    if (spot === 'sack' && s.wet) {
      s.wet = 0; if (s.sack === 'floor') s.sack = 'tray';
      return out('dry', 'Steam pours off the pebbles. They’re dry, pale and weightless again.');
    }
    return out('scorch', 'It glows for a moment, then cools. No harm done.');
  }

  // wrench
  if (spot === 'ring') return s.loose ? out('strain', 'The loose door slides a finger’s width, then slumps back. It’s too heavy to move by hand.') : out('tug', `You heave on the handle. The door shifts a finger’s width, then ${spotName(s.root)} goes tight and stops it. The other four stay slack.`);
  if (spot === 'thread') return !anchored(s) ? out('touch', 'There’s no tension in it to work with.') : s.loose ? out('strain', 'You lever the thread tighter. The door slides a little, then slumps back.') : out('tug', `You lever the thread tighter. The door shifts, then ${spotName(s.root)} goes tight and stops it.`);
  if (isRoot) return out('scrape', 'The wrench skids off and leaves a scratch. The scratch fades.');
  return out('hit', 'A dull clang. Nothing changes.');
}

/** @param {ClotState} s @param {ClotItem} item @param {ClotSpot} spot @param {Out<ClotFx>} out */
function clot(s, item, spot, out) {
  const vein = VEINS.includes(spot), supply = vein && s.role[spot] === 'supply', here = spot === 'scrap' ? undefined : s.on[spot];
  /** @param {'shrivel' | 'shatter'} kind @param {string} effect @param {string} spent */
  const win = (kind, effect, spent) => { s.done = kind; return out(kind, effect, spent); };

  if (spot === 'scrap') {
    const had = s.scrap, fresh = had === 'frozen' || had === 'cracked' || had === 'drunk';
    if (item === 'torch') {
      if (had === 'clay') return out('scrapScorch', 'The clay dries a little. It’s still trembling.');
      if (had === 'drunk') return out('scrapScorch', 'The full moss hisses and steams. The scrap under it stays shriveled.');
      if (had === 'lump') { s.scrap = 'frozen'; return out('scrapFreeze', 'The lump burns with a cold blue flame. The scrap turns to glass and stays that way.'); }
      s.scrap = ''; return out('scrapScorch', 'It sizzles, shrinks back and goes soft again.');
    }
    if (item === 'wrench') {
      if (had === 'clay') { s.scrap = ''; return out('scrapPop', 'The clay swallows the knock. A moment later, it gives back a much bigger one.'); }
      if (had === 'frozen' || had === 'cracked') { s.scrap = 'cracked'; return out('scrapCrack', 'It chips and cracks, but it doesn’t break.'); }
      return out('scrapHit', had === 'lump' ? 'The wrench bounces off the lump. The scrap wobbles.' : had === 'drunk' ? 'A dull squelch. The moss stays full.' : 'The wrench bounces. The scrap wobbles.');
    }
    const note = fresh ? 'You tear off a fresh scrap. ' : had ? `You clear ${THINGS[had]} off first. ` : '';
    if (item === 'moss') { s.scrap = 'drunk'; return out('scrapDrink', note + 'A tuft of moss swells up fat. The scrap shrivels to a skin.'); }
    s.scrap = item; return out('scrapPut', note + (item === 'lump' ? 'You set a crumb of the black stuff on the scrap. It’s cold to hold.' : 'You press a pinch of clay on. It trembles.'));
  }

  const full = () => out('touch', `There’s no room. ${cap(THINGS[here ?? ''])} is already there.`);
  const icy = s.frozenVein === spot || spot === 'clot' && s.frozen;
  if (item === 'lump' || item === 'clay') {
    if (here) return full();
    if (item === 'lump' && icy) return out('touch', 'It’s already frozen solid, so you keep the lump.');
    s.on[spot] = item; s[item]--;
    return out('put', item === 'lump' ? 'The lump sticks. Frost creeps out a little way around it.' : 'The clay sticks. It trembles for a moment, then goes still.', item === 'lump' ? `1 black lump, ${s.lump} left` : 'Your red clay, none left');
  }

  if (item === 'moss') {
    if (here) return full();
    const spent = 'Your dry moss, none left'; s.moss = 0;
    if (spot === 'clot') {
      if (s.frozen) { s.moss = 1; return out('touch', 'The clot is hard as glass. There’s nothing for the moss to drink, so you take it back.'); }
      if (s.starved) return win('shrivel', 'The moss drinks and drinks. With nothing to refill it, the clot shrivels to a skin.', spent);
      return out('drinkClot', 'The moss drinks until it’s full. The clot dips, then fills itself back up.', spent);
    }
    if (s.on[spot] === undefined && s.frozenVein === spot) { s.moss = 1; return out('touch', 'The vein is frozen solid. There’s nothing for the moss to drink, so you take it back.'); }
    s.on[spot] = 'moss';
    if (supply) { s.starved = 1; return out('drinkSupply', 'The moss swells fat and the vein goes flat. Nothing comes back out of the clot to refill it. The clot stops pulsing.', spent); }
    return s.starved ? out('drinkDry', 'The moss swells fat and the vein goes flat. It wasn’t feeding the clot, so nothing else changes.', spent) : out('drinkVein', 'The moss swells fat and the vein goes flat. Then fluid runs back out of the clot and fills it again.', spent);
  }

  if (item === 'torch') {
    if (here === 'lump') {
      delete s.on[spot];
      if (spot === 'clot') {
        if (s.starved) { s.frozen = 1; return out('freeze', 'The lump burns cold and blue. The clot turns to glass from edge to edge, and stays frozen.', 'The black lump burned away'); }
        return out('freezeThaw', 'The lump burns cold and blue. The clot turns to glass, then something warm flows in and softens it again.', 'The black lump burned away');
      }
      if (supply) { s.starved = 1; s.frozenVein = spot; return out('freezeSupply', 'The lump burns cold and blue, and the vein freezes solid. Nothing warm comes back out of the clot to thaw it. The clot stops pulsing.', 'The black lump burned away'); }
      return s.starved ? out('freezeDry', 'The vein frosts over, then slowly thaws in the warm air. It wasn’t feeding the clot, so nothing else changes.', 'The black lump burned away') : out('freezeVein', 'The vein frosts over. Then warm fluid runs back out of the clot and thaws it.', 'The black lump burned away');
    }
    if (spot === 'clot' && s.frozen) { s.frozen = 0; s.cracked = 0; return out('thaw', 'The ice melts under the flame. The clot is soft again.'); }
    if (icy) {
      delete s.frozenVein; s.starved = 0; const was = s.frozen; s.frozen = 0; s.cracked = 0;
      return out('thawVein', was ? 'The ice melts and the vein fills again. Warm fluid pours into the clot, and it thaws too.' : 'The ice melts and the vein fills again. The clot starts pulsing.');
    }
    return out('scorchClot', here === 'clay' ? 'The clay dries a little. It’s still trembling.' : 'It sizzles and shrinks back, then closes over.');
  }

  // wrench
  if (here === 'clay') {
    delete s.on[spot];
    if (spot === 'clot' && s.frozen) return win('shatter', 'The clay swallows the knock, waits, and gives back a far bigger one. The clot shatters.', 'Your red clay');
    return out('boom', spot === 'clot' ? 'The clay gives back a far bigger knock. The clot ripples all over and swallows it.' : icy ? 'The clay gives back a far bigger knock. Ice chips fly off, but the vein stays frozen.' : 'The clay gives back a far bigger knock. The vein splits, then closes up again.', 'Your red clay');
  }
  if (spot === 'clot' && s.frozen) { s.cracked = 1; return out('crack', 'A crack runs across the frozen clot. You’d need a much harder hit to break it.'); }
  if (icy) return out('hit', 'It rings like stone. The vein stays frozen.');
  return out('thud', 'The wrench bounces off. It’s like hitting a pillow.');
}

// Exhaustive search. What sits on a test piece, and a crack in the ice, never decide the outcome, so they are left out.
/** @param {State} start */
export function solve(start, firstOnly = false) {
  /** @param {Fields} state */
  const key = ({ chip, scrap, cracked, ...real }) => JSON.stringify(Object.keys(real).sort().map(k => typeof real[k] === 'object' ? Object.entries(real[k]).sort() : [k, real[k]]));
  const seen = new Set([key(start)]);
  /** @type {string[][]} */ const wins = [];
  /** @type {[State, string[]][]} */ let layer = [[start, []]];
  while (layer.length) {
    /** @type {typeof layer} */ const next = [];
    for (const [s, path] of layer) {
      if (s.done) { wins.push(path); if (firstOnly) return { wins, states: seen.size, best: path }; continue; }
      for (const item of itemsIn(s.ch)) for (const spot of spots(s)) {
        if (spot === 'chip' || spot === 'scrap' || !count(s, item)) continue;
        const n = act(s, item, spot).state, k = key(n);
        if (!seen.has(k)) { seen.add(k); next.push([n, [...path, item + '>' + spot]]); }
      }
    }
    layer = next;
  }
  return { wins, states: seen.size, best: wins[0] };
}

// Three levels: something you have seen, then which thing matters, then the step.
/** @param {State} s @param {number} level */
export function hint(s, level) {
  let h;
  if (s.ch === 'cell') {
    if (s.loose) h = ['The door is loose. Now it’s a weight problem.', 'Two of your supplies can pull far harder than you can. Check their info icons.', 'Tie the thread to the handle and the cleat, then heat it. Or hang the sack from the hook and soak it.'];
    else if (pulling(s)) h = ['You have all the pull you need. One root is still holding on.', 'With that weight on the line, a cut doesn’t have to stay open for long.', 'Look for the root that’s stretched tight, then cut it with the torch.'];
    else if (s.ring && s.cleat) h = ['The thread is ready to pull. Its info icon says what sets it off.', 'After heating, the thread stays tight for one more move.', 'Heat the thread, then cut the root that goes tight straight away.'];
    else h = ['Only one of the five roots is holding the door. They look the same until something pulls on it.', 'Cuts close in three seconds. Either stop them closing, or have something pulling when you cut.', 'Tie the thread to the handle, then run it to the hook or the cleat. The info icons say what makes it pull.'];
  } else {
    if (s.frozen) h = ['It’s brittle now, but the wrench alone isn’t enough.', 'One of your supplies gives back more than it gets.', 'Press the clay onto the clot, then hit it with the wrench.'];
    else if (s.starved) h = ['Nothing is refilling the clot now.', 'It can’t recover from being frozen, or from being drunk dry.', s.lump || s.on.clot === 'lump' ? 'Put a black lump on the clot and light it.' : 'Put the moss on the clot.'];
    else h = ['Watch the clot and the veins together. They don’t all swell at the same moment.', 'Only one vein feeds the clot. It gets thinner while the clot swells.', `Stop the flow in ${spotName(/** @type {Vein} */ (VEINS.find(v => s.role[v] === 'supply')))}. Cold would do it. So would something thirsty.`];
  }
  return h[Math.min(level, 2)];
}

// What each supply does. Shown by the info icons and in the ship's files.
export const INFO = {
  cell: {
    thread:['Shrinks hard when heated, and pulls on whatever it’s tied to.','Slackens again as it cools.','Very strong. You can tie and untie it as often as you like.'],
    sack:['Very light when dry.','Soaks up water and becomes extremely heavy.','Heat dries it out again.'],
    paste:['Where you spread it, cuts in this stone stay open.','Fire doesn’t harm it.','Sets for good, so you can’t scrape it off.'],
    water:['Plain water. It does nothing to this stone.','Dry, porous things soak it up.'],
    torch:['Cuts this stone, but the cut closes in about three seconds.','Heats and dries things.','Never runs out.'],
    wrench:['Good for pulling, twisting and hitting.','Too weak to force the door by hand.','Never wears out.'],
  },
  clot: {
    lump:['Burns cold: light it, and it freezes what it’s stuck to.','Does nothing until it’s lit.','Each lump burns once.'],
    clay:['Hit it, and a moment later it hits back much harder.','Fire doesn’t set it off.','Works once.'],
    moss:['Drinks fluid until it’s full.','Works once.'],
    torch:['Lights things that burn.','Melts ice.','Only scorches the clot, which closes over again.','Never runs out.'],
    wrench:['Good for hitting things.','Soft things soak up the blow. Brittle things crack.','Never wears out.'],
  },
};

export const FILES = {
  cell: [ ['The wall and its roots','If you cut one, it grows back together in about three seconds, as long as the two ends still touch.'],
    ['The door','A stone slab with five roots across it. Only one root is holding it, and the rest just grew over the top. They look the same until something pulls on the door. The slab weighs as much as three people.'] ],
  clot: [ ['The clot','It’s soft and warm, so it soaks up knocks. It refills itself for as long as fluid flows in.'],
    ['The veins','One vein brings fluid in. The other two carry it away. The one that brings fluid in gets thinner while the clot swells.'] ],
};
