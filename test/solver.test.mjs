import assert from 'node:assert/strict';
import test from 'node:test';
import { solve, uses, winnable } from '../js/solver.js';
import { everySituation, games, layouts, play, someLayouts } from './play.mjs';
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

/** @template {AnyKind} K @param {Playable<K>} game @param {readonly K['now'][]} starts */
function canBeWon(game, starts) {
	for (const start of starts) {
		const { wins, best } = solve(game, start);
		const kits = new Set(wins.map((path) => [...new Set(path.map((move) => move.use))].sort().join()));
		assert(best && best.length >= 3, 'too short to be a puzzle');
		assert(kits.size > 1, 'only one way to win');
		assert(
			wins.every((win) => win.length >= best.length),
			'there is a shorter way than the best',
		);
		for (const path of wins.slice(0, 20)) {
			const last = play(game, start, path.map((move) => `${move.use}>${move.on}`).join(' '));
			assert('ending' in last, 'a way out that leads nowhere');
		}
		assert(winnable(game, start));
	}
}

test('every layout can be won, in more than one way, and the solver sees when it cannot', () => {
	canBeWon(games.cell, someLayouts.cell);
	canBeWon(games.clot, someLayouts.clot);
	const stuck = { ...layouts.clot[0], lump: /** @type {const} */ (0), moss: /** @type {const} */ (0) };
	assert.equal(solve(games.clot, stuck).wins.length, 0);
	assert.equal(solve(games.clot, stuck).best, undefined);
	assert.equal(winnable(games.clot, stuck), false);
});

test('the player can use what is left, on every spot that is there', () => {
	const { rules } = games.clot;
	const now = { ...layouts.clot[0], lump: /** @type {const} */ (0) };
	const items = ['clay', 'moss', 'torch', 'wrench'];
	assert.deepEqual(
		uses(games.clot, now),
		items.flatMap((use) => rules.spots(now).map((on) => ({ use, on }))),
	);
});

test('the solver looks at every situation there is, once', () => {
	const [start] = layouts.clot;
	assert.equal(solve(games.clot, start).states, everySituation(games.clot, start).length);
});
