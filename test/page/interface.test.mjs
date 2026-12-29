// Plays the real page the way a player does, through its buttons, and checks what the player sees.
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { namesIn } from '../../js/lists.js';
import { ROOTS } from '../../js/rooms.SPOILERS/cell/rules.js';
import { winnable } from '../../js/solver.js';
import { after as situationAfter, everyMove, games, layouts, play, shortestWayOut } from '../play.mjs';
import { open } from './page.mjs';
/** @import { Particle } from '../../js/air.js' */
/** @import { Move } from '../../js/room.ts' */
/** @import { Cell } from '../../js/rooms.SPOILERS/cell/cell.ts' */
/** @import { Clot } from '../../js/rooms.SPOILERS/clot/clot.ts' */
/** @import { Kinds, RoomName } from '../../js/rooms.SPOILERS/rooms.js' */

/** @type {Awaited<ReturnType<typeof open>>} */ let game;
/** @type {import('playwright').Page} */ let page;
before(async () => {
	game = await open();
	page = game.page;
});
after(() => game.close());

/** @param {string} id */
async function text(id) {
	assert(await page.locator('#' + id).isVisible(), `#${id} can't be seen`);
	return page.locator('#' + id).innerText();
}
/** @param {string} id */
const press = (id) => page.evaluate((id) => tap(id), id);
const situation = () => page.evaluate(() => window.game.now);
/** @param {Cell | Clot} now @returns {RoomName} */
const roomOf = (now) => ('holding' in now ? 'cell' : 'clot');
/** @param {Kinds[RoomName]['now']} now */
async function begin(now, room = roomOf(now)) {
	await page.evaluate(({ room, now }) => window.game.begin(room, now), { room, now });
	if (await page.locator('#ship').isVisible()) await press('close');
}
/** @returns {Promise<void>} */
const finish = () => page.evaluate(() => finish());
/** @param {Move<Kinds[RoomName]>} move */
async function make(move) {
	if ('use' in move) return use(move.use, move.on);
	await press('sp-' + move.from);
	await finish();
}
/** @param {string} item @param {string} spot */
async function use(item, spot) {
	if ((await page.locator('#it-' + item).getAttribute('aria-pressed')) !== 'true') await press('it-' + item);
	await press('sp-' + spot);
	await finish();
}
const [cell] = layouts.cell,
	[clot] = layouts.clot;
/** @param {Cell | Clot} now */
const supplies = (now) =>
	Object.entries(games[roomOf(now)].words.items).map(([item, { name, info }]) => ({ item, name, lines: [...info] }));
/** @param {Cell} now @param {string} move */
function told(now, move) {
	const result = play(games.cell, now, move);
	assert('now' in result, 'the move ends the room');
	return result;
}
// How light the picture is on average, from 0 to 255, without the buttons on top of it.
async function brightness() {
	await page.evaluate(async () => {
		const { draw } = await import('/test/page/picture.js');
		await run(1);
		await draw(window.game.stage);
	});
	const png = (await page.screenshot({ clip: { x: 200, y: 120, width: 500, height: 300 } })).toString('base64');
	return page.evaluate(async (png) => {
		const { pixels } = await import('/test/page/picture.js'),
			data = await pixels(png);
		let sum = 0;
		for (let i = 0; i < data.length; i += 4) sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
		return sum / (data.length / 4);
	}, png);
}
const spotsOutOfReach = () =>
	page.locator('.sp').evaluateAll((all) =>
		all.flatMap((spot) => {
			const { x, y, width, height } = spot.getBoundingClientRect();
			const top = document.elementFromPoint(x + width / 2, y + height / 2);
			return top?.closest('.sp') === spot ? [] : [spot.id];
		}),
	);
