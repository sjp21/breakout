// SPOILERS. What each move does, one row per fact: [moves, what is true afterwards].
// "done" is checked on every row, so a row that doesn't mention it also says the room isn't won yet.
const HANG = 'thread>ring thread>hook sack>end', PULL = `${HANG} water>sack`, TIED = 'thread>ring thread>cleat', LOOSE = 'paste>HOLDING torch>HOLDING';
const COLD = 'lump>SUPPLY torch>SUPPLY', ICE = `${COLD} lump>clot torch>clot`;

/** @type {Record<import('../js/types.ts').RoomName, [moves: string, facts: import('../js/types.ts').Fields][]>} */
export const scenarios = {
  cell: [
    // thread
    ['thread>ring', { ring: 1 }], ['thread>ring thread>ring', { ring: 0 }],
    ['thread>hook', { hook: 1, ring: 0 }], ['thread>hook thread>hook', { hook: 0 }],
    ['thread>cleat', { cleat: 1, hook: 0 }], ['thread>cleat thread>cleat', { cleat: 0 }],
    ['thread>HOLDING', { ring: 0, hook: 0, cleat: 0 }], [`${TIED} thread>thread`, { ring: 1, cleat: 1 }],
    [`${HANG} thread>hook`, { sack: 'tray', hook: 0 }], [`${HANG} thread>cleat`, { sack: 'tray', cleat: 1 }],
    [`${PULL} thread>hook`, { sack: 'hung', hook: 1 }], [`${PULL} thread>cleat`, { sack: 'hung', cleat: 0 }],
    [`${PULL} thread>ring`, { sack: 'floor', hook: 0, ring: 0 }], [`${HANG} thread>ring`, { sack: 'hung', hook: 1, ring: 0 }],
    // sack
    [HANG, { sack: 'hung', wet: 0 }], ['thread>ring thread>hook sack>thread', { sack: 'hung' }], [`${TIED} sack>thread`, { sack: 'tray' }],
    ['thread>ring thread>hook thread>cleat sack>thread', { sack: 'tray' }], ['thread>hook sack>hook', { sack: 'tray' }],
    // water
    [PULL, { sack: 'hung', wet: 1, water: 1 }], [`${PULL} water>sack`, { wet: 1, water: 0 }], ['water>ring', { water: 1 }],
    ['thread>hook sack>end water>sack', { sack: 'floor', hook: 0, wet: 1 }],
    ['thread>ring thread>hook sack>end thread>ring water>sack torch>sack', { sack: 'tray', wet: 0 }],
    // paste
    ['paste>HOLDING', { 'sp.HOLDING': 'paste', paste: 1 }], ['paste>HOLDING paste>HOLDING', { paste: 1 }], ['paste>ring', { paste: 2 }],
    // torch
    ['torch>HOLDING', { loose: 0, 'sp.HOLDING': undefined }], ['torch>OTHER', { loose: 0, 'sp.OTHER': undefined }], ['torch>ring', { ring: 0 }],
    [LOOSE, { loose: 1, 'sp.HOLDING': 'cut' }], ['paste>OTHER torch>OTHER', { loose: 0, 'sp.OTHER': 'cut' }],
    [`${TIED} torch>thread`, { hot: 1 }], [`${TIED} torch>thread wrench>hook`, { hot: 0 }], ['thread>ring thread>hook torch>thread', { hot: 0 }],
    [`${PULL} torch>thread`, { hot: 1 }], [`${PULL} torch>sack`, { wet: 0, sack: 'hung' }], [`${HANG} torch>sack`, { wet: 0, sack: 'hung' }],
    // wrench
    ['wrench>ring', { loose: 0 }], ['wrench>HOLDING', { loose: 0 }], ['wrench>hook', { hook: 0 }], [`${TIED} wrench>thread`, { hot: 0 }],
    ['thread>ring thread>hook wrench>thread', { hot: 0 }], [`${LOOSE} wrench>ring`, { loose: 1 }], [`${LOOSE} ${TIED} wrench>thread`, { loose: 1 }],
    // the way out, and near misses
    [`${PULL} torch>HOLDING`, { done: 'plug' }], [`${PULL} torch>OTHER`, {}], [`${HANG} torch>HOLDING`, {}],
    [`${TIED} torch>thread torch>HOLDING`, { done: 'plug' }], [`${TIED} torch>thread torch>OTHER`, {}], [`${TIED} torch>HOLDING`, {}],
    [`${TIED} torch>thread wrench>hook torch>HOLDING`, {}], [`${TIED} torch>thread thread>cleat torch>HOLDING`, {}],
    [`${LOOSE} ${PULL}`, { done: 'plug' }], [`${LOOSE} ${TIED} torch>thread`, { done: 'plug' }],
    // the loose piece of root
    ['torch>chip', { chip: '' }], ['paste>chip', { chip: 'paste', paste: 2 }], ['thread>chip', { chip: 'thread' }], ['sack>chip', { chip: 'pebble', sack: 'tray' }],
    ['water>chip', { chip: '', water: 2 }], ['wrench>chip', { chip: '' }], ['paste>chip torch>chip', { chip: 'cutopen' }], ['paste>chip torch>chip torch>chip', { chip: 'cutopen' }],
    ['paste>chip torch>chip wrench>chip', { chip: '' }], ['paste>chip water>chip', { chip: 'paste' }], ['paste>chip wrench>chip', { chip: 'paste' }],
    ['thread>chip torch>chip', { chip: 'crushed' }], ['thread>chip torch>chip torch>chip', { chip: '' }], ['thread>chip torch>chip paste>chip', { chip: 'paste' }], ['thread>chip wrench>chip', { chip: 'thread' }],
    ['sack>chip water>chip', { chip: 'crushed' }], ['sack>chip water>chip water>chip', { chip: '' }], ['sack>chip torch>chip', { chip: '' }], ['thread>chip sack>chip', { chip: 'pebble' }],
    ['paste>chip torch>chip water>chip', { chip: '' }], ['paste>chip torch>chip thread>chip', { chip: 'thread' }],
  ],
  clot: [
    // black lumps
    ['lump>SUPPLY', { lump: 1, 'on.SUPPLY': 'lump', starved: 0 }], ['lump>SUPPLY lump>SUPPLY', { lump: 1 }], [`${COLD} lump>SUPPLY`, { lump: 1, 'on.SUPPLY': undefined }],
    [COLD, { starved: 1, frozenVein: 'SUPPLY', 'on.SUPPLY': undefined }], ['lump>DRAIN torch>DRAIN', { starved: 0, frozenVein: undefined }], ['lump>FLUTTER torch>FLUTTER', { starved: 0, frozenVein: undefined }],
    [`${COLD} lump>DRAIN torch>DRAIN`, { starved: 1, frozenVein: 'SUPPLY' }], ['lump>clot torch>clot', { frozen: 0, lump: 1 }], [ICE, { frozen: 1, lump: 0 }], ['moss>SUPPLY lump>clot torch>clot', { frozen: 1 }],
    ['moss>SUPPLY lump>clot torch>clot lump>clot', { frozen: 1, lump: 1 }],
    // moss
    ['moss>SUPPLY', { starved: 1, moss: 0, 'on.SUPPLY': 'moss' }], ['moss>DRAIN', { starved: 0, moss: 0, 'on.DRAIN': 'moss' }], ['moss>FLUTTER', { starved: 0, moss: 0 }], ['moss>clot', { moss: 0 }],
    [`${COLD} moss>SUPPLY`, { moss: 1 }], [`${COLD} moss>DRAIN`, { moss: 0, starved: 1 }], [`${ICE} moss>clot`, { moss: 1, frozen: 1 }], ['moss>SUPPLY lump>SUPPLY', { lump: 2 }],
    // red clay
    ['clay>DRAIN', { clay: 0, 'on.DRAIN': 'clay' }], ['clay>DRAIN lump>DRAIN', { lump: 2 }], ['clay>DRAIN moss>DRAIN', { moss: 1 }], ['clay>DRAIN torch>DRAIN', { 'on.DRAIN': 'clay' }],
    ['clay>DRAIN wrench>DRAIN', { clay: 0, 'on.DRAIN': undefined }], ['clay>clot wrench>clot', { clay: 0, 'on.clot': undefined }], [`${COLD} clay>SUPPLY wrench>SUPPLY`, { frozenVein: 'SUPPLY', starved: 1, 'on.SUPPLY': undefined }],
    // torch and wrench
    ['torch>clot', { frozen: 0 }], ['torch>SUPPLY', { starved: 0 }], [`${COLD} torch>SUPPLY`, { starved: 0, frozenVein: undefined }], [`${ICE} torch>clot`, { frozen: 0, starved: 1 }],
    [`${ICE} torch>SUPPLY`, { frozen: 0, starved: 0, frozenVein: undefined }], [`${ICE} wrench>clot`, { cracked: 1, frozen: 1 }], [`${ICE} wrench>clot torch>clot`, { cracked: 0, frozen: 0 }], [`${ICE} wrench>clot torch>SUPPLY`, { cracked: 0, frozen: 0 }],
    [`${ICE} torch>DRAIN`, { frozen: 1, starved: 1 }], [`${ICE} wrench>DRAIN`, { cracked: 0, frozen: 1 }], ['wrench>clot', { cracked: 0 }], ['wrench>DRAIN', { cracked: 0 }], [`${COLD} wrench>SUPPLY`, { frozenVein: 'SUPPLY' }], ['lump>DRAIN wrench>DRAIN', { 'on.DRAIN': 'lump' }],
    // the way through, and near misses
    [`${COLD} moss>clot`, { done: 'shrivel' }], [`${ICE} clay>clot wrench>clot`, { done: 'shatter' }], [`${ICE} clay>clot torch>clot wrench>clot`, { clay: 0 }], [`${ICE} clay>DRAIN wrench>DRAIN`, { clay: 0 }],
    // the scrap
    ['lump>scrap', { scrap: 'lump', lump: 2 }], ['lump>scrap torch>scrap', { scrap: 'frozen' }], ['lump>scrap torch>scrap wrench>scrap', { scrap: 'cracked' }], ['lump>scrap torch>scrap wrench>scrap wrench>scrap', { scrap: 'cracked' }],
    ['lump>scrap torch>scrap wrench>scrap torch>scrap', { scrap: '' }], ['lump>scrap torch>scrap wrench>scrap clay>scrap', { scrap: 'clay' }], ['lump>scrap torch>scrap torch>scrap', { scrap: '' }], ['lump>scrap torch>scrap clay>scrap', { scrap: 'clay' }], ['lump>scrap wrench>scrap', { scrap: 'lump' }], ['lump>scrap clay>scrap', { scrap: 'clay' }],
    ['clay>scrap', { scrap: 'clay', clay: 1 }], ['clay>scrap wrench>scrap', { scrap: '' }], ['clay>scrap torch>scrap', { scrap: 'clay' }], ['clay>scrap moss>scrap', { scrap: 'drunk' }],
    ['moss>scrap', { scrap: 'drunk', moss: 1 }], ['moss>scrap torch>scrap', { scrap: 'drunk' }], ['moss>scrap wrench>scrap', { scrap: 'drunk' }], ['moss>scrap lump>scrap', { scrap: 'lump' }], ['torch>scrap', { scrap: '' }], ['wrench>scrap', { scrap: '' }],
  ],
};
