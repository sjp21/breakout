// The whole game as pure logic: no graphics, no clock, no randomness except newState(rand).
// act(state, item, spot) never changes its input; it returns {state, fx, tried, effect, spent}.

export const ITEMS = {
  cell: { thread:'Pale thread', sack:'Chalky pebbles', paste:'Grey paste', water:'Water', torch:'Blowtorch', wrench:'Wrench' },
  clot: { lump:'Black lumps', clay:'Red clay', moss:'Dry moss', torch:'Blowtorch', wrench:'Wrench' },
};
export const SPIRALS = ['top','ur','lr','ll','ul'];
export const VEINS = ['vc','vl','vr'];
const SPOT_NAMES = { ring:'the stone ring', hook:'the ceiling hook', cleat:'the floor cleat', chip:'the loose chip', end:'the loose end', thread:'the thread', sack:'the sack',
  top:'the top spiral', ur:'the upper right spiral', lr:'the lower right spiral', ll:'the lower left spiral', ul:'the upper left spiral',
  clot:'the clot', vc:'the ceiling vein', vl:'the left vein', vr:'the right vein', scrap:'the scrap of clot' };
export const spotName = s => SPOT_NAMES[s];
const MARKS = [ {d:1,dot:1,bar:0}, {d:-1,dot:0,bar:0}, {d:1,dot:1,bar:1}, {d:-1,dot:1,bar:0}, {d:-1,dot:1,bar:1} ];

const shuffle = (a, rand) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function newState(ch, rand = Math.random) {
  if (ch === 'cell') {
    const marks = {}; shuffle(MARKS, rand).forEach((m, i) => marks[SPIRALS[i]] = m);
    return { ch, marks, root: SPIRALS[Math.floor(rand() * 5)], turn: 60 + Math.floor(rand() * 240),
      ring:0, hook:0, cleat:0, sack:'tray', wet:0, hot:0, paste:2, water:2, sp:{}, loose:0, chip:'', done:'' };
  }
  const roles = shuffle(['supply','drain','flutter'], rand), role = {}; VEINS.forEach((v, i) => role[v] = roles[i]);
  return { ch, role, lump:2, clay:1, moss:1, on:{}, starved:0, frozen:0, cracked:0, scrap:'', done:'' };
}

export function count(s, item) {
  if (item === 'torch' || item === 'wrench') return Infinity;
  if (item === 'thread') return 1;
  if (item === 'sack') return s.sack === 'tray' ? 1 : 0;
  return s[item];
}

// Where you can point right now.
export function spots(s) {
  if (s.done) return [];
  if (s.ch === 'clot') return ['clot', ...VEINS, 'scrap'];
  const a = ['ring', ...SPIRALS, 'hook', 'cleat', 'chip'];
  if (s.sack !== 'tray') a.push('sack'); else if (s.hook && !s.cleat) a.push('end');
  if (s.ring && (s.hook || s.cleat)) a.push('thread');
  return a;
}

// Steady pull on the plug, with nobody touching anything.
export const pulling = s => !!(s.ring && s.hook && s.sack === 'hung' && s.wet);
const anchored = s => !!(s.ring && (s.cleat || pulling(s)));

export const LOOK = {
  ring:'A heavy stone ring, grown into the middle of the plug.', hook:'A hook in the ceiling, worn smooth. It would take a lot of weight.', cleat:'A cleat fixed to the floor. It doesn’t budge.',
  chip:'A chip of the same living stone. Try things here first: tests never use up supplies.', end:'The free end of the thread, hanging from the hook.', thread:'Your thread. It hums a little when you touch it.', sack:'Your sack of pebbles.',
  top:'A carved spiral. No two of the five are the same.', clot:'Warm, rubbery and swelling about every four seconds.',
  vc:'Watch it against the clot. When does it swell?', scrap:'A torn-off scrap, connected to nothing. Try things here first: tests never use up supplies.' };
for (const k of SPIRALS) LOOK[k] = LOOK.top; for (const k of VEINS) LOOK[k] = LOOK.vc;

export function act(prev, item, spot) {
  const s = structuredClone(prev), name = ITEMS[s.ch][item];
  const wasHot = s.hot; if (s.ch === 'cell') s.hot = 0;
  const out = (fx, effect, spent = '') => ({ state: s, fx, tried: `${name} on ${spotName(spot)}`, effect, spent });
  if (!count(s, item)) return { ...out('none', 'You have none left.'), state: prev };
  return (s.ch === 'cell' ? cell : clot)(s, item, spot, out, wasHot);
}

