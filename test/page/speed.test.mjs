// Keeps the game light. These numbers don't depend on the machine; tools/compare.mjs measures time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Kinds, RoomName } from '../../js/rooms.SPOILERS/rooms.js' */

// About a tenth above what the rooms cost on 2026-12-28. Raising a limit is a decision, not a fix.
const LIMITS = { calls: 200, triangles: 280_000, programs: 38, kilobytes: 930 };

/** @type {{ room: RoomName, now: Kinds[RoomName]['now'], moves: string[][] }[]} */
const VISITS = [
	{
		room: 'cell',
		now: layouts.cell[0],
		moves: [
			['thread', 'ring'],
			['paste', 'chip'],
			['wrench', 'ring'],
			['torch', 'chip'],
		],
	},
	{
		room: 'clot',
		now: layouts.clot[0],
		moves: [
			['clay', 'scrap'],
			['wrench', 'scrap'],
			['lump', 'scrap'],
			['torch', 'scrap'],
		],
	},
];

test('drawing and loading stay within the limits, and playing on never piles up memory', async () => {
	const { page, sent, errors, close } = await open({ viewport: { width: 450, height: 320 } });
	try {
		const kilobytes = [...sent.values()].reduce((a, b) => a + b, 0) / 1000;
		assert(kilobytes < LIMITS.kilobytes, `the game loads ${Math.round(kilobytes)} kB`);
		const rounds = await page.evaluate(async (visits) => {
			const { cost } = await import('/test/page/cost.js'),
				rounds = [];
			const play = async (/** @type {string} */ item, /** @type {string} */ spot) => {
				const move = game.use(item, spot);
				await run(0.6);
				await cost(game.stage);
				await finish();
				await move;
				await cost(game.stage);
			};
			for (let i = 0; i < 3; i++)
				for (const { room, now, moves } of visits) {
					game.begin(room, structuredClone(now));
					for (const [item, spot] of moves) await play(item, spot);
					await run(8);
					rounds.push({ room, ...(await cost(game.stage)) });
				}
			return rounds;
		}, VISITS);
		for (const r of rounds)
			for (const what of /** @type {const} */ (['calls', 'triangles', 'programs']))
				assert(r[what] <= LIMITS[what], `the ${r.room} needs ${r[what]} ${what}, the limit is ${LIMITS[what]}`);
		const [, , cell, clot, laterCell, laterClot] = rounds;
		for (const what of /** @type {const} */ (['geometries', 'textures']))
			assert.deepEqual(
				[laterCell[what], laterClot[what]],
				[cell[what], clot[what]],
				`${what} pile up when the game is played again`,
			);
		assert.deepEqual(errors, []);
	} finally {
		await close();
	}
});