/** @template {RoomName} N @param {N} room @param {object} now */
const shortest = (room, now) => shortestWayOut(games[room], /** @type {Kinds[N]['now']} */ (now));
/** @type {Map<string, boolean>} */
const known = new Map();
/** @param {Clot} now */
function canWin(now) {
	const situation = JSON.stringify(now);
	const answer = known.get(situation) ?? winnable(games.clot, now);
	known.set(situation, answer);
	return answer;
}
const warned = async () => [
	/can’t find a way out/.test(await text('effect')),
	await page.locator('#again').evaluate((b) => b.classList.contains('call')),
];
/** Counts the noises from here on, and the ones that go on until they are stopped. */
async function listen() {
	await game.reload();
	await page.evaluate(() => {
		const { start, stop } = AudioBufferSourceNode.prototype;
		window.heard = window.hissing = 0;
		const { resume } = AudioContext.prototype;
		AudioContext.prototype.resume = function () {
			if (window.event instanceof KeyboardEvent) window.wokenBy = window.event.key;
			return resume.call(this);
		};
		AudioBufferSourceNode.prototype.start = function (...when) {
			window.heard++;
			window.speaker = this.context;
			if (this.loop) window.hissing++;
			start.apply(this, when);
		};
		AudioBufferSourceNode.prototype.stop = function (...when) {
			if (this.loop) window.hissing--;
			stop.apply(this, when);
		};
	});
}
/** The browser starts and stops the speaker a moment after it is asked to. */
const speakerIs = () =>
	page.evaluate(async () => {
		await new Promise((done) => setTimeout(done, 300));
		return window.speaker.state;
	});
const counts = () =>
	page
		.locator('.it')
		.evaluateAll((all) => Object.fromEntries(all.map((b) => [b.id.slice(3), b.querySelector('.ct')?.textContent])));