function cell(s, item, spot, out, wasHot) {
  const win = effect => { s.done = 'plug'; return out('win', effect); };
  const isSpiral = SPIRALS.includes(spot);
  const drop = () => { if (s.sack === 'hung' && s.wet && !(s.ring && s.hook)) { s.sack = 'floor'; s.hook = 0; return true; } return false; };

  if (spot === 'chip') {
    const had = s.chip;
    if (item === 'torch') {
      if (had === 'paste') { s.chip = 'cutopen'; return out('chipCutOpen', 'The paste ignores the flame. The stone under it splits, and this time the cut stays open.'); }
      if (had === 'thread') { s.chip = 'crushed'; return out('chipCrush', 'The thread shrinks hard in the heat and snaps the chip in two.'); }
      s.chip = ''; return out('chipHeal', 'The flame cuts straight through. Three seconds later, the stone has healed.');
    }
    if (item === 'water') {
      if (had === 'pebble') { s.chip = 'crushed'; return out('chipCrush', 'The pebble drinks a single drop, turns dark, and crushes the chip under its new weight.'); }
      s.chip = ''; return out('chipSplash', 'The water runs off. The stone doesn’t care.');
    }
    if (item === 'wrench') { s.chip = ''; return out('chipHit', 'You leave a dent. It fills itself in.'); }
    s.chip = { paste:'paste', thread:'thread', sack:'pebble' }[item];
    return out('chipPut', { paste:'A smear of paste goes on. The stone under it stops moving.', thread:'You wrap a short strand around the chip. It hangs loose.', sack:'You set one pebble on the chip. It weighs nothing.' }[item]);
  }

  if (item === 'thread') {
    if (spot === 'ring') {
      s.ring = s.ring ? 0 : 1;
      if (!s.ring && drop()) return out('drop', 'You untie the ring, and the sack drags the thread down with it. It hits the floor hard.');
      return out('tie', s.ring ? 'The thread is tied to the ring.' : 'You untie the thread from the ring.');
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
    return out('touch', isSpiral ? 'There’s nothing here to tie it to. The spiral is only a groove.' : 'You retie the knot. Nothing changes.');
  }

  if (item === 'sack') {
    if (spot === 'end' || spot === 'thread' && s.hook && !s.cleat) { s.sack = 'hung'; return out('hang', 'The sack hangs from the thread. It’s so light that the line stays slack.'); }
    return out('touch', 'You hold the sack against it. It weighs next to nothing, so nothing happens.');
  }

  if (item === 'paste') {
    if (!isSpiral) return out('touch', 'It wouldn’t do much here, so you scrape it back into the tin.');
    if (s.sp[spot]) return out('touch', 'That spiral is already coated.');
    s.sp[spot] = 'paste'; s.paste--;
    return out('paste', 'The stone around that spiral goes still and dull. The paste has set for good.', `1 dab of paste, ${s.paste} left`);
  }

  if (item === 'water') {
    s.water--; const spent = `1 pour of water, ${s.water} left`;
    if (spot === 'sack') {
      if (s.wet) return out('pour', 'The pebbles are already full. The water runs off onto the floor.', spent);
      s.wet = 1;
      if (drop()) return out('drop', 'The pebbles drink and turn enormously heavy. With nothing holding the other end, the sack drags the thread down.', spent);
      if (pulling(s)) return s.loose ? { ...win('The sack plunges. With nothing holding it, the plug tears free.'), spent } : out('soak', 'The pebbles drink and turn enormously heavy. The plug lurches forward, then catches. Something inside still holds it.', spent);
      return out('soak', 'The pebbles drink and turn enormously heavy.', spent);
    }
    return out('pour', 'The water runs down and pools on the floor.', spent);
  }

  if (item === 'torch') {
    if (isSpiral) {
      const root = spot === s.root, pull = pulling(s) || wasHot && anchored(s);
      if (root && pull) return win('Something inside snaps. With all that pull on it, the plug tears free before the cut can heal.');
      if (s.sp[spot]) {
        s.sp[spot] = 'cut';
        if (root) { s.loose = 1; return out('cutLoose', 'Something inside snaps, and the cut stays open. The plug sags in its frame. It’s loose, but very heavy.'); }
        return out('cutOpen', 'The cut stays open. Behind it is only solid stone.');
      }
      return root ? out('cutTwitch', 'The whole plug twitches as you cut. Three seconds later, the cut has healed.') : out('cutHeal', 'The flame cuts in, but nothing moves. Three seconds later, the cut has healed.');
    }
    if (spot === 'thread') {
      if (!anchored(s)) return out('shrinkFree', 'The thread shrinks fast. The loose end whips up, with nothing to pull against.');
      s.hot = 1;
      if (s.loose) return win('The thread shrinks and hauls the loose plug right out of the wall.');
      return out('shrink', 'The thread shrinks and hauls on the plug. It bows outward but holds. The thread is still tight, but it’s cooling.');
    }
    if (spot === 'sack' && s.wet) {
      s.wet = 0; if (s.sack === 'floor') s.sack = 'tray';
      return out('dry', 'Steam pours off the pebbles. They’re dry, pale and weightless again.');
    }
    return out('scorch', 'It glows for a moment, then cools. No harm done.');
  }

  // wrench
  if (spot === 'ring') return out('strain', s.loose ? 'The loose plug slides a finger’s width, then slumps back. It’s too heavy to move by hand.' : 'You heave on the ring. The plug creaks and doesn’t move.');
  if (spot === 'thread') return out(anchored(s) ? 'strain' : 'touch', anchored(s) ? 'You lever the thread tighter. The plug creaks, then the handle kicks back.' : 'There’s no tension in it to work with.');
  if (isSpiral) return out('scrape', 'The wrench skids off and leaves a scratch. The scratch heals.');
  return out('hit', 'A dull clang. Nothing changes.');
}

function clot(s, item, spot, out) {
  const vein = VEINS.includes(spot), supply = vein && s.role[spot] === 'supply', here = s.on[spot];
  const win = (kind, effect, spent) => { s.done = kind; return out(kind, effect, spent); };

  if (spot === 'scrap') {
    const had = s.scrap;
    if (item === 'torch') {
      if (had === 'lump') { s.scrap = 'frozen'; return out('scrapFreeze', 'The lump burns with a cold blue flame. The scrap turns to glass and stays that way.'); }
      s.scrap = ''; return out('scrapScorch', 'It sizzles, shrinks back and goes soft again.');
    }
    if (item === 'wrench') {
      if (had === 'clay') { s.scrap = ''; return out('scrapPop', 'The clay swallows the knock. A moment later, it gives back a much bigger one.'); }
      if (had === 'frozen') { s.scrap = 'cracked'; return out('scrapCrack', 'It chips and cracks, but it doesn’t break.'); }
      s.scrap = ''; return out('scrapHit', 'The wrench bounces. The scrap wobbles.');
    }
    if (item === 'moss') { s.scrap = 'drunk'; return out('scrapDrink', 'A tuft of moss swells up fat. The scrap shrivels to a skin.'); }
    s.scrap = item; return out('scrapPut', item === 'lump' ? 'You set a crumb of the black stuff on the scrap. It’s cold to hold.' : 'You press a pinch of clay on. It trembles.');
  }

  if (item === 'lump' || item === 'clay') {
    if (here) return out('touch', 'Something is already there.');
    s.on[spot] = item; s[item]--;
    return out('put', item === 'lump' ? 'The lump sticks. Frost creeps out a little way around it.' : 'The clay sticks. It trembles for a moment, then goes still.', item === 'lump' ? `1 black lump, ${s.lump} left` : 'Your red clay, none left');
  }

  if (item === 'moss') {
    if (here) return out('touch', 'Something is already there.');
    const spent = 'Your dry moss, none left'; s.moss = 0;
    if (spot === 'clot') {
      if (s.frozen) { s.moss = 1; return out('touch', 'The clot is hard as glass. There’s nothing for the moss to drink, so you take it back.'); }
      if (s.starved) return win('shrivel', 'The moss drinks and drinks. With nothing to refill it, the clot shrivels to a skin.', spent);
      return out('drinkClot', 'The moss drinks until it’s full. The clot dips, then fills itself back up.', spent);
    }
    if (s.on[spot] === undefined && s.frozenVein === spot) { s.moss = 1; return out('touch', 'The vein is frozen solid. There’s nothing for the moss to drink, so you take it back.'); }
    s.on[spot] = 'moss';
    if (supply) { s.starved = 1; return out('drinkSupply', 'The moss swells fat and the vein goes flat. The clot stops pulsing.', spent); }
    return out('drinkVein', 'The moss swells up fat. The clot carries on as before.', spent);
  }

  if (item === 'torch') {
    if (here === 'lump') {
      delete s.on[spot];
      if (spot === 'clot') {
        if (s.starved) { s.frozen = 1; return out('freeze', 'The lump burns cold and blue. The clot turns to glass from edge to edge, and stays frozen.', 'The black lump burned away'); }
        return out('freezeThaw', 'The lump burns cold and blue. The clot turns to glass, then something warm flows in and softens it again.', 'The black lump burned away');
      }
      if (supply) { s.starved = 1; s.frozenVein = spot; return out('freezeSupply', 'The lump burns cold and blue. The vein freezes solid, and the clot stops pulsing.', 'The black lump burned away'); }
      return out('freezeVein', 'The vein frosts over, then thaws. The clot carries on as before.', 'The black lump burned away');
    }
    if (spot === 'clot' && s.frozen) { s.frozen = 0; s.cracked = 0; return out('thaw', 'The ice melts under the flame. The clot is soft again.'); }
    return out('scorchClot', here === 'clay' ? 'The clay dries a little. It’s still trembling.' : 'It sizzles and shrinks back, then closes over.');
  }

  // wrench
  if (here === 'clay') {
    delete s.on[spot];
    if (spot === 'clot' && s.frozen) return win('shatter', 'The clay swallows the knock, waits, and gives back a far bigger one. The clot shatters.', 'Your red clay');
    return out('boom', spot === 'clot' ? 'The clay gives back a far bigger knock. The clot ripples all over and swallows it.' : 'The clay gives back a far bigger knock. The vein splits, then closes up again.', 'Your red clay');
  }
  if (spot === 'clot' && s.frozen) { s.cracked = 1; return out('crack', 'A crack runs across the frozen clot. You’d need a much harder hit to break it.'); }
  return out('thud', 'The wrench bounces off. It’s like hitting a pillow.');
}

// Exhaustive search. Tests never matter to the outcome, so they are left out.
export function solve(start, firstOnly = false) {
  const key = s => JSON.stringify([s.ring,s.hook,s.cleat,s.sack,s.wet,s.hot,s.paste,s.water,Object.entries(s.sp||{}).sort(),s.loose,s.lump,s.clay,s.moss,Object.entries(s.on||{}).sort(),s.starved,s.frozenVein,s.frozen,s.done]);
  const seen = new Set([key(start)]); let layer = [[start, []]], wins = [];
  while (layer.length) {
    const next = [];
    for (const [s, path] of layer) {
      if (s.done) { wins.push(path); if (firstOnly) return { wins, states: seen.size, best: path }; continue; }
      for (const item of Object.keys(ITEMS[s.ch])) for (const spot of spots(s)) {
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
export function hint(s, level) {
  let h;
  if (s.ch === 'cell') {
    if (s.loose) h = ['The plug is loose. Now it’s a weight problem.', 'Two of your supplies can pull far harder than you can. The files say which.', 'Tie the thread to the ring and the cleat, then heat it. Or hang the sack from the hook and soak it.'];
    else if (pulling(s)) h = ['You have all the pull you need. Something inside is still holding on.', 'With that weight on the line, a cut doesn’t have to stay open for long.', 'Match my survey drawing to a spiral, then cut that one with the torch.'];
    else if (s.ring && s.cleat) h = ['The thread is ready to pull. My file on coiled fibre says what sets it off.', 'After heating, the thread stays tight for one more move.', 'Heat the thread, then cut the spiral that matches my survey drawing straight away.'];
    else h = ['One root holds the plug, and my survey shows the mark above it. The drawing may be turned.', 'Cuts heal in three seconds. Either stop the healing, or have something pulling when you cut.', 'Tie the thread to the ring, then run it to the hook or the cleat. Check my files for what makes it pull.'];
  } else {
    if (s.frozen) h = ['It’s brittle now, but the wrench alone isn’t enough.', 'One of your supplies gives back more than it gets.', 'Press the clay onto the clot, then hit it with the wrench.'];
    else if (s.starved) h = ['Nothing is refilling the clot now.', 'It can’t recover from being frozen, or from being drunk dry.', s.lump || s.on.clot === 'lump' ? 'Put a black lump on the clot and light it.' : 'Put the moss on the clot.'];
    else h = ['Watch the clot and the veins together. They don’t all keep the same time.', 'A supply line empties as its load fills. Find the vein that thins when the clot swells.', `Stop the flow in ${spotName(VEINS.find(v => s.role[v] === 'supply'))}. Cold would do it. So would something thirsty.`];
  }
  return h[Math.min(level, 2)];
}

export const FILES = {
  cell: [ ['Fibre, coiled','Measure at loading temperature only. Never use as a tie-down near heat. Previous claims: crushed crates (4).'],
    ['Mineral, porous','Keep dry. Declared weight is valid on dry days only. A wet consignment has gone through the deck.'],
    ['Sealant, dull','Do not store with seedlings, cultures or anything you would like to see grow. Effect is local and permanent. Unaffected by flame.'],
    ['Wall survey','Living mineral. Repairs cuts in about three seconds. The plug hangs from a single root. Loose weight: about three crew.'],
    ['Mark above the root','This is the spiral carved over the root. My drawing may be turned compared with the real wall.','mark'] ],
  clot: [ ['Solid fuel, class uncertain','In case of fire: evacuate the hold, and dress warmly.'],
    ['Shock-sensitive, eventually','If dropped, note the time and leave. One knock in, one larger knock out.'],
    ['Do not stow beside liquids','Contents will be full on arrival. Liquids will not.'],
    ['Gel, self-replenishing','Shock-proof in shipping condition. Shipping condition: warm and fed.'],
    ['Vein survey','One supply line, two drains. A supply line empties as its load fills.'] ],
};
