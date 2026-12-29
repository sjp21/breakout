// Checks what the picture means: each fact in the rules has one look, whichever moves led to it.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { ROOTS, soaked, taut, tied } from '../../js/rooms.SPOILERS/cell/rules.js';
import { VEINS, fed, frozen, job } from '../../js/rooms.SPOILERS/clot/rules.js';
import { everySituation, games, layouts } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Cell } from '../../js/rooms.SPOILERS/cell/cell.ts' */

/** @type {Awaited<ReturnType<typeof open>>} */ let game;
before(async () => {
	game = await open();
});
after(() => game.close());

// One situation for each combination of the facts that matter here.
/** @template S @param {S[]} all @param {(s: S) => unknown[]} facts */
const oneOfEach = (all, facts) => [...new Map(all.map((s) => [JSON.stringify(facts(s)), s])).values()];

test('in the cell: a wet sack is dark, a fallen sack lies on the floor, thread joins what it is tied to, and only the pulled root is straight and hot', async () => {
	const cells = oneOfEach(everySituation(games.cell, layouts.cell[0]), (now) => [
		now.rig,
		now.roots[now.holding] === 'cut',
	]);
	/** @type {Cell['rig']} */ const hot = { sack: 'tray', ring: true, hook: false, cleat: true, hot: true };
	const cases = [...cells, ...layouts.cell.map((now) => ({ ...now, rig: hot }))].map((now) => ({
		now,
		...tied(now),
		sack: now.rig.sack,
		wet: soaked(now),
		held: taut(now) ? now.holding : '',
	}));
	const wrong = await game.page.evaluate(
		async ({ cases, ROOTS }) => {
			const { boxes, isStraight, meshNamed, named, show, materialOf } = await import('/test/page/picture.js'),
				/** @type {string[]} */ wrong = [];
			for (const { now, ring, hook, cleat, sack, wet, held } of cases) {
				await show('cell', now);
				const { stage } = window.game,
					bag = named(stage, 'sack')[0],
					say = (/** @type {string} */ what) => wrong.push(`${what}: ${JSON.stringify(now)}`);
				if (sack !== 'tray') {
					const { r, g, b } = materialOf(bag).color,
						light = (r + g + b) / 3,
						bottom = Math.min(...boxes(bag).map((b) => b.min.y));
					if (wet ? light > 0.1 : light < 0.6) say('the sack looks ' + (wet ? 'dry' : 'wet'));
					if (sack === 'floor' ? Math.abs(bottom + 2.35) > 0.15 : bottom < -2.2)
						say(`the bottom of the sack is at ${bottom.toFixed(2)}`);
				}
				const hangs = sack.startsWith('hanging'),
					lines = boxes(named(stage, 'thread')[0]),
					joined = (/** @type {string} */ a, /** @type {string} */ b) =>
						lines.some((l) => [a, b].every((k) => l.distanceToPoint(k === 'sack' ? bag.position : stage.at(k)) < 0.75));
				for (const [a, b, isTied] of /** @type {[string, string, boolean][]} */ ([
					['ring', 'hook', ring && hook],
					['ring', 'cleat', ring && cleat && !hook],
					['hook', 'sack', hangs],
					['hook', 'cleat', hook && cleat && !hangs],
				])) {
					if (isTied && !joined(a, b)) say(`no thread from the ${a} to the ${b}`);
				}
				if (!ring && !hook && !cleat && lines.length) say('thread that is tied to nothing');
				for (const k of ROOTS) {
					const root = meshNamed(stage, 'root ' + k),
						hot = root.material.emissiveIntensity > 0.5,
						straight = isStraight(root);
					if (hot !== (k === held)) say(`${k} is ${hot ? '' : 'not '}glowing`);
					if (now.roots[k] !== 'cut' && straight !== (k === held)) say(`${k} is ${straight ? 'straight' : 'slack'}`);
				}
			}
			return wrong;
		},
		{ cases, ROOTS },
	);
	assert(cases.length > 25);
	assert.deepEqual(wrong, []);
});

test('in the clot: it beats only while it is fed, and each vein keeps its own time', async () => {
	const all = layouts.clot.flatMap((start) =>
		oneOfEach(everySituation(games.clot, start), (now) => [fed(now), frozen(now, 'clot')]),
	);
	const cases = [...layouts.clot, ...all].map((now, i) => ({
		now,
		beats: fed(now) && !frozen(now, 'clot'),
		jobs: i < layouts.clot.length ? VEINS.map((vein) => ({ vein, job: job(now, vein) })) : [],
	}));
	const wrong = await game.page.evaluate(
		async ({ cases, VEINS }) => {
			const { meshNamed, named, show, materialOf } = await import('/test/page/picture.js'),
				/** @type {string[]} */ wrong = [];
			for (const { now, beats, jobs } of cases) {
				await show('clot', now);
				const { stage } = window.game,
					body = named(stage, 'clot')[0],
					skins = VEINS.map((vein) => ({ vein, skin: materialOf(meshNamed(stage, 'vein ' + vein)) }));
				const /** @type {number[]} */ clot = [],
					/** @type {Record<string, number[]>} */ veins = { vc: [], vl: [], vr: [] };
				for (let i = 0; i < 80; i++) {
					await run(0.05, 50);
					clot.push(body.scale.x);
					for (const { vein, skin } of skins) veins[vein].push(skin.living?.uSwell.value ?? NaN);
				}
				const away = (/** @type {number[]} */ a) => {
						const mean = a.reduce((x, y) => x + y, 0) / a.length;
						return a.map((x) => x - mean);
					},
					size = (/** @type {number[]} */ a) => Math.sqrt(away(a).reduce((x, y) => x + y * y, 0) / a.length);
				const together = (/** @type {number[]} */ a, /** @type {number[]} */ b) =>
					away(a).reduce((x, y, i) => x + y * away(b)[i], 0) / a.length / (size(a) * size(b) || 1);
				const say = (/** @type {string} */ what) => wrong.push(`${what}: ${JSON.stringify(now)}`);
				if (size(clot) > 0.02 !== beats) say(beats ? 'it does not beat' : 'it still beats');
				for (const { vein, job } of jobs) {
					const t = together(clot, veins[vein]),
						looks = size(veins[vein]) < 0.01 ? 'still' : t > 0.9 ? 'drain' : t < -0.9 ? 'supply' : 'flutter';
					if (looks !== job) say(`${vein} moves like a ${looks}`);
				}
			}
			return wrong;
		},
		{ cases, VEINS },
	);
	assert(new Set(all.map((now) => `${fed(now)}${frozen(now, 'clot')}`)).size >= 3);
	assert.deepEqual(wrong, []);
});

test('nothing went wrong in the console', () => assert.deepEqual(game.errors, []));
