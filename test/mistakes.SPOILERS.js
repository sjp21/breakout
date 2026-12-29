// Mistakes the type check must catch. `npm run types` fails if one of these lines ever becomes correct. Nothing runs this file.
import { Game } from '../js/game.js';
import { rules as cellRules, taut } from '../js/rooms/cell/rules.js';
import { words as cellWords } from '../js/rooms/cell/words.js';
import { rules as clotRules } from '../js/rooms/clot/rules.js';
/** @import { Result, Said, Scene } from '../js/room.ts' */
/** @import { Cell, CellKind, Rig, RootCondition } from '../js/rooms/cell/cell.ts' */
/** @import { Clot, ClotKind, Jobs } from '../js/rooms/clot/clot.ts' */

const cell = cellRules.start(Math.random);
const clot = clotRules.start(Math.random);
const melted = clotRules.act(clot, { use: 'torch', on: 'clot' });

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

// Without these, the lines below could be refused for a wrong reason.
export const right = () => [
	rig({ sack: 'tray', ring: true, hook: false, cleat: false, hot: false }),
	jobs({ supply: 'vc', drain: 'vl', flutter: 'vr' }),
	inClot({ ...clot, supply: { is: 'open', on: 'nothing' }, clot: { is: 'soft', on: 'nothing' } }),
	inClot({ ...clot, supply: { is: 'frozen', on: 'nothing' }, clot: { is: 'frozen', cracked: true, on: 'nothing' } }),
	cellRules.act(cell, { use: 'torch', on: 'ring' }),
];

export const mistakes = () => [
	// @ts-expect-error the sack can't be wet in the tray
	rig({ sack: 'tray', ring: true, hook: false, cleat: false, hot: false, wet: true }),
	// @ts-expect-error a hanging sack leaves no free end for the cleat
	rig({ sack: 'hanging dry', ring: true, cleat: true }),
	// @ts-expect-error the thread can't pull without being tied at both ends
	rig({ sack: 'tray', ring: false, hook: false, cleat: true, hot: true }),
	// @ts-expect-error the sack is never half full
	rig({ sack: 'half', ring: true }),
	// @ts-expect-error a root has one condition at a time
	root(['coated', 'cut']),
	// @ts-expect-error two veins can't share a job
	jobs({ supply: 'vc', drain: 'vc', flutter: 'vr' }),
	// @ts-expect-error only the supply can stay frozen
	inClot({ ...clot, drain: { is: 'frozen', on: 'nothing' } }),
	// @ts-expect-error the clot can't stay frozen while the supply is open
	inClot({ ...clot, supply: { is: 'open', on: 'nothing' }, clot: { is: 'frozen', cracked: false, on: 'nothing' } }),
	// @ts-expect-error only something frozen can be cracked
	inClot({ ...clot, supply: { is: 'open', on: 'nothing' }, clot: { is: 'soft', cracked: true, on: 'nothing' } }),
	// @ts-expect-error supplies can't go below zero
	inClot({ ...clot, lump: -1 }),
	// @ts-expect-error the rules can't change a situation in place
	(clot.lump = 0),
	// @ts-expect-error a thing from the other room
	cell.scrap,
	// @ts-expect-error a thing from the other room can't be used here
	cellRules.act(cell, { use: 'moss', on: 'ring' }),
	// @ts-expect-error there is no such spot
	cellRules.look(cell, 'ceiling'),
	// @ts-expect-error one room can't be given another room's situation
	cellRules.act(clot, { use: 'torch', on: 'ring' }),
	// @ts-expect-error only the cell has roots
	taut(clot),
	// @ts-expect-error a finished room has no situation to go on with
	melted.now,
	// @ts-expect-error a move must tell the player what it did
	say({ tried: 'Water on the thread', spent: null }),
	// @ts-expect-error there is no such event
	result({ event: 'explode', now: cell, said: { tried: '', effect: '', spent: null } }),
	// @ts-expect-error one room's words don't fit another room's rules
	new Game({ rules: clotRules, words: cellWords }, clot),
];

// @ts-expect-error every event needs an animation
export const /** @type {Scene<ClotKind>['play']} */ half = { put: async () => {} };
/** @type {Cell['roots']} */
// @ts-expect-error every root has a condition
export const some = { top: 'whole' };