describe('the page', () => {
	beforeEach(() => begin(cell));

	test('a move with the mouse shows its caption, uses up the supply and goes in the log', async () => {
		await page.click('#it-paste');
		await page.click('#sp-chip');
		await finish();
		const first = told(cell, 'paste>chip');
		assert.equal(await text('tried'), first.said.tried);
		assert.equal(await text('effect'), first.said.effect);
		assert.deepEqual(await situation(), first.now);
		await use('paste', cell.holding);
		const next = told(first.now, `paste>${cell.holding}`),
			{ stock } = games.cell.rules;
		assert(next.said.spent);
		assert.equal(await text('spent'), 'Used up: ' + next.said.spent);
		assert.equal((await counts()).paste, stock(next.now, 'paste') + ' left');
		await press('open');
		await press('tab-log');
		const log = await page.locator('.try').allInnerTexts();
		assert.equal(log.length, 2);
		assert(
			log[0].includes(next.said.tried) &&
				log[0].includes(next.said.effect) &&
				log[0].includes(next.said.spent) &&
				log[1].includes(first.said.effect),
		);
		await press('undo');
		assert.equal(await page.locator('.try').count(), 1, 'the undone move is still in the log');
		assert.equal((await counts()).paste, stock(cell, 'paste') + ' left');
		assert(await page.locator('#spent').isHidden());
	});

	test('a supply that has run out can no longer be picked', async () => {
		await begin(situationAfter(games.cell, cell, 'paste>HOLDING paste>OTHER'));
		assert.equal((await counts()).paste, 'None left');
		assert(await page.locator('#it-paste').isDisabled());
		assert(await page.locator('#it-torch').isEnabled());
	});

	test('the last of a supply leaves your hand', async () => {
		for (const root of ROOTS.slice(0, 2)) await use('paste', root);
		assert.equal((await counts()).paste, 'None left');
		assert.equal(await page.locator('.it[aria-pressed=true]').count(), 0, 'you still hold something that is gone');
	});

	test('sound follows its button', async () => {
		await listen();
		await begin(cell);
		await page.mouse.click(1, 1);
		const heard = async () => {
			await page.evaluate(() => (window.heard = 0));
			await use('paste', 'chip');
			return page.evaluate(() => window.heard > 0);
		};
		assert.deepEqual([await text('mute'), await heard()], ['Sound on', true]);
		await page.click('#mute');
		assert.deepEqual([await text('mute'), await heard()], ['Sound off', false]);
		await page.click('#mute');
		await begin(cell);
		assert.deepEqual([await text('mute'), await heard()], ['Sound on', true]);
	});

	test('the torch falls silent when it goes out, also while the sound is off', async () => {
		await listen();
		await begin(cell);
		await page.mouse.click(1, 1);
		await press('it-torch');
		await press('sp-chip');
		await page.evaluate(() => run(0.7));
		assert.equal(await page.evaluate(() => window.hissing), 1, 'the torch can’t be heard');
		await page.click('#mute');
		await finish();
		await page.click('#mute');
		assert.equal(await page.evaluate(() => window.hissing), 0, 'the torch still hisses');
	});

	test('a key pressed while the sound is off does not bring it back', async () => {
		await listen();
		await begin(cell);
		await page.mouse.click(1, 1);
		await use('paste', 'chip');
		assert.equal(await speakerIs(), 'running');
		await page.click('#mute');
		await page.keyboard.press('a');
		assert.equal(await speakerIs(), 'suspended');
	});

	test('a player without a mouse hears the game too, whatever key comes first', async () => {
		await listen();
		await page.keyboard.press('Escape');
		const enter = async (/** @type {string} */ id) => {
			await page.locator('#' + id).focus();
			await page.keyboard.press('Enter');
		};
		for (const id of ['go-cell', 'it-paste', 'sp-chip']) await enter(id);
		await finish();
		assert(await page.evaluate(() => window.heard > 0));
		assert.equal(
			await page.evaluate(() => window.wokenBy),
			'Enter',
			'browsers refuse sound on Escape, so ask again later',
		);
	});

	test('the computer calls for attention until you open it', async () => {
		assert(await page.locator('#dot').isVisible());
		await page.click('#open');
		assert(await page.locator('#dot').isHidden());
		await page.click('#close');
		assert(await page.locator('#dot').isHidden());
	});

	test('clicks during a move are ignored, and there is nothing to click in the room', async () => {
		await press('it-paste');
		const spots = await page.evaluate((spot) => {
			tap('sp-' + spot);
			void window.game.use('torch', 'chip');
			tap('it-torch');
			tap('undo');
			tap('again');
			return document.querySelectorAll('.sp').length;
		}, cell.holding);
		assert.equal(spots, 0);
		await finish();
		assert.deepEqual(await situation(), told(cell, `paste>${cell.holding}`).now);
	});

	test('a move counts only once it has been seen, so leaving in the middle of one saves the game without it', async () => {
		await use('paste', 'chip');
		const during = await page.evaluate(async () => {
			void window.game.use('thread', 'ring');
			await run(0.3);
			tap('open');
			tap('tab-hint');
			tap('hint-more');
			return { busy: window.game.busy, moves: window.game.saved?.progress.moves };
		});
		assert.deepEqual(during, { busy: true, moves: [{ use: 'paste', on: 'chip' }] });
		await game.reload();
		await page.click('#go-on');
		assert.deepEqual(await situation(), told(cell, 'paste>chip').now);
	});

	test('looking at something with nothing in hand is free', async () => {
		await press('sp-ring');
		assert.equal(await text('tried'), 'You look at ' + games.cell.words.spots.ring.name);
		assert.deepEqual(await situation(), cell);
		assert(await page.locator('#undo').isDisabled());
	});

	test('there are three hints for each situation, each one counted', async () => {
		const { hint } = games.cell.rules,
			hintsAsked = () => page.evaluate(() => window.game.saved?.progress.hintsAsked);
		await press('open');
		await press('tab-hint');
		for (let i = 0; i < 3; i++) await press('hint-more');
		assert.deepEqual(await page.locator('.say').allInnerTexts(), hint(cell));
		assert.equal(await page.locator('#hint-more').count(), 0);
		assert.equal(await hintsAsked(), 3);
		const moved = everyMove(games.cell, cell).find(
			({ before, result }) => 'now' in result && hint(result.now)[0] !== hint(before)[0],
		);
		assert(moved);
		await begin(moved.before);
		await press('open');
		await press('hint-more');
		assert.equal(await page.locator('.say').count(), 1);
		await use(moved.move.use, moved.move.on);
		assert.equal(await page.locator('.say').count(), 0, 'old hints stay after the situation changed');
	});

	test('the computer has a file on every supply', async () => {
		for (const s of [cell, clot]) {
			await begin(s);
			await press('open');
			await press('tab-files');
			const files = (await page.locator('#body').textContent()) ?? '';
			for (const { item, name, lines } of supplies(s))
				assert(files.includes(name) && lines.every((line) => files.includes(line)), 'no file on ' + item);
		}
	});

	test('every supply explains itself through its info icon', async () => {
		for (const s of [cell, clot]) {
			await begin(s);
			for (const { item, name, lines } of supplies(s)) {
				await page.click('#inf-' + item);
				assert.deepEqual(await page.locator('#info li').allInnerTexts(), lines);
				assert.equal(await page.locator('#info h3').innerText(), name);
			}
			await page.click('#info-close');
			assert(await page.locator('#info').isHidden());
			const first = '#inf-' + supplies(s)[0].item;
			await page.click(first);
			assert(await page.locator('#info').isVisible());
			await page.click(first);
			assert(await page.locator('#info').isHidden(), 'a second press leaves the info box open');
		}
	});

	test('Escape closes one thing at a time', async () => {
		await press('it-paste');
		await press('open');
		await press('inf-paste');
		for (const [id, what] of [
			['info', 'the info box'],
			['ship', 'the computer'],
		]) {
			await page.keyboard.press('Escape');
			assert(await page.locator('#' + id).isHidden(), what + ' is still open');
		}
		assert.equal(await page.locator('#it-paste').getAttribute('aria-pressed'), 'true');
		await page.keyboard.press('Escape');
		assert.equal(await page.locator('#it-paste').getAttribute('aria-pressed'), 'false');
	});

	test('undo goes back one move at a time, all the way to the start', async () => {
		const steps = [cell];
		for (const [item, spot] of [
			['paste', 'chip'],
			['torch', 'chip'],
			['thread', 'ring'],
			['water', 'cleat'],
		]) {
			await use(item, spot);
			steps.push(told(steps[steps.length - 1], `${item}>${spot}`).now);
		}
		for (const s of steps.reverse()) {
			assert.deepEqual(await situation(), s);
			await press('undo');
		}
		assert(await page.locator('#undo').isDisabled());
	});

	test('something you placed comes back in one click', async () => {
		await begin(clot);
		await use('lump', 'vl');
		await page.keyboard.press('Escape');
		await press('sp-vl');
		await finish();
		assert.deepEqual(await situation(), clot);
	});

	test('restart gives everything back, in the same room', async () => {
		for (const [now, moves] of /** @type {[Cell | Clot, string[][]][]} */ ([
			[
				cell,
				[
					['torch', 'chip'],
					['paste', 'top'],
				],
			],
			[
				clot,
				[
					['torch', 'scrap'],
					['lump', 'vl'],
				],
			],
		])) {
			await begin(now);
			for (const [item, spot] of moves) await use(item, spot);
			await press('again');
			const shuffled = { holding: '', jobs: '' };
			assert.deepEqual({ ...(await situation()), ...shuffled }, { ...now, ...shuffled });
			assert.equal(await page.evaluate(() => window.game.saved?.progress.moves.length), 0);
			assert(await page.locator('#undo').isDisabled());
		}
	});

	test('the computer warns when there is no way out any more, and only then', async () => {
		const spends = everyMove(games.clot, clot).flatMap(({ before, move, result }) =>
			'now' in result && result.said.spent ? [{ before, move, now: result.now }] : [],
		);
		const fine = spends.find(({ now }) => canWin(now)),
			lost = spends.find(({ before, now }) => canWin(before) && !canWin(now));
		assert(lost && fine);
		for (const { before, move } of [fine, lost]) {
			await begin(before);
			await use(move.use, move.on);
			assert.deepEqual(await warned(), [move === lost.move, move === lost.move]);
		}
		await press('undo');
		assert.deepEqual(await warned(), [false, false]);
	});

	test('starting again deals every layout sooner or later', async () => {
		for (const room of namesIn(games)) {
			await begin(layouts[room][0], room);
			const dealt = await page.evaluate(() =>
				Array.from({ length: 25 }, () => {
					tap('again');
					return JSON.stringify(window.game.now);
				}),
			);
			assert.deepEqual(new Set(dealt), new Set(layouts[room].map((layout) => JSON.stringify(layout))));
		}
	});

	test('the computer does not warn while taking something back still leads out', async () => {
		const { rules, words } = games.clot;
		const neverTaking = { words, rules: { ...rules, takeBack: () => null } };
		const stuck = everyMove(games.clot, clot).find(({ result }) => {
			if (!('now' in result) || !result.said.spent || winnable(neverTaking, result.now)) return false;
			return rules.spots(result.now).some((spot) => {
				const back = rules.takeBack(result.now, spot);
				const next = back && rules.act(result.now, back);
				return next && 'now' in next && winnable(neverTaking, next.now);
			});
		});
		assert(stuck && 'now' in stuck.result);
		await begin(stuck.before);
		await make(stuck.move);
		assert.deepEqual(await warned(), [false, false]);
		for (const move of shortest('clot', stuck.result.now)) await make(move);
		assert(await page.locator('#card').isVisible(), 'the way out leads nowhere');
	});

	test('the computer warns when the last way out is lost, also when nothing was used up', async () => {
		const lost = everyMove(games.clot, clot).find(
			({ before, result }) => 'now' in result && !result.said.spent && canWin(before) && !canWin(result.now),
		);
		assert(lost);
		await begin(lost.before);
		await make(lost.move);
		assert.deepEqual(await warned(), [true, true]);
	});

	test('the warning stays until there is a way out again, also after undoing and reloading', async () => {
		const all = everyMove(games.clot, clot);
		/** @type {Map<string, typeof all[number]>} */
		const reached = new Map();
		for (const played of all) {
			const now = 'now' in played.result ? JSON.stringify(played.result.now) : '';
			if (now && !reached.has(now)) reached.set(now, played);
		}
		/** @param {Clot} now @returns {Move<Kinds[RoomName]>[]} */
		const wayTo = (now) => {
			const last = now !== clot && reached.get(JSON.stringify(now));
			return last ? [...wayTo(last.before), last.move] : [];
		};
		const further = all.find(({ before, result }) => {
			const last = before !== clot && reached.get(JSON.stringify(before));
			return last && canWin(last.before) && !canWin(before) && 'now' in result && !result.said.spent;
		});
		assert(further);
		await begin(clot);
		for (const move of wayTo(further.before)) await make(move);
		assert.deepEqual(await warned(), [true, true]);
		await make(further.move);
		assert.deepEqual(await warned(), [true, true], 'after another move');
		await press('undo');
		assert.deepEqual(await warned(), [true, true], 'after undoing that move');
		await game.reload();
		await page.click('#go-on');
		assert.deepEqual(await warned(), [true, true], 'after opening the saved game');
		await press('undo');
		assert.deepEqual(await warned(), [false, false], 'after undoing the move that lost the way out');
	});

	test('every room can be played from the first screen to the last card', async () => {
		await game.reload();
		const rooms = namesIn(games);
		for (const [i, room] of rooms.entries()) {
			const start = 'go-' + room,
				next = 'go-' + rooms[(i + 1) % rooms.length];
			await page.click('#' + start);
			assert(await page.locator('#ui').isVisible());
			const now = await situation();
			assert(now);
			assert.equal(await page.evaluate(() => window.game.saved?.room), room, `${start} opens the wrong room`);
			assert((await brightness()) > 12, `the ${room} is dark`);
			assert.deepEqual(await spotsOutOfReach(), [], `spots of the ${room} can't be clicked`);
			const best = shortest(room, now);
			for (const move of best) await make(move);
			assert(await page.locator('#card').isVisible(), 'no card at the end of the ' + room);
			const [{ use: item, on }] = best.flatMap((move) => ('use' in move ? [move] : []));
			const isStuck = await page.evaluate(
				([item, on]) => {
					window.game.use(item, on).catch(() => {});
					return window.game.busy;
				},
				[item, on],
			);
			assert(!isStuck, 'a finished room starts another move');
			assert.match(await text('card'), new RegExp(`${best.length} moves, 0 hints`));
			assert(await page.locator('#' + next).isVisible());
			assert.equal(await page.evaluate(() => Object.keys(localStorage).length), 0, 'a finished game is still saved');
			const again = '#go-' + room;
			if (room === rooms.at(-1)) {
				await page.click(again);
				assert.equal(await page.evaluate(() => window.game.saved?.room), room);
			}
		}
	});

	test('a saved game carries on where it stopped, with its log and undo', async () => {
		await use('paste', 'chip');
		await use('thread', 'ring');
		await press('open');
		await press('tab-log');
		const saved = () => page.evaluate(() => window.game.saved),
			log = () => page.locator('.try').allInnerTexts(),
			was = { game: await saved(), now: await situation(), log: await log() };
		assert(was.game);
		await game.reload();
		await page.click('#go-on');
		await press('open');
		await press('tab-log');
		assert.deepEqual({ game: await saved(), now: await situation(), log: await log() }, was);
		await press('undo');
		assert.deepEqual(await situation(), told(cell, 'paste>chip').now);
	});

	test('a saved game that is damaged or from an older version is left out, and the first screen still works', async () => {
		await use('paste', 'chip');
		const good = await page.evaluate(() => Object.entries(localStorage)[0]),
			{ progress, ...rest } = JSON.parse(good[1]);
		const damaged = [
			'{',
			'null',
			'{"room":"cell"}',
			{ ...rest, room: 'attic', progress },
			{ ...rest, progress: { ...progress, hintsAsked: undefined } },
			{ ...rest, progress: { ...progress, start: { ...progress.start, piece: undefined } } },
			{ ...rest, progress: { ...progress, start: { ...progress.start, holding: 'door' } } },
			{ ...rest, progress: { ...progress, moves: [{ take: 'sack', from: 'sack' }] } },
		].map((save) => (typeof save === 'string' ? save : JSON.stringify(save)));
		for (const save of [...damaged, good[1]]) {
			await page.evaluate(([key, save]) => localStorage.setItem(key, save), [good[0], save]);
			await game.reload();
			assert.equal(await page.locator('#go-on').count(), save === good[1] ? 1 : 0, save);
			assert(await page.locator('#go-cell').isVisible());
		}
		await page.click('#go-cell');
		assert.equal(await page.locator('#ui').isVisible(), true);
	});
});

