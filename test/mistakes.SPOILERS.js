import { Game } from '../js/game.js';
import { rules as cellRules, taut } from '../js/rooms.SPOILERS/cell/rules.js';
import { words as cellWords } from '../js/rooms.SPOILERS/cell/words.js';
import { rules as clotRules } from '../js/rooms.SPOILERS/clot/rules.js';
/** @import { Result, Said, Scene } from '../js/room.ts' */
/** @import { Cell, CellKind, Rig, RootCondition } from '../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot, ClotKind, Jobs } from '../js/rooms.SPOILERS/clot/clot.ts' */

const cell = cellRules.start(Math.random);
const clot = clotRules.start(Math.random);
const melted = clotRules.act(clot, { use: 'torch', on: 'clot' });

const open = /** @type {const} */ ({ is: 'open', on: 'nothing' });

/** @param {Rig} rig */
const rig = (rig) => rig;
/** @param {RootCondition} condition */
const root = (condition) => condition;
/** @param {Jobs} jobs */
const jobs = (jobs) => jobs;
/** @param {Clot} now */
const inClot = (now) => now;
/** @param {Said} said */
const say = (said) => said;
/** @param {Result<CellKind>} result */
const result = (result) => result;

export const right = () => [
	rig({ sack: 'tray', ring: true, hook: false, cleat: false, hot: false }),
	jobs({ supply: 'vc', drain: 'vl', flutter: 'vr' }),
	inClot({ ...clot, supply: { is: 'open', on: 'nothing' }, clot: { is: 'soft', on: 'nothing' } }),
	inClot({ ...clot, supply: { is: 'frozen', on: 'nothing' }, clot: { is: 'frozen', cracked: true, on: 'nothing' } }),
	cellRules.act(cell, { use: 'torch', on: 'ring' }),
];

export const mistakes = () => ({
	// @ts-expect-error
	'a wet sack in the tray': rig({ sack: 'tray', ring: true, hook: false, cleat: false, hot: false, wet: true }),
	// @ts-expect-error
	'thread to the cleat while the sack hangs dry': rig({ sack: 'hanging dry', ring: true, cleat: true }),
	// @ts-expect-error
	'heat without thread on the handle': rig({ sack: 'tray', ring: false, hook: false, cleat: true, hot: true }),
	// @ts-expect-error
	'a sack in an unknown place': rig({ sack: 'half', ring: true }),
	// @ts-expect-error
	'a root in two conditions': root(['coated', 'cut']),
	// @ts-expect-error
	'one vein with two jobs': jobs({ supply: 'vc', drain: 'vc', flutter: 'vr' }),
	// @ts-expect-error
	'a frozen drain': inClot({ ...clot, drain: { is: 'frozen', on: 'nothing' } }),
	// @ts-expect-error
	'a frozen clot that is fed': inClot({ ...clot, supply: open, clot: { is: 'frozen', cracked: false, on: 'nothing' } }),
	// @ts-expect-error
	'a soft clot that is cracked': inClot({ ...clot, supply: open, clot: { is: 'soft', cracked: true, on: 'nothing' } }),
	// @ts-expect-error
	'fewer than no lumps': inClot({ ...clot, lump: -1 }),
	// @ts-expect-error
	'a situation changed in place': (clot.lump = 0),
	// @ts-expect-error
	'scrap in the cell': cell.scrap,
	// @ts-expect-error
	'moss in the cell': cellRules.act(cell, { use: 'moss', on: 'ring' }),
	// @ts-expect-error
	'a ceiling to look at': cellRules.look(cell, 'ceiling'),
	// @ts-expect-error
	'cell rules on the clot': cellRules.act(clot, { use: 'torch', on: 'ring' }),
	// @ts-expect-error
	'tautness of the clot': taut(clot),
	// @ts-expect-error
	'a situation without asking whether the room ended': melted.now,
	// @ts-expect-error
	'a caption without an effect': say({ tried: 'Water on the thread', spent: null }),
	// @ts-expect-error
	'an unknown event': result({ event: 'explode', now: cell, said: { tried: '', effect: '', spent: null } }),
	// @ts-expect-error
	'one room with the words of another': new Game({ rules: clotRules, words: cellWords }, clot),
});

// @ts-expect-error
export const /** @type {Scene<ClotKind>['play']} */ half = { put: async () => {} };
/** @type {Cell['roots']} */
// @ts-expect-error
export const some = { top: 'whole' };
