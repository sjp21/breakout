import { possibleMoves, winnable } from './solver.js';
/** @import { Facts, Kind, Move, Result, Said } from './room.ts' */
/** @import { Playable } from './solver.js' */

/** @template {Kind} K @typedef {{ move: Move<K>, result: Result<K> }} Turn */
/**
 * @template {Kind} K
 * @typedef {{ start: K['now'], moves: Move<K>[], hintsAsked: number, hintsShown: number }} Progress
 */

/** @param {Facts[string]} known @param {unknown} given @returns {boolean} */
function isSame(known, given) {
	if (typeof known !== 'object') return known === given;
	const facts = Object.entries(known);
	const found = new Map(Object.entries(given ?? {}));
	return facts.length === found.size && facts.every(([name, fact]) => isSame(fact, found.get(name)));
}

/** @param {unknown} count @returns {count is number} */
const isCount = (count) => typeof count === 'number' && Number.isInteger(count) && count >= 0;

/** @template {Kind} K */
export class Game {
	#room;
	#start;
	/** @type {Turn<K>[]} */
	#turns = [];
	#hintsAsked = 0;
	#hintsShown = 0;
	/** @type {WeakMap<K['now'], boolean>} */
	#lost = new WeakMap();

	/** @param {Playable<K>} room @param {K['now']} start */
	constructor(room, start) {
		this.#room = room;
		this.#start = start;
	}

	/**
	 * Null unless a player could have come this far and still has to get out.
	 * @template {Kind} K @param {Playable<K>} room @param {{ [P in keyof Progress<K>]?: unknown }} progress
	 */
	static resume(room, { start, moves, hintsAsked, hintsShown }) {
		const dealt = room.rules.starts.find((known) => isSame(known, start));
		if (!dealt || !Array.isArray(moves) || !isCount(hintsAsked) || !isCount(hintsShown)) return null;
		const game = new Game(room, dealt);
		for (const made of moves) {
			const move = possibleMoves(room, game.now).find((possible) => isSame(possible, made));
			if (!move) return null;
			game.make(move);
			if (game.isOver) return null;
		}
		if (hintsShown > Math.min(hintsAsked, game.#hints().length)) return null;
		game.#hintsAsked = hintsAsked;
		game.#hintsShown = hintsShown;
		return game;
	}

	/** @returns {Progress<K>} */
	get progress() {
		return {
			start: this.#start,
			moves: this.#turns.map(({ move }) => move),
			hintsAsked: this.#hintsAsked,
			hintsShown: this.#hintsShown,
		};
	}

	/** @returns {K['now']} */
	get now() {
		const last = this.#turns.findLast(({ result }) => 'now' in result)?.result;
		return last && 'now' in last ? last.now : this.#start;
	}

	get isOver() {
		const last = this.#turns.at(-1);
		return last !== undefined && 'ending' in last.result;
	}

	/** @returns {Said[]} */
	get log() {
		return this.#turns.map(({ result }) => result.said);
	}

	get hintsAsked() {
		return this.#hintsAsked;
	}

	/** @param {Move<K>} move */
	make(move) {
		if (this.isOver) throw Error('the room is already finished');
		const [topic] = this.#hints();
		this.#turns.push({ move, result: this.#room.rules.act(this.now, move) });
		if (this.#hints()[0] !== topic) this.#hintsShown = 0;
	}

	undo() {
		this.#hintsShown = 0;
		return this.#turns.pop()?.result.said;
	}

	#hints() {
		return this.#room.rules.hint(this.now);
	}

	get hints() {
		return this.#hints().slice(0, this.#hintsShown);
	}

	get hasMoreHints() {
		return this.#hintsShown < this.#hints().length;
	}

	askHint() {
		if (!this.hasMoreHints) return;
		this.#hintsAsked++;
		this.#hintsShown++;
	}

	/** Whether there is no way out from here. */
	get isLost() {
		const { now } = this;
		const isLost = this.#lost.get(now) ?? !winnable(this.#room, now);
		this.#lost.set(now, isLost);
		return isLost;
	}
}
