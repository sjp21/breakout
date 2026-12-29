// One room being played: its moves so far, undo, hints, and how it is saved. The rules decide what a move does.
import { winnable } from './solver.js';
/** @import { Kind, Move, Result, Said } from './room.ts' */
/** @import { Playable } from './solver.js' */

/** @template {Kind} K @typedef {{ move: Move<K>, result: Result<K> }} Turn */
/**
 * What is saved: the start, the moves and the hints. Every other situation follows from the rules.
 * @template {Kind} K @typedef {{ start: K['now'], moves: Move<K>[], hintsAsked: number, hintsShown: number }} Progress
 */

/** @template {Kind} K */
export class Game {
	#room;
	#start;
	/** @type {Turn<K>[]} */
	#turns = [];
	#hintsAsked = 0;
	#hintsShown = 0;

	/** @param {Playable<K>} room @param {K['now']} start */
	constructor(room, start) {
		this.#room = room;
		this.#start = start;
	}

	/** Plays the saved moves again. Throws when the rules don't allow them. @template {Kind} K @param {Playable<K>} room @param {Progress<K>} progress */
	static resume(room, { start, moves, hintsAsked, hintsShown }) {
		const game = new Game(room, start);
		for (const move of moves) game.make(game.turn(move));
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

	/** The situation the player can act in: after a way out, the last one before it. @returns {K['now']} */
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

	/** What a move would do. @param {Move<K>} move @returns {Turn<K>} */
	turn(move) {
		return { move, result: this.#room.rules.act(this.now, move) };
	}

	/** @param {Turn<K>} turn */
	make(turn) {
		const [topic] = this.#hints();
		this.#turns.push(turn);
		if (this.#hints()[0] !== topic) this.#hintsShown = 0;
	}

	/** Takes back the last move and returns what the player was told about it. */
	undo() {
		this.#hintsShown = 0;
		return this.#turns.pop()?.result.said;
	}

	#hints() {
		return this.#room.rules.hint(this.now);
	}

	/** The hints the player has asked for in this situation. */
	get hints() {
		return this.#hints().slice(0, this.#hintsShown);
	}

	get hasMoreHints() {
		return this.#hintsShown < this.#hints().length;
	}

	askHint() {
		this.#hintsAsked++;
		this.#hintsShown++;
	}

	get isWinnable() {
		return winnable(this.#room, this.now);
	}
}
