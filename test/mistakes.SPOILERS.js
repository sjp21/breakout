import { Game } from '../js/game.js';
import { rules as cellRules, taut } from '../js/rooms.SPOILERS/cell/rules.js';
import { words as cellWords } from '../js/rooms.SPOILERS/cell/words.js';
import { rules as clotRules } from '../js/rooms.SPOILERS/clot/rules.js';
import { words as clotWords } from '../js/rooms.SPOILERS/clot/words.js';
/** @import { Result, RoomHands, Said, Scene, StageSet, Stock } from '../js/room.ts' */
/** @import { Cell, CellKind, Rig, RootCondition } from '../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot, ClotKind, Jobs } from '../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Stage } from '../js/stage.js' */

const [cell] = cellRules.starts;
const [clot] = clotRules.starts;
const melt = /** @type {const} */ ({ use: 'torch', on: 'clot' });
const melted = clotRules.act(clot, melt);
const clotGame = { rules: clotRules, words: clotWords };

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
/** @param {Stock} stock */
const stock = (stock) => stock;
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
	'fewer than none left': stock(-1),
	// @ts-expect-error
	'what is left worked out by a sum that can go wrong': stock(clot.lump - 1),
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
	// @ts-expect-error
	'a move with a result from outside the game': new Game(clotGame, clot).make({ move: melt, result: melted }),
});

/** @param {StageSet} set @param {RoomHands<CellKind>} hands */
export const mistakesInAScene = (set, hands) => ({
	// @ts-expect-error
	'a room that moves the clock': set.motion.frame(1),
	// @ts-expect-error
	'a room that stops what others move': (set.motion.springs.length = 0),
	// @ts-expect-error
	'a room that gives a spring another strength for good': (set.motion.spring(0, 1, 1).stiffness = 5),
	// @ts-expect-error
	'a room that empties the air': (set.air.dust.particles.length = 0),
	// @ts-expect-error
	'a room that makes wind while the way out is shut': (set.air.windy = true),
	// @ts-expect-error
	'a room that turns the light beyond the way out up by itself': (set.cave.beyond.intensity = 60),
	// @ts-expect-error
	'a room that moves the camera': set.view.camera.position.set(0, 0, 0),
	// @ts-expect-error
	'a room that lights the torch without holding it': set.flame.stop(),
	// @ts-expect-error
	'a room that moves the traveler': set.traveler.object.position.set(0, 0, 0),
	// @ts-expect-error
	'a room that changes the stone around it': set.cave.object,
	// @ts-expect-error
	'a room that takes the cave away': set.world.clear(),
	// @ts-expect-error
	'a room that takes the cave away after adding to it': set.world.add().clear(),
	// @ts-expect-error
	'a room that throws away the item in the hand': hands.object.removeFromParent(),
	// @ts-expect-error
	'a room that brings the hands in itself': hands.reach(),
	// @ts-expect-error
	'a room that puts the hands away itself': hands.end(),
});

/** @param {Stage} stage */
export const mistakesOnThePage = (stage) => ({
	// @ts-expect-error
	'a page that moves the clock': (stage.time = 0),
	// @ts-expect-error
	'a page that stops the drawing': (stage.drawing = false),
	// @ts-expect-error
	'a page that reaches into the room': stage.set,
});

// @ts-expect-error
export const /** @type {Scene<ClotKind>['play']} */ half = { put: async () => {} };
/** @type {Cell['roots']} */
// @ts-expect-error
export const some = { top: 'whole' };
