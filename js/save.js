import { ROOMS, ROOM_NAMES } from './rooms.SPOILERS/rooms.js';
import { Game } from './game.js';
/** @import { Progress } from './game.js' */
/** @import { Kinds, RoomName } from './rooms.SPOILERS/rooms.js' */

/** @template {RoomName} N @typedef {{ room: N, progress: Progress<Kinds[N]> }} Saved */

const KEY = 'breakout-game-3';

/** @template {RoomName} N @param {N} room @param {object} progress */
function resume(room, progress) {
	const game = Game.resume(ROOMS[room], progress);
	return game && { room, game };
}

/** @param {unknown} data */
export function readSave(data) {
	if (typeof data !== 'object' || data === null || !('room' in data) || !('progress' in data)) return null;
	const { progress } = data;
	const room = ROOM_NAMES.find((name) => name === data.room);
	return room && typeof progress === 'object' && progress ? resume(room, progress) : null;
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