describe('while a move plays', () => {
	test('pulling the bar tightens the root that holds the door, and only that one', async () => {
		for (const [i, root] of ROOTS.entries()) {
			await begin(layouts.cell[i]);
			const tight = await page.evaluate(async (ROOTS) => {
				const { isStraight, meshNamed } = await import('/test/page/picture.js'),
					{ stage } = window.game,
					tight = new Set(),
					move = window.game.use('wrench', 'ring');
				while (window.game.busy) {
					await run(0.05);
					for (const r of ROOTS) if (isStraight(meshNamed(stage, 'root ' + r))) tight.add(r);
				}
				await move;
				return [...tight];
			}, ROOTS);
			assert.deepEqual(tight, [root]);
			assert((await text('effect')).includes(games.cell.words.spots[root].name));
		}
	});

	test('water falls right above the thing it is poured on', async () => {
		const hung = situationAfter(games.cell, cell, 'thread>ring thread>hook sack>end');
		for (const [s, spot] of /** @type {[Cell, string][]} */ ([
			[cell, 'chip'],
			[cell, 'ring'],
			[hung, 'sack'],
		])) {
			await begin(s);
			const off = await page.evaluate(async (spot) => {
				const { named } = await import('/test/page/picture.js'),
					{ stage } = window.game,
					{ dust } = stage.set.air,
					x = spot === 'sack' ? named(stage, 'sack')[0].position.x : stage.at(spot).x,
					/** @type {number[]} */ drops = [],
					{ emit } = dust;
				dust.emit = function (/** @type {Pick<Particle, 'at'> & Partial<Particle>} */ o) {
					if (o.life === 0.26) drops.push(Math.abs(o.at[0] - x));
					emit.call(this, o);
				};
				const move = window.game.use('water', spot);
				await finish();
				await move;
				dust.emit = emit;
				return drops.length ? Math.max(...drops) : Infinity;
			}, spot);
			assert(off < 0.15, `water on ${spot} lands ${off} away`);
		}
	});
});

