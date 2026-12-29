import { ROOMS, ROOM_NAMES } from './rooms.SPOILERS/rooms.js';
import { Game } from './game.js';
/** @import { Progress } from './game.js' */
/** @import { Kinds, RoomName } from './rooms.SPOILERS/rooms.js' */

/** @template {RoomName} N @typedef {{ room: N, progress: Progress<Kinds[N]> }} Saved */

const KEY = 'breakout-game-3';

/** @param {unknown} data */
export function readSave(data) {
	if (typeof data !== 'object' || data === null || !('room' in data) || !('progress' in data)) return null;
	const name = ROOM_NAMES.find((n) => n === data.room);
	if (!name) return null;
	const saved = /** @type {Saved<RoomName>} */ (data);
	return isProgress(name, saved.progress) && isPlayable(name, saved) ? saved : null;
}

/** @param {unknown} data @param {unknown} example @returns {boolean} */
function isLike(data, example) {
	if (typeof data !== typeof example) return false;
	if (typeof example !== 'object' || example === null) return true;
	if (typeof data !== 'object' || data === null) return false;
	const fields = new Map(Object.entries(data));
	const wanted = Object.entries(example);
	return fields.size === wanted.length && wanted.every(([name, value]) => isLike(fields.get(name), value));
}

/** @param {RoomName} name @param {unknown} progress */
function isProgress(name, progress) {
	if (typeof progress !== 'object' || progress === null || !('moves' in progress)) return false;
	const { moves, ...rest } = progress;
	const example = { start: ROOMS[name].rules.start(Math.random), hintsAsked: 0, hintsShown: 0 };
	return Array.isArray(moves) && isLike(rest, example);
}

/** @template {RoomName} N @param {N} name @param {Saved<N>} saved */
function isPlayable(name, { progress }) {
	try {
		return !Game.resume(ROOMS[name], progress).isOver;
	} catch {
		return false;
	}
}

export function load() {
	try {
		return readSave(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
	} catch {
		return null;
	}
}

/** Browsers can refuse to store anything. The game goes on without it. @param {Saved<RoomName>} saved */
export function save(saved) {
	try {
		localStorage.setItem(KEY, JSON.stringify(saved));
	} catch {
		return;
	}
}

export function forget() {
	try {
		localStorage.removeItem(KEY);
	} catch {
		return;
	}
}
