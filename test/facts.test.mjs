import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { namesIn, pick } from '../js/lists.js';
import { heated, loose, soaked, tied } from '../js/rooms.SPOILERS/cell/rules.js';
import { VEINS, fed, frozen, job, on } from '../js/rooms.SPOILERS/clot/rules.js';
import { after, playEveryMove, games, inEveryRoom, layouts, place, play, someLayouts } from './play.mjs';
import { scenarios } from './scenarios.SPOILERS.mjs';
/** @import { Cell } from '../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot } from '../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Kinds, RoomName } from '../js/rooms.SPOILERS/rooms.js' */
/** @import { Playable } from '../js/solver.js' */
/** @import { AnyKind } from './play.mjs' */

/** @typedef {[moves: string, facts: { readonly [fact: string]: unknown }]} Row */

/** @template Now @typedef {Record<string, (now: Now, spot: string) => unknown>} Readers */
/** @type {Readers<Cell>} */
const IN_CELL = {
	ring: (now) => tied(now).ring,
	hook: (now) => tied(now).hook,
	cleat: (now) => tied(now).cleat,
	sack: (now) => now.rig.sack,
	wet: soaked,
	hot: heated,
	loose,
	paste: (now) => games.cell.rules.stock(now, 'paste'),
	water: (now) => games.cell.rules.stock(now, 'water'),
	piece: (now) => now.piece,
	root: (now, spot) => Object.entries(now.roots).find(([root]) => root === spot)?.[1],
};
/** @type {Readers<Clot>} */
const IN_CLOT = {
	fed,
	frozen: (now) => frozen(now, 'clot'),
	cracked: (now) => now.clot.is === 'frozen' && now.clot.cracked,
	frozenVein: (now) => {
		const veins = VEINS.filter((vein) => frozen(now, vein)).join();
		return veins === now.jobs.supply ? 'SUPPLY' : veins || 'none';
	},
	scrap: (now) => now.scrap,
	lump: (now) => games.clot.rules.stock(now, 'lump'),
	clay: (now) => games.clot.rules.stock(now, 'clay'),
	moss: (now) => games.clot.rules.stock(now, 'moss'),
	on: (now, spot) => (spot === 'clot' || VEINS.includes(spot) ? on(now, spot) : 'no such place'),
};

/** @type {{ readonly [N in RoomName]: Readers<Kinds[N]['now']> }} */
const READERS = { cell: IN_CELL, clot: IN_CLOT };

/**
 * @template {AnyKind} K @param {Playable<K>} game @param {readonly K['now'][]} starts @param {readonly Row[]} rows
 * @param {Readers<K['now']>} readers
 */
function check(game, starts, rows, readers) {
	for (const start of starts) {
		for (const [index, [moves, { ending = 'none', ...facts }]] of rows.entries()) {
			const row = `${game.words.title}, row ${index + 1}`;
			const last = play(game, start, moves);
			assert.equal('ending' in last ? last.ending : 'none', ending, `${row}, ending`);
			if ('ending' in last) continue;
			for (const [fact, want] of Object.entries(facts)) {
				const [reader, spot] = fact.split('.');
				assert.equal(readers[reader](last.now, spot ? place(start, spot) : ''), want, `${row}, ${fact}`);
			}
		}
	}
}

inEveryRoom((game, starts, name) =>
	test(`${name}: every move does what it should, in every layout`, () =>
		check(game, starts, scenarios[name], READERS[name])),
);

test('each vein has one job, and each job one vein, in every layout', () => {
	for (const now of layouts.clot) {
		const names = { supply: 'SUPPLY', drain: 'DRAIN', flutter: 'FLUTTER' };
		for (const vein of VEINS) assert.equal(place(now, names[job(now, vein)]), vein);
	}
});

test('no move changes the situation it starts from, in any layout', () => {
	/** @template {AnyKind} K @param {Playable<K>} game @param {readonly K['now'][]} starts */
	const playAll = (game, starts) => {
		for (const start of starts) {
			for (const { before } of playEveryMove(game, start)) assert(Object.isFrozen(before));
		}
	};
	inEveryRoom(playAll, someLayouts);
});

test('supplies run out, tools do not', () => {
	/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start */
	const stocks = ({ rules, words }, start) => namesIn(words.items).map((item) => [item, rules.stock(start, item)]);
	const [cell] = layouts.cell;
	const [clot] = layouts.clot;
	const tools = { torch: 'ready', wrench: 'ready' };
	assert.deepEqual(Object.fromEntries(stocks(games.cell, cell)), {
		thread: 'ready',
		sack: 'ready',
		paste: 2,
		water: 2,
		...tools,
	});
	assert.deepEqual(Object.fromEntries(stocks(games.clot, clot)), { lump: 2, clay: 1, moss: 1, ...tools });

	const { rules } = games.cell;
	const spent = after(games.cell, cell, 'paste>HOLDING paste>OTHER water>ring water>ring');
	assert.equal(rules.stock(spent, 'paste'), 0);
	assert.throws(() => rules.act(spent, { use: 'paste', on: 'ring' }), /impossible/);
	assert.throws(() => rules.act(spent, { use: 'water', on: 'ring' }), /impossible/);
	for (const item of /** @type {const} */ (['lump', 'clay', 'moss'])) {
		assert.throws(() => games.clot.rules.act({ ...clot, [item]: 0 }, { use: item, on: 'clot' }), /impossible/);
	}
	assert.equal(rules.stock(after(games.cell, cell, 'thread>hook sack>end'), 'sack'), 'in use');
});

test('the shuffle deals every layout, each as often, and always the same supplies', () => {
	/** @template {AnyKind} K @param {Playable<K>} game @param {readonly K['now'][]} all */
	const dealsAll = ({ rules }, all) => {
		const throws = Array.from({ length: 60 * all.length }, (_, i) => (i + 0.5) / (60 * all.length));
		const dealt = throws.map((dice) => pick(rules.starts, () => dice));
		for (const layout of all)
			assert.equal(dealt.filter((now) => isDeepStrictEqual(now, layout)).length, 60, 'some layouts come up more often');
	};
	inEveryRoom(dealsAll);
});

// Every word the player can read, written out for review. After changing words on purpose: npm run words
/** @template {AnyKind} K @param {string} room @param {Playable<K>} game @param {K['now']} start @param {readonly Row[]} rows */
function transcript(room, game, start, rows) {
	const { rules } = game;
	/** @param {K['now']} now */
	const situation = (now) => [
		...rules.spots(now).flatMap((spot) => {
			const words = rules.look(now, spot);
			return words === rules.look(start, spot) ? [] : `  look ${spot}: ${words}`;
		}),
		...rules.hint(now).map((hint, level) => `  hint ${level + 1}: ${hint}`),
	];
	return [
		`## ${room}: start`,
		...situation(start),
		...rows.flatMap(([moves]) => {
			const result = play(game, start, moves);
			const { tried, effect, spent } = result.said;
			const told = `${tried}. ${effect}${spent ? ` [${spent}]` : ''}`;
			return [`## ${room}: ${moves}`, told, ...('now' in result ? situation(result.now) : [])];
		}),
	];
}

test('captions, looks and hints read as reviewed', () => {
	const file = new URL('./transcript.SPOILERS.txt', import.meta.url);
	/** @type {string[]} */
	const lines = [];
	inEveryRoom((game, starts, name) =>
		lines.push(...transcript(name, game, starts[2 % starts.length], scenarios[name])),
	);
	const now = lines.join('\n') + '\n';
	if (process.env.UPDATE_WORDS) writeFileSync(file, now);
	assert.equal(now, readFileSync(file, 'utf8'), 'the words changed');
});