describe('the look', () => {
	/** @param {string} css @param {string} property */
	const styles = (css, property) =>
		page.locator(css).evaluateAll((all, p) => all.map((e) => getComputedStyle(e).getPropertyValue(p)), property);
	test('the item in your hand stands out, and the spots then show their names', async () => {
		for (const s of [cell, clot]) {
			await begin(s);
			assert(new Set(await styles('.it', 'border-top-color')).size === 1);
			await press('it-torch');
			const [held] = await styles('#it-torch', 'border-top-color'),
				others = await styles('.it:not(#it-torch)', 'border-top-color');
			assert(!others.includes(held), 'the picked item looks like the others');
			assert(
				(await styles('.sp:not(.quiet) span', 'opacity')).every((o) => o === '1'),
				'spots without a name',
			);
		}
	});
	test('on a phone, every supply can be reached by swiping the tray', async () => {
		await page.setViewportSize({ width: 390, height: 844 });
		for (const s of [cell, clot]) {
			await begin(s);
			const tray = await page.locator('#tray').boundingBox();
			assert(tray);
			await page.mouse.move(tray.x + 100, tray.y + 40);
			await page.mouse.wheel(1000, 0);
			const last = page.locator('.slot').last();
			await page
				.waitForFunction(
					() => {
						const all = document.querySelectorAll('.slot');
						return all[all.length - 1].getBoundingClientRect().right <= innerWidth;
					},
					null,
					{ timeout: 3000, polling: 50 },
				)
				.catch(() => assert.fail('the last supply stays out of view'));
			assert(await last.isVisible());
		}
		await page.setViewportSize({ width: 900, height: 640 });
	});
});

describe('the layout', () => {
	for (const [width, height, leastFree] of [
		[937, 734, 0.7],
		[1440, 900, 0.7],
		[820, 600, 0.6],
		[390, 844, 0.7],
	])
		test(`the room and every spot stay in view at ${width}x${height}`, async () => {
			await page.setViewportSize({ width, height });
			for (const s of [cell, clot]) {
				await begin(s);
				await page.evaluate(() => run(1));
				const seen = await page.evaluate(() => {
					const box = (/** @type {string} */ id) =>
							/** @type {HTMLElement} */ (document.getElementById(id)).getBoundingClientRect(),
						top = box('tools').bottom,
						low = Math.min(box('cap').top, box('tray').top);
					return {
						free: (low - top) / innerHeight,
						sideways: document.documentElement.scrollWidth > innerWidth,
					};
				});
				assert(seen.free > leastFree, `only ${Math.round(seen.free * 100)}% of the height is free`);
				assert.deepEqual(await spotsOutOfReach(), []);
				assert(!seen.sideways, 'the page scrolls sideways');
			}
		});
});

test('nothing went wrong in the console', () => assert.deepEqual(game.errors, []));
