import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../js/game.js';
import { solve, uses } from '../js/solver.js';
import { games, layouts } from './play.mjs';
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

/** @template {AnyKind} K @param {Playable<K>} room @param {K['now']} start */
function staysFinished(room, start) {
	const { best } = solve(room, start);
	assert(best);
	const game = new Game(room, start);
	for (const move of best) game.make(move);
	const [another] = uses(room, game.now);
	assert.throws(() => game.make(another), /already finished/);
	assert(game.isOver);
	assert.equal(game.log.length, best.length);
	const { progress } = game;
	assert(Game.resume(room, progress).isOver);
	assert.throws(() => Game.resume(room, { ...progress, moves: [...best, another] }), /already finished/);
}

test('no move can follow the one that finishes a room, also not in a saved game', () => {
	staysFinished(games.cell, layouts.cell[0]);
	staysFinished(games.clot, layouts.clot[0]);
});
