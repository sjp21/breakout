// The ship's computer: what it says after every move, and its panel with files, log and hints.
import { $, button, el, list } from './page.js';
/** @import { Said, Words, Kind } from './room.ts' */

const TABS = /** @type {const} */ (['files', 'log', 'hint']);
/** @typedef {typeof TABS[number]} Tab */

/**
 * What the computer knows about the game right now.
 * @typedef {{ words: Pick<Words<Kind>, 'files' | 'items'>, log: readonly Said[], hints: readonly string[], hasMoreHints: boolean }} Known
 */

/** @param {string} className @param {string} title @param {...Node} content */
function article(className, title, ...content) {
	const element = el('article', className);
	element.append(el('h3', '', title), ...content);
	return element;
}

export class Computer {
	/** @type {Tab} */
	#tab = 'files';
	/** @type {Known | null} */
	#known = null;
	#askHint;

	/** @param {() => void} askHint */
	constructor(askHint) {
		this.#askHint = askHint;
		$('open').onclick = () => this.#open(!this.isOpen);
		$('close').onclick = () => this.close();
		for (const tab of TABS) {
			$(`tab-${tab}`).onclick = () => {
				this.#tab = tab;
				this.#draw();
			};
		}
	}

	/** The caption under the room. @param {Said} said */
	say({ tried, effect, spent }) {
		$('tried').textContent = tried;
		$('effect').textContent = effect;
		$('spent').hidden = !spent;
		$('spent').textContent = spent ? `Used up: ${spent}` : '';
	}

	/** @param {Known} known */
	learn(known) {
		this.#known = known;
		this.#draw();
	}

	/** Lights the dot that says there is something to read. */
	callAttention() {
		$('dot').hidden = false;
	}

	get isOpen() {
		return !$('ship').hidden;
	}

	close() {
		this.#open(false);
		$('open').focus();
	}

	/** @param {boolean} open */
	#open(open) {
		$('ship').hidden = !open;
		$('open').setAttribute('aria-expanded', String(open));
		if (!open) return;
		$('dot').hidden = true;
		this.#draw();
	}

	#draw() {
		if (!this.#known) return;
		for (const tab of TABS) $(`tab-${tab}`).setAttribute('aria-pressed', String(this.#tab === tab));
		const pages = { files: files, log: log, hint: (/** @type {Known} */ known) => this.#hints(known) };
		$('body').replaceChildren(...pages[this.#tab](this.#known));
	}

	/** @param {Known} known */
	#hints({ hints, hasMoreHints }) {
		const intro = 'I can point you in the right direction. Each hint says a little more than the last.';
		const shown = hints.length ? hints.map((hint) => el('p', 'say', hint)) : [el('p', 'mut', intro)];
		if (!hasMoreHints) return shown;
		const text = hints.length ? 'Tell me more' : 'Give me a hint';
		return [...shown, button({ id: 'hint-more', className: 'go', text }, this.#askHint)];
	}
}

/** @param {Known} known */
function files({ words }) {
	return [
		...words.files.map(({ title, text }) => article('file', title, el('p', '', text))),
		...Object.values(words.items).map(({ name, info }) => article('file', name, list(info))),
	];
}

/** @param {Known} known */
function log({ log }) {
	if (!log.length) return [el('p', 'mut', 'Everything you try will be listed here.')];
	return log
		.map(({ tried, effect, spent }) => {
			const lost = spent ? [el('p', 'lost', `Used up: ${spent}`)] : [];
			return article('try', tried, el('p', '', effect), ...lost);
		})
		.reverse();
}
