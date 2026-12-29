import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import test from 'node:test';
import { namesIn } from '../js/lists.js';
import { ROOTS, heated, loose, pulling, soaked, taut, tied } from '../js/rooms.SPOILERS/cell/rules.js';
import { VEINS, fed, frozen, job, on } from '../js/rooms.SPOILERS/clot/rules.js';
import { uses } from '../js/solver.js';
import { after, everyMove, everySituation, games, inEveryRoom, layouts, place } from './play.mjs';
import { scenarios } from './scenarios.SPOILERS.mjs';
/** @import { Move } from '../js/room.ts' */
/** @import { Kinds, RoomName } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

const [cell] = layouts.cell;
const [clot] = layouts.clot;

/** @typedef {'places' | 'takes back' | 'frees' | 'changes' | 'leaves no trace' | 'only tests'} Effect */
/**
 * @template {AnyKind} K @typedef {{
 *   readonly testPiece: { readonly spot: K['spot'], readonly fact: keyof K['now'] } | null,
 *   readonly lasting: (now: K['now']) => object,
 *   readonly landsAt: { readonly [E in K['event']]?: K['spot'] },
 *   readonly takesDown: { readonly [S in K['spot']]?: K['spot'] },
 *   readonly effects: { readonly [E in K['event']]: Effect },
 * }} Promised
 */

/** @type {{ readonly [N in RoomName]: Promised<Kinds[N]> }} */
const PROMISED = {
	cell: {
		testPiece: { spot: 'chip', fact: 'piece' },
		lasting: (now) => ({ ...now, rig: { ...now.rig, hot: false } }),
		landsAt: { hang: 'sack' },
		takesDown: { cleat: 'sack' },
		effects: {
			tie: 'places',
			hang: 'places',
			take: 'takes back',
			dry: 'frees',
			drop: 'changes',
			paste: 'changes',
			pour: 'changes',
			soak: 'changes',
			cutOpen: 'changes',
			cutLoose: 'changes',
			touch: 'leaves no trace',
			strain: 'leaves no trace',
			cutHeal: 'leaves no trace',
			cutTwitch: 'leaves no trace',
			shrink: 'leaves no trace',
			shrinkFree: 'leaves no trace',
			tug: 'leaves no trace',
			scrape: 'leaves no trace',
			hit: 'leaves no trace',
			scorch: 'leaves no trace',
			chipPut: 'only tests',
			chipHeal: 'only tests',
			chipCutOpen: 'only tests',
			chipCrush: 'only tests',
			chipSplash: 'only tests',
			chipHit: 'only tests',
		},
	},
	clot: {
		testPiece: { spot: 'scrap', fact: 'scrap' },
		lasting: (now) => now,
		landsAt: {},
		takesDown: {},
		effects: {
			put: 'places',
			take: 'takes back',
			drinkClot: 'changes',
			drinkSupply: 'changes',
			drinkVein: 'changes',
			drinkDry: 'changes',
			freeze: 'changes',
			freezeThaw: 'changes',
			freezeSupply: 'changes',
			freezeVein: 'changes',
			freezeDry: 'changes',
			thaw: 'changes',
			thawVein: 'changes',
			boom: 'changes',
			crack: 'changes',
			touch: 'leaves no trace',
			scorchClot: 'leaves no trace',
			hit: 'leaves no trace',
			thud: 'leaves no trace',
			scrapPut: 'only tests',
			scrapFreeze: 'only tests',
			scrapScorch: 'only tests',
			scrapPop: 'only tests',
			scrapCrack: 'only tests',
			scrapHit: 'only tests',
			scrapDrink: 'only tests',
		},
	},
};

