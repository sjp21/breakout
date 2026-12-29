// Starts the game, goes from room to room, and runs the clock.
import { Computer } from './computer.js';
import { Game } from './game.js';
import { $, bars, button, el } from './page.js';
import { ROOMS, ROOM_NAMES } from './rooms/rooms.js';
import { forget, load, readSave, save } from './save.js';
import { toggleSound, wakeSound } from './sound.js';
import { Stage } from './stage.js';
import { Table } from './table.js';
/** @import { Kind } from './room.ts' */
/** @import { Kinds, RoomName } from './rooms/rooms.js' */
/** @import { Saved } from './save.js' */

/** @typedef {{ id: string, text: string, press: () => void }} Choice */

const stage = openStage();
const computer = new Computer(() => playing?.table.askHint());

/** The room that is being played. @type {{ name: RoomName, table: Pick<Table<Kind>, 'busy' | 'undo' | 'askHint' | 'dismiss' | 'now' | 'isOver' | 'use' | 'followSpots'>, saved: () => Saved<RoomName> } | null} */
let playing = null;

function openStage() {
	try {
		return new Stage(/** @type {HTMLCanvasElement} */ ($('view')), bars);
	} catch (error) {
		$('card').hidden = true;
		$('fail').hidden = false;
		throw error;
	}
}

/** @template {RoomName} N @param {N} name @param {Game<Kinds[N]>} [game] */
function begin(name, game = new Game(ROOMS[name], ROOMS[name].rules.start(Math.random))) {
	$('card').hidden = true;
	$('ui').hidden = false;
	const saved = () => ({ room: name, progress: game.progress });
	const onChange = () => (game.isOver ? finish(name, game) : save(saved()));
	const table = new Table({ room: ROOMS[name], game, stage, computer, onChange });
	playing = { name, table, saved };
	stage.fit();
	save(saved());
}

/** @param {{ title: string, text: string[], choices: Choice[] }} content */
function showCard({ title, text, choices }) {
	const row = el('div', 'row');
	row.append(...choices.map(({ id, text, press }, i) => button({ id, className: i ? 'q' : 'go', text }, press)));
	$('card').replaceChildren(el('h1', '', title), ...text.map((line) => el('p', '', line)), row);
	$('card').hidden = false;
	$('ui').hidden = true;
	row.querySelector('button')?.focus({ preventScroll: true });
}

/** @param {RoomName} name @param {string} text @returns {Choice} */
const enter = (name, text) => ({ id: `go-${name}`, text, press: () => begin(name) });

/** @param {RoomName} name @param {Pick<Game<Kind>, 'log' | 'hintsAsked'>} game */
function finish(name, { log, hintsAsked }) {
	forget();
	const { ended, buttons } = ROOMS[name].words;
	const next = ROOM_NAMES[(ROOM_NAMES.indexOf(name) + 1) % ROOM_NAMES.length];
	showCard({
		title: ended.title,
		text: [ended.story, `${log.length} moves, ${hintsAsked} ${hintsAsked === 1 ? 'hint' : 'hints'}.`],
		choices: [enter(next, ROOMS[next].words.buttons.enter), enter(name, buttons.again)],
	});
}

/** @template {RoomName} N @param {Saved<N>} saved */
const resume = ({ room, progress }) => begin(room, Game.resume(ROOMS[room], progress));

/** @template {RoomName} N @param {N} name */
function showBehindCard(name) {
	stage.enter(ROOMS[name], ROOMS[name].rules.start(Math.random));
	stage.fit();
}

/** @param {unknown} [handedOver] a game from an older version of this page */
function start(handedOver) {
	const saved = readSave(handedOver) ?? load();
	showBehindCard(saved?.room ?? 'cell');
	/** @type {Choice[]} */
	const goOn = saved?.progress.moves.length ? [{ id: 'go-on', text: 'Continue', press: () => resume(saved) }] : [];
	showCard({
		title: 'Break out of the healing prison',
		text: [
			'The people down here believe the universe is solid rock, and that empty space is a wound. You arrived talking about an endless sky, so they are kindly sealing you in.',
			'Your ship’s computer has worked out what it can about this place and your supplies. Open it whenever you’re stuck.',
		],
		choices: [...goOn, ...ROOM_NAMES.map((name) => enter(name, ROOMS[name].words.buttons.start))],
	});
	requestAnimationFrame(tick);
}

let last = performance.now();
/** @param {number} now */
function tick(now) {
	stage.frame((now - last) / 1000);
	last = now;
	if (!$('ui').hidden) playing?.table.followSpots();
	requestAnimationFrame(tick);
}

$('undo').onclick = () => playing?.table.undo();
$('again').onclick = () => {
	if (!playing || playing.table.busy) return;
	begin(playing.name);
};
$('mute').onclick = () => {
	$('mute').textContent = toggleSound() ? 'Sound off' : 'Sound on';
};
addEventListener('resize', () => stage.fit());
addEventListener('pointerdown', wakeSound, { once: true });
addEventListener('keydown', ({ key }) => {
	if (key !== 'Escape' || playing?.table.dismiss('info')) return;
	if (computer.isOpen) computer.close();
	else playing?.table.dismiss('item');
});

window.game = {
	stage,
	get busy() {
		return playing?.table.busy ?? false;
	},
	get saved() {
		return playing?.saved() ?? null;
	},
	get now() {
		return playing?.table.now ?? null;
	},
	get isOver() {
		return playing?.table.isOver ?? false;
	},
	begin(name, now) {
		begin(name, new Game(ROOMS[name], now));
	},
	async use(item, spot) {
		await playing?.table.use(item, spot);
	},
};

const hot = window.claude?.hot;
hot?.snapshot(() => playing?.saved() ?? null);
if (hot?.ready) hot.ready(start);
else start(hot?.data);
