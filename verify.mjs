// Plays every possible move in many random layouts. Run: node verify.mjs [cell|clot]   (prints no solutions)
import assert from 'node:assert';
import { newState, solve, spots, act, ITEMS, count, hint, takeBack } from './js/rules.js';
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const ch of process.argv[2] ? [process.argv[2]] : ['cell','clot']) {
  let shortest = 99, states = 0, undone = 0, routes = new Set();
  for (let i = 1; i <= 25; i++) {
    const s = newState(ch, rng(i * 7919)), r = solve(s);
    assert(r.wins.length, 'unsolvable layout'); shortest = Math.min(shortest, r.best.length); states = Math.max(states, r.states);
    r.wins.forEach(w => routes.add([...new Set(w.map(m => m.split('>')[0]))].sort().join('+')));
    // Every item on every spot, in every 3-move sequence, tells the player something and never goes negative.
    const walk = (st, d) => { for (const it of Object.keys(ITEMS[ch])) for (const sp of spots(st)) { if (!count(st, it)) continue;
      const before = JSON.stringify(st), o = act(st, it, sp); assert.equal(JSON.stringify(st), before);
      assert(o.fx && o.effect && o.tried); for (const k of ['paste','water','lump','clay','moss']) if (k in o.state) assert(o.state[k] >= 0);
      const used = ['paste','water','lump','clay','moss'].some(k => o.state[k] < st[k]); assert(!used || o.spent, 'supply lost without telling the player: ' + it + sp);
      for (const l of [0,1,2]) assert(hint(o.state, l));
      // Placing something and taking it straight back must leave everything as it was.
      const placed = ['put','tie','hang'].includes(o.fx) && (it !== 'thread' || o.state[sp]), back = placed && takeBack(o.state, it === 'sack' ? 'sack' : sp);
      if (placed) { assert(back, 'cannot take back: ' + it + sp); if (!('hot' in st && st.hot) && !(it === 'thread' && st.sack === 'hung')) { assert.deepEqual(back.state, st); undone++; } }
      if (d && i < 3) walk(o.state, d - 1); } };
    walk(s, 2);
  }
  console.log(`${ch}: 25/25 layouts solvable, shortest route ${shortest} moves, ${states} situations, ${routes.size} different item combinations win, ${undone} placements taken back cleanly`);
}
console.log('ALL RULE CHECKS PASS');
