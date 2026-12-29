import assert from 'node:assert/strict';
import { test } from 'node:test';
import { namesIn } from '../../js/lists.js';
import { layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Kinds, RoomName } from '../../js/rooms.SPOILERS/rooms.js' */

const LIMITS = { calls: 200, triangles: 280_000, programs: 38, kilobytes: 930 };

/** @param {string} who @param {keyof typeof LIMITS} what @param {number} needed */
const staysWithin = (who, what, needed) =>
	assert(
		needed <= LIMITS[what],
		`${who} needs ${Math.round(needed)} ${what}, the limit is ${LIMITS[what]}. Make it lighter: raising a limit is a decision, not a fix`,
	);

/** @type {{ readonly [N in RoomName]: readonly [Kinds[N]['item'], Kinds[N]['spot']][] }} */
const MOVES = {
	cell: [
		['thread', 'ring'],
		['paste', 'chip'],
		['wrench', 'ring'],
		['torch', 'chip'],
	],
	clot: [
		['clay', 'scrap'],
		['wrench', 'scrap'],
		['lump', 'scrap'],
		['torch', 'scrap'],
	],
};
const VISITS = namesIn(MOVES).map((room) => ({ room, now: layouts[room][0], moves: MOVES[room] }));

test('drawing and loading stay within the limits, and playing on never piles up memory', async () => {
	const { page, sent, errors, close } = await open({ viewport: { width: 450, height: 320 } });
	try {
		const kilobytes = [...sent.values()].reduce((a, b) => a + b, 0) / 1000;
		staysWithin('the game', 'kilobytes', kilobytes);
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
				staysWithin(`the ${r.room}`, what, r[what]);
		const again = rounds.slice(VISITS.length, 2 * VISITS.length);
		const later = rounds.slice(2 * VISITS.length);
		for (const what of /** @type {const} */ (['geometries', 'textures']))
			assert.deepEqual(
				later.map((r) => r[what]),
				again.map((r) => r[what]),
				`${what} pile up when the game is played again`,
			);
		assert.deepEqual(errors, []);
	} finally {
		await close();
	}
});
