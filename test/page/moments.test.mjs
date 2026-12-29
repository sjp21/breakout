// Checks what the player sees at one moment: while a move plays, right after loading, and after a room ends.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { after as situationAfter, everyMove, games, layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Playable } from '../../js/solver.js' */
/** @import { AnyKind } from '../play.mjs' */

/** @type {Awaited<ReturnType<typeof open>>} */ let game;
before(async () => {
	game = await open();
});
after(() => game.close());

const [cell] = layouts.cell;
const [clot] = layouts.clot;

/** @template {AnyKind} K @param {Playable<K>} game @param {K['now']} start @param {K['ending']} ending */
function lastMove(game, start, ending) {
	const move = everyMove(game, start).find(({ result }) => 'ending' in result && result.ending === ending);
	assert(move, `nothing ends with ${ending}`);
	return { now: move.before, item: move.move.use, spot: move.move.on };
}
const wayOutOfCell = lastMove(games.cell, cell, 'plug');
const shattering = lastMove(games.clot, clot, 'shatter');

test('a loaded game looks finished from its first moment', async () => {
	const busyCell = situationAfter(games.cell, cell, 'thread>ring thread>hook sack>end paste>OTHER');
	const busyClot = situationAfter(games.clot, clot, 'moss>SUPPLY clay>FLUTTER lump>clot');
	const moving = await game.page.evaluate(async ([busyCell, busyClot]) => {
		const { describe, differences, picture, pose, room, settle } = await import('/test/page/picture.js');
		const { stage } = window.game;
		/** @type {Record<string, string[]>} */
		const moving = {};
		for (const [name, begin] of Object.entries({
			cell: () => window.game.begin('cell', busyCell),
			clot: () => window.game.begin('clot', busyClot),
		})) {
			begin();
			await pose(stage);
			const first = room(stage);
			await settle();
			moving[name] = describe(differences(first, await picture(stage)));
		}
		return moving;
	}, /** @type {const} */ ([busyCell, busyClot]));
	assert.deepEqual(moving, { cell: [], clot: [] });
});

test('the traveler lights the room from the helmet, holds the torch from their own side, and lowers the arm after a move', async () => {
	const seen = await game.page.evaluate(
		async ({ cell, clot }) => {
			const { boxes, named, settle } = await import('/test/page/picture.js');
			const { stage } = window.game;
			const middle = (/** @type {import('three').Object3D} */ o) => {
				const all = boxes(o);
				return (Math.min(...all.map((b) => b.min.x)) + Math.max(...all.map((b) => b.max.x))) / 2;
			};
			const reach = () => Math.min(...boxes(named(stage, 'traveler')[0]).map((b) => b.min.z));
			const beamFromHelmet = () => {
				const [beam] = named(stage, 'beam');
				const all = boxes(named(stage, 'traveler')[0]);
				const top = all.reduce((a, b) => (b.max.y > a.max.y ? b : a));
				return top.distanceToPoint(beam.position);
			};
			/** @param {() => void} begin @param {string} spot */
			const watch = async (begin, spot) => {
				begin();
				await settle();
				const atRest = { arm: reach(), beam: beamFromHelmet() };
				const known = new Set(stage.set.world.children);
				const move = window.game.use('torch', spot);
				await run(0.8);
				const torch = stage.set.world.children.find((o) => !known.has(o) && boxes(o).length);
				if (!torch) throw Error('there is no torch');
				const working = { arm: reach(), beam: beamFromHelmet() };
				const ownSide = Math.sign(named(stage, 'traveler')[0].position.x);
				const towardsTraveler = (middle(torch) - stage.at(spot).x) * ownSide;
				await finish();
				await move;
				await settle();
				return {
					towardsTraveler,
					beam: Math.max(atRest.beam, working.beam),
					stretched: atRest.arm - working.arm,
					stillStretched: atRest.arm - reach(),
				};
			};
			return {
				cell: await watch(() => window.game.begin('cell', cell), 'chip'),
				clot: await watch(() => window.game.begin('clot', clot), 'clot'),
			};
		},
		{ cell, clot },
	);
	for (const [room, { towardsTraveler, beam, stretched, stillStretched }] of Object.entries(seen)) {
		assert(beam < 0.3, `the beam in the ${room} starts ${beam} away from the helmet`);
		assert(towardsTraveler > 0.05, `the torch in the ${room} comes from the wrong side (${towardsTraveler})`);
		assert(stretched > 0.2, `the arm in the ${room} never reaches out (${stretched})`);
		assert(Math.abs(stillStretched) < 0.05, `the arm in the ${room} stays out (${stillStretched})`);
	}
});

test('wind blows through an open door, and not into the next room', async () => {
	const wind = await game.page.evaluate(
		async ({ wayOut, clot }) => {
			const gusts = () =>
				window.game.stage.set.air.dust.particles.filter((p) => p.age < p.life && p.speed[2] > 1).length;
			window.game.begin('cell', wayOut.now);
			const move = window.game.use(wayOut.item, wayOut.spot);
			await finish();
			await move;
			const atTheDoor = gusts();
			window.game.begin('clot', clot);
			await run(3);
			return { atTheDoor, nextRoom: gusts() };
		},
		{ wayOut: wayOutOfCell, clot },
	);
	assert(wind.atTheDoor > 20, `${wind.atTheDoor} gusts at the open door`);
	assert.equal(wind.nextRoom, 0);
});

test('what an ending removes can no longer be seen', async () => {
	const parts = await game.page.evaluate(async ({ now, item, spot }) => {
		const { boxes, named } = await import('/test/page/picture.js');
		const left = () => boxes(named(window.game.stage, 'clot')[0]).length;
		window.game.begin('clot', now);
		const whole = left();
		const move = window.game.use(item, spot);
		await finish();
		await move;
		return { whole, broken: left() };
	}, shattering);
	assert(parts.whole > 0);
	assert.equal(parts.broken, 0);
});

test('moss turns green when it drinks', async () => {
	const { first, last } = await game.page.evaluate(async (clot) => {
		const { boxes, materialOf, settle } = await import('/test/page/picture.js');
		const { stage } = window.game;
		window.game.begin('clot', clot);
		const known = new Set(stage.set.world.children);
		const move = window.game.use('moss', 'scrap');
		await run(0.7);
		const moss = stage.set.world.children.find((o) => !known.has(o) && boxes(o).length);
		if (!moss) throw Error('there is no moss');
		const green = () => materialOf(moss).color.g - materialOf(moss).color.r;
		const first = green();
		await finish();
		await move;
		await settle();
		return { first, last: green() };
	}, clot);
	assert(first < 0.02 && last > 0.1, `green by ${first} at first and ${last} at last`);
});

test('the tray shows red clay and a black lump', async () => {
	await game.page.evaluate((clot) => window.game.begin('clot', clot), clot);
	const [clay, lump] = await Promise.all(
		['clay', 'lump'].map((item) =>
			game.page.locator(`#it-${item} img`).evaluate(async (/** @type {HTMLImageElement} */ image) => {
				const { pixels } = await import('/test/page/picture.js');
				const data = await pixels(image.src.replace(/^.*,/, ''));
				let [red, blue] = [0, 0];
				for (let i = 0; i < data.length; i += 4) {
					red += data[i];
					blue += data[i + 2];
				}
				return red / blue;
			}),
		),
	);
	assert(clay > 1.5 && lump < 1.2, `red against blue: ${clay} in the clay, ${lump} in the lump`);
});

test('nothing went wrong in the console', () => assert.deepEqual(game.errors, []));
