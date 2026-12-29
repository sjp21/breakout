// Checks that the room on screen always shows the situation in the rules, for every kind of move.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { namesIn } from '../../js/lists.js';
import { earlyAndLateMoves, games, layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Kinds, RoomName } from '../../js/rooms.SPOILERS/rooms.js' */

// What the player can't see until they try something, and what the tray shows instead of the room.
/** @type {{ readonly [N in RoomName]: readonly (keyof Kinds[N]['now'])[] }} */
const UNSEEN = { cell: ['holding', 'water'], clot: ['jobs', 'lump', 'clay', 'moss'] };

/** @template {RoomName} N @param {N} room */
const casesIn = (room) => earlyAndLateMoves(games[room], layouts[room][0]);

describe('the room shows the situation', { concurrency: true }, () => {
	for (const room of namesIn(games))
		test(room, async () => {
			const { words } = games[room];
			const cases = casesIn(room);
			/** @type {readonly string[]} */
			const unseen = UNSEEN[room];
			for (const name of Object.keys({ ...words.items, ...words.spots }))
				assert(
					cases.some(({ move }) => move.use === name || move.on === name),
					`no move with ${name}`,
				);
			const { page, errors, close } = await open();
			try {
				const wrong = await page.evaluate(
					async ({ room, cases, unseen }) => {
						const { picture, differences, same, describe, settle, show: visit } = await import('/test/page/picture.js'),
							{ stage } = game,
							/** @type {string[]} */ wrong = [],
							seen = new Map(),
							loaded = new Map();
						/** @param {typeof cases[number]['before']} now */
						const show = async (now) => {
							await visit(room, now);
							return picture(stage);
						};
						/** @param {object} now @param {string[]} [apartFrom] */
						const looks = (now, apartFrom = []) =>
							JSON.stringify(
								Object.entries(now)
									.filter(([k]) => !unseen.includes(k))
									.sort(),
								(key, value) => (apartFrom.includes(key) ? undefined : value),
							);
						const looksWithoutHeat = (/** @type {object} */ now) => looks(now, ['hot']);
						for (const {
							kind,
							before,
							move: { use, on },
							result,
						} of cases) {
							/** @param {string} why @param {Parameters<typeof describe>[0]} things */
							const fail = (why, things) => wrong.push(`${kind}: ${why}: ${describe(things).slice(0, 4).join('; ')}`);
							const start = await show(before),
								at = stage.at(on),
								move = game.use(use, on);
							seen.set(looks(before), start);
							await finish();
							await move;
							if ('ending' in result) continue;
							await settle();
							const after = result.now,
								played = await picture(stage),
								changed = differences(start, played);
							if (
								looksWithoutHeat(before) !== looksWithoutHeat(after) &&
								!changed.some((t) => t.box && t.box.distanceToPoint(at) < 0.7)
							)
								fail('nothing changed where the player pointed', changed);
							tap('undo');
							await settle();
							const undone = differences(start, await picture(stage));
							if (undone.length) fail('undo leaves something behind', undone);
							const key = JSON.stringify(after),
								fresh = loaded.get(key) ?? (await show(after)),
								extra = differences(played, fresh);
							if (extra.length) fail('playing the move and loading a saved game look different', extra);
							loaded.set(key, fresh);
							seen.set(looks(after), fresh);
						}
						const all = [...seen];
						for (let i = 0; i < all.length; i++)
							for (let j = 0; j < i; j++)
								if (same(all[i][1], all[j][1])) wrong.push(`these look the same: ${all[i][0]} and ${all[j][0]}`);
						return wrong;
					},
					{ room, cases, unseen },
				);
				assert.deepEqual(wrong, []);
				assert.deepEqual(errors, []);
			} finally {
				await close();
			}
		});
});
