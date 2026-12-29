import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import test from 'node:test';
import { namesIn } from '../js/lists.js';
import { ROOTS, heated, loose, pulling, soaked, taut, tied } from '../js/rooms.SPOILERS/cell/rules.js';
import { VEINS, fed, frozen, job, on } from '../js/rooms.SPOILERS/clot/rules.js';
import { uses } from '../js/solver.js';
import { after, everyMove, everySituation, games, inEveryRoom, isTestPiece, layouts, place } from './play.mjs';
import { scenarios } from './scenarios.SPOILERS.mjs';
/** @import { Cell } from '../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot } from '../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

const [cell] = layouts.cell;
const [clot] = layouts.clot;

const CHANGES_NOTHING = [
	'touch',
	'hit',
	'scrape',
	'strain',
	'tug',
	'thud',
	'scorch',
	'scorchClot',
	'shrinkFree',
	'cutTwitch',
	'cutHeal',
];

/** @param {Cell | Clot} now */
const lasting = (now) => ('rig' in now ? { ...now, rig: { ...now.rig, hot: false } } : now);
/** @param {Cell | Clot} now */
const realThing = (now) => ({ ...lasting(now), piece: 'any', scrap: 'any' });

/** @param {unknown} a @param {unknown} b @param {string} message */
const same = (a, b, message) => assert(isDeepStrictEqual(a, b), message);

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
function keepsPromises(game, start) {
	const { rules, words } = game;
	for (const { before, move, result } of everyMove(game, start)) {
		const at = `${move.use} on ${move.on}`;
		const { tried, effect, spent } = result.said;
		assert(tried && effect, `${at} says nothing`);
		const isSupply = typeof rules.stock(before, move.use) === 'number';
		const isTest = isTestPiece(move.on);
		if ('ending' in result) {
			assert(!isTest, `${at}: a test finished the room`);
			if (isSupply) assert(spent, `${at}: supply lost without telling the player`);
			continue;
		}
		const { event, now } = result;
		if (isTest) same(realThing(now), realThing(before), `${at}: a test changed the real thing`);
		if (CHANGES_NOTHING.includes(event)) same(lasting(now), lasting(before), `${at}: ${event} changed something`);
		for (const item of namesIn(words.items)) {
			const had = rules.stock(before, item);
			const has = rules.stock(now, item);
			if (had === has || typeof had !== 'number') continue;
			assert.equal(item, move.use, `${at}: wrong supply used`);
			assert.equal(had - Number(has), 1, `${at}: used more than one`);
			assert(spent, `${at}: supply lost without telling the player`);
		}
	}
}

test('every move in every situation keeps the promises made to the player', () => {
	inEveryRoom((game, [start]) => keepsPromises(game, start));
});

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
function losesNoSupplies(game, start) {
	const { rules, words } = game;
	const supplies = namesIn(words.items).filter((item) => typeof rules.stock(start, item) === 'number');
	/** @param {K['now']} now @param {K['spot']} spot */
	const lying = (now, spot) => {
		const back = rules.takeBack(now, spot);
		return back && 'take' in back && supplies.includes(back.take) ? back.take : null;
	};
	/** @param {K['now']} now */
	const owned = (now) => {
		const all = rules.spots(now).map((spot) => lying(now, spot));
		return supplies.map((item) => Number(rules.stock(now, item)) + all.filter((thing) => thing === item).length);
	};
	for (const { before, move, result } of everyMove(game, start)) {
		if ('ending' in result) continue;
		const { now, said } = result;
		const placed = lying(now, move.on) === move.use;
		const usedUp = said.spent && !placed ? (lying(before, move.on) ?? move.use) : null;
		const left = owned(before).map((count, i) => count - Number(supplies[i] === usedUp));
		same(owned(now), left, `${move.use} on ${move.on}: supplies appeared or vanished`);
	}
	for (const now of everySituation(game, start)) {
		for (const from of rules.spots(now)) {
			const take = lying(now, from);
			if (!take) continue;
			const result = rules.act(now, { take, from });
			assert('now' in result);
			same(owned(result.now), owned(now), `${take} from ${from}: supplies appeared or vanished`);
		}
	}
}

test('a supply is in the tray, lying where it was put, or used up, and the player was told', () => {
	inEveryRoom((game, [start]) => losesNoSupplies(game, start));
});

test('you can point at exactly the things that are there', () => {
	for (const now of everySituation(games.cell, cell)) {
		const here = games.cell.rules.spots(now);
		const { ring, hook, cleat } = tied(now);
		assert.equal(here.includes('sack'), now.rig.sack !== 'tray');
		assert.equal(here.includes('end'), now.rig.sack === 'tray' && hook && !cleat);
		assert.equal(here.includes('thread'), ring && (hook || cleat));
		for (const spot of /** @type {const} */ (['ring', 'hook', 'cleat', 'chip', ...ROOTS])) assert(here.includes(spot));
		assert.equal(new Set(here).size, here.length);
	}
	for (const now of everySituation(games.clot, clot)) {
		assert.deepEqual([...games.clot.rules.spots(now)].sort(), ['clot', 'scrap', ...VEINS].sort());
	}
});