/** @param {unknown} a @param {unknown} b @param {string} message */
const same = (a, b, message) => assert(isDeepStrictEqual(a, b), message);

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {Promised<K>} promised */
function keepsPromises(game, start, { testPiece, lasting, effects }) {
	const { rules, words } = game;
	/** @param {K['now']} now */
	const realThing = (now) => ({ ...lasting(now), ...(testPiece && { [testPiece.fact]: 'any' }) });
	const changing = new Set(namesIn(effects).filter((event) => effects[event] === 'changes'));
	for (const { before, move, result } of everyMove(game, start)) {
		const at = `${move.use} on ${move.on}`;
		const { tried, effect, spent } = result.said;
		assert(tried && effect, `${at} says nothing`);
		const isSupply = typeof rules.stock(before, move.use) === 'number';
		const isTest = move.on === testPiece?.spot;
		if ('ending' in result) {
			assert(!isTest, `${at}: a test finished the room`);
			if (isSupply) assert(spent, `${at}: supply lost without telling the player`);
			continue;
		}
		const { event, now } = result;
		if (isTest) same(realThing(now), realThing(before), `${at}: a test changed the real thing`);
		assert.equal(effects[event] === 'only tests', isTest, `${at}: ${event} is not what the room says about it`);
		if (effects[event] === 'leaves no trace') same(lasting(now), lasting(before), `${at}: ${event} changed something`);
		if (!isDeepStrictEqual(lasting(now), lasting(before))) changing.delete(event);
		for (const item of namesIn(words.items)) {
			const had = rules.stock(before, item);
			const has = rules.stock(now, item);
			if (had === has || typeof had !== 'number') continue;
			assert.equal(item, move.use, `${at}: wrong supply used`);
			assert.equal(had - Number(has), 1, `${at}: used more than one`);
			assert(spent, `${at}: supply lost without telling the player`);
		}
	}
	assert.deepEqual([...changing], [], 'these should change something, but never do');
}

test('every move in every situation keeps the promises made to the player', () => {
	inEveryRoom((game, [start], name) => keepsPromises(game, start, PROMISED[name]));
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

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {Promised<K>} promised */
function takesBack(game, start, { lasting, landsAt, takesDown, effects }) {
	const { rules } = game;
	/** @param {Move<K>} move */
	const itemAndSpot = (move) => ('take' in move ? [move.take, move.from] : [move.use, move.on]);
	/** @param {K['now']} now */
	const offered = (now) =>
		rules.spots(now).flatMap((spot) => {
			const back = rules.takeBack(now, spot);
			if (!back) return [];
			const [item, from] = itemAndSpot(back);
			assert.equal(from, spot, `pointing at ${spot} offers something from ${from}`);
			return [{ item, spot, back }];
		});
	const neverOffered = new Set(namesIn(effects).filter((event) => ['places', 'frees'].includes(effects[event])));
	for (const { before, move, result } of everyMove(game, start)) {
		if ('ending' in result) continue;
		const { event, now } = result;
		const isTakingBack = isDeepStrictEqual(rules.takeBack(before, move.on), move);
		if (isTakingBack) continue;
		const at = `${move.use} on ${move.on}`;
		const [had, has] = [offered(before), offered(now)];
		const fresh = has.filter(({ spot }) => !had.some((thing) => thing.spot === spot));
		if (fresh.length) neverOffered.delete(event);
		if (effects[event] !== 'places') {
			const freed = effects[event] === 'frees' ? [move.on] : [];
			assert(
				fresh.every(({ spot }) => freed.includes(spot)),
				`${at}: something can be taken back that wasn't placed`,
			);
			continue;
		}

		assert.deepEqual(
			fresh.map(({ item, spot }) => ({ item, spot })),
			[{ item: move.use, spot: landsAt[event] ?? move.on }],
			`${at}: it can't be taken back`,
		);
		const [{ back }] = fresh;
		const undone = rules.act(now, back);
		assert('now' in undone && undone.said.tried && undone.said.effect);
		if ('take' in back) assert.equal(effects[undone.event], 'takes back');
		else assert.equal(undone.event, event);
		const lost = had.filter(({ spot }) => !has.some((thing) => thing.spot === spot));
		for (const { spot } of lost) assert.equal(spot, takesDown[move.on], `${at}: ${spot} came off`);
		if (!lost.length) same(lasting(undone.now), lasting(before), `taking back ${move.use} left a trace`);
	}
	assert.deepEqual([...neverOffered], [], `these never leave anything to take back in ${game.words.title}`);
}

test('anything placed can be taken back, and nothing else can', () => {
	inEveryRoom((game, [start], name) => takesBack(game, start, PROMISED[name]));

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
