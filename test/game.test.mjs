import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../js/game.js';
import { uses, winnable } from '../js/solver.js';
import { everyMove, games, inEveryRoom, layouts, shortestWayOut, someLayouts } from './play.mjs';
/** @import { Clot } from '../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

const [cell] = layouts.cell;
const [clot] = layouts.clot;
const pour = { use: 'water', on: 'ring' };

/** @template {AnyKind} K @param {Playable<K>} room @param {K['now']} start */
function savedAfterAnyMove(room, start) {
	const game = new Game(room, start);
	for (const move of shortestWayOut(room, start)) {
		game.askHint();
		const { progress, now, log, hints } = game;
		const opened = Game.resume(room, JSON.parse(JSON.stringify(progress)));
		assert(opened);
		assert.deepEqual([opened.progress, opened.now, opened.log, opened.hints], [progress, now, log, hints]);
		game.make(move);
	}
	assert(game.isOver);
	assert.equal(Game.resume(room, game.progress), null, 'a finished game is opened again');
}

test('a saved game opens as it was, from every layout and after every move', () => {
	inEveryRoom((room, starts) => starts.forEach((start) => savedAfterAnyMove(room, start)), someLayouts);
});

/** @param {object} progress */
const writtenBackwards = (progress) =>
	JSON.parse(JSON.stringify(progress), (_, part) =>
		typeof part === 'object' && !Array.isArray(part) ? Object.fromEntries(Object.entries(part).reverse()) : part,
	);

test('a saved game still opens when a newer version of the game lists the same facts in another order', () => {
	inEveryRoom((room, [start]) => {
		const game = new Game(room, start);
		game.make(shortestWayOut(room, start)[0]);
		const save = writtenBackwards(game.progress);
		assert.notEqual(JSON.stringify(save), JSON.stringify(game.progress));
		assert.deepEqual(Game.resume(room, save)?.progress, game.progress);
	});
});

test('a saved game opens after something was taken back', () => {
	const { rules } = games.clot;
	const taken = uses(games.clot, clot).flatMap((move) => {
		const result = rules.act(clot, move);
		const back = 'now' in result ? rules.takeBack(result.now, move.on) : null;
		return back && 'take' in back ? [[move, back]] : [];
	});
	assert(taken.length, 'nothing can be taken back');
	for (const moves of taken) {
		const game = new Game(games.clot, clot);
		for (const move of moves) game.make(move);
		assert.deepEqual(Game.resume(games.clot, game.progress)?.now, game.now);
	}
});

test('hints start over when there is something new to say, and only then', () => {
	const topic = (/** @type {Clot} */ now) => games.clot.rules.hint(now)[0];
	const moves = everyMove(games.clot, clot).filter(({ before }) => before === clot);
	for (const isNew of [true, false]) {
		const next = moves.find(({ result }) => 'now' in result && (topic(result.now) !== topic(clot)) === isNew);
		assert(next);
		const game = new Game(games.clot, clot);
		game.askHint();
		game.make(next.move);
		assert.equal(game.hints.length, isNew ? 0 : 1);
	}
});

test('there are three hints, and then no more', () => {
	const game = new Game(games.cell, cell);
	for (const shown of [1, 2, 3]) {
		assert(game.hasMoreHints);
		game.askHint();
		assert.equal(game.hints.length, shown);
	}
	assert(!game.hasMoreHints);
	game.askHint();
	assert.equal(game.hints.length, 3);
	assert.equal(game.hintsAsked, 3);
	assert(Game.resume(games.cell, game.progress), 'the saved game no longer opens');
});

test('undoing a move takes back the hints asked for since', () => {
	const game = new Game(games.cell, cell);
	const [first] = uses(games.cell, cell);
	game.make(first);
	game.askHint();
	assert.equal(game.hints.length, 1);
	game.undo();
	assert.deepEqual(game.hints, []);
	assert.equal(game.hintsAsked, 1);
});

test('a saved game that no player could have reached is not opened', () => {
	const good = { start: cell, moves: [pour], hintsAsked: 2, hintsShown: 1 };
	assert(Game.resume(games.cell, good));
	for (const [what, damage] of Object.entries({
		'a root that does not exist': { start: { ...cell, holding: 'door' } },
		'a root in an unknown condition': { start: { ...cell, roots: { ...cell.roots, top: 'gone' } } },
		'more water than there is': { start: { ...cell, water: 999 } },
		'a fact the room does not know': { start: { ...cell, ceiling: 'whole' } },
		'a layout of another room': { start: clot },
		'no start': { start: undefined },
		'no moves': { moves: undefined },
		'no move at all': { moves: [null] },
		'more pours than there are': { moves: [pour, pour, pour] },
		'an item that does not exist': { moves: [{ use: 'toString', on: 'ring' }] },
		'a move after the way out': { moves: [...shortestWayOut(games.cell, cell), pour] },
		'fewer than no hints': { hintsAsked: -5 },
		'fewer hints shown than none': { hintsShown: -1 },
		'half a hint': { hintsShown: 0.5 },
		'more hints than were asked for': { hintsShown: 3 },
		'more hints than there are': { hintsAsked: 999, hintsShown: 999 },
	})) {
		assert.equal(Game.resume(games.cell, { ...good, ...damage }), null, what);
	}
	const jobs = { supply: 'vc', drain: 'vc', flutter: 'vc' };
	assert.equal(
		Game.resume(games.clot, { ...good, moves: [], start: { ...clot, jobs } }),
		null,
		'one vein with every job',
	);
});

/** @template {AnyKind} K @param {Playable<K>} room @param {K['now']} start */
function staysFinished(room, start) {
	const best = shortestWayOut(room, start);
	const game = new Game(room, start);
	for (const move of best) game.make(move);
	const [another] = uses(room, game.now);
	assert.throws(() => game.make(another), /already finished/);
	assert(game.isOver);
	assert(!game.isLost, 'a finished game counts as lost');
	assert.equal(game.log.length, best.length);
}

test('no move can follow the one that finishes a room', () => {
	inEveryRoom((room, [start]) => staysFinished(room, start));
});

test('a game is lost with the move that loses the last way out, until that move is undone', () => {
	const canWin = (/** @type {Clot} */ now) => winnable(games.clot, now);
	const fatal = everyMove(games.clot, clot).find(
		({ before, result }) => 'now' in result && canWin(before) && !canWin(result.now),
	);
	assert(fatal);
	const game = new Game(games.clot, fatal.before);
	assert(!game.isLost);
	game.make(fatal.move);
	assert(game.isLost);
	game.undo();
	assert(!game.isLost);
});