test('what the cell shows about the door always agrees with what the player has set up', () => {
	for (const now of everySituation(games.cell, cell)) {
		const { ring, hook, cleat } = tied(now);
		const weight = now.rig.sack === 'hanging wet';
		assert.equal(pulling(now), weight);
		assert.equal(taut(now), !loose(now) && (weight || heated(now)));
		if (weight) assert(ring && hook && soaked(now), 'a weight needs a line to the door');
		if (heated(now)) assert(ring && (cleat || weight), 'the thread pulls with a free end');
		if (now.rig.sack.startsWith('hanging')) assert(hook && !cleat, 'the sack hangs from nothing');
	}
});

test('what the clot shows about its veins always agrees with what the player has done to them', () => {
	for (const now of everySituation(games.clot, clot)) {
		for (const vein of VEINS) if (frozen(now, vein)) assert.equal(job(now, vein), 'supply');
		assert.equal(fed(now), !frozen(now, now.jobs.supply) && on(now, now.jobs.supply) !== 'moss');
		if (frozen(now, 'clot')) assert(!fed(now), 'the clot stays frozen although it is fed');
	}
});

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
function takesBack(game, start) {
	const { rules } = game;
	let checked = 0;
	for (const { before, move, result } of everyMove(game, start)) {
		if ('ending' in result) continue;
		const { event, now } = result;
		const spot = event === 'hang' ? rules.spots(now).find((s) => s === 'sack') : move.on;
		assert(spot);
		const untied = event === 'tie' && rules.takeBack(before, spot) !== null;
		if (untied || !['put', 'hang', 'tie'].includes(event)) continue;

		const back = rules.takeBack(now, spot);
		assert(back, `can't take back ${move.use} from ${spot}`);
		assert.equal('take' in back ? back.take : back.use, move.use);
		checked++;
		const undone = rules.act(now, back);
		assert('now' in undone && undone.said.tried && undone.said.effect);
		assert.equal(undone.event, event === 'tie' ? 'tie' : 'take');
		const tookSackDown = 'rig' in before && move.use === 'thread' && before.rig.sack === 'hanging dry';
		if (!tookSackDown || spot === 'ring') {
			same(lasting(undone.now), lasting(before), `taking back ${move.use} left a trace`);
		}
	}
	assert(checked, `nothing was placed in ${game.words.title}`);
}

test('anything placed can be taken back, and nothing else can', () => {
	inEveryRoom((game, [start]) => takesBack(game, start));

	/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {string} moves @param {string[]} spots */
	const nothing = (game, start, moves, ...spots) => {
		const now = after(game, start, moves);
		const known = namesIn(game.words.spots);
		for (const name of spots) {
			const spot = place(start, name);
			assert(known.includes(spot));
			assert.equal(game.rules.takeBack(now, spot), null, `took back ${name} after ${moves}`);
		}
	};
	nothing(games.cell, cell, '', 'ring', 'hook', 'cleat', 'sack', 'chip', 'HOLDING');
	nothing(games.cell, cell, 'paste>HOLDING', 'HOLDING');
	nothing(games.cell, cell, 'paste>chip', 'chip');
	nothing(games.cell, cell, 'thread>ring thread>hook sack>end water>sack', 'sack');
	nothing(games.clot, clot, '', 'clot', 'scrap', ...VEINS);
	nothing(games.clot, clot, 'moss>DRAIN', 'DRAIN');
	nothing(games.clot, clot, 'lump>scrap', 'scrap');
	for (const vein of VEINS) nothing(games.clot, clot, `lump>${vein}`, 'scrap');
});

test('moves the player cannot make are refused', () => {
	/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {readonly (readonly [string, object])[]} rows */
	const refuses = (game, start, rows) => {
		const { rules, words } = game;
		for (const [moves, facts] of rows) {
			if ('ending' in facts) continue;
			const now = after(game, start, moves);
			const possible = uses(game, now);
			for (const use of namesIn(words.items)) {
				for (const spot of namesIn(words.spots)) {
					const canUse = possible.some((p) => p.use === use && p.on === spot);
					const back = rules.takeBack(now, spot);
					const canTake = back !== null && 'take' in back && back.take === use;
					const at = `${use} and ${spot} after ${moves}`;
					const tryUse = () => rules.act(now, { use, on: spot });
					const tryTake = () => rules.act(now, { take: use, from: spot });
					if (canUse) assert(tryUse().said, at);
					else assert.throws(tryUse, /impossible move/, at);
					if (canTake) assert(tryTake().said, at);
					else assert.throws(tryTake, /impossible move/, at);
				}
			}
		}
	};
	inEveryRoom((game, [start], name) => refuses(game, start, scenarios[name]));
});
