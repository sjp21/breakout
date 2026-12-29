// What the player works with in one room: the tray of supplies, the spots to point at, and the info box.
import { namesIn } from './lists.js';
import { $, button, el, list, picture } from './page.js';
import { uses } from './solver.js';
import { capitalized, isAvailable } from './turn.js';
/** @import { Computer } from './computer.js' */
/** @import { Game } from './game.js' */
/** @import { Kind, Move, Room, Said, Stock } from './room.ts' */
/** @import { Stage } from './stage.js' */

const NO_WAY_OUT = 'The ship’s computer can’t find a way out with what’s left. Undo a move or two.';

/** @param {Stock} stock */
function stockLabel(stock) {
	if (stock === 'ready') return '';
	if (stock === 'in use') return 'In use';
	return stock ? `${stock} left` : 'None left';
}

/** @param {string} name */
const withoutArticle = (name) => capitalized(name.replace(/^the /, ''));

/** @template {Kind} K */
export class Table {
	#room;
	#game;
	#photos;
	#computer;
	#onChange;
	#scene;
	/** @type {K['item'] | null} */
	#held = null;
	/** @type {K['item'] | null} */
	#explained = null;
	/** @type {{ spot: K['spot'], element: HTMLElement }[]} */
	#buttons = [];
	#busy = false;
	/** The computer has said that there's no way out. */
	#warned = false;

	/**
	 * @param {{ room: Room<K>, game: Game<K>, stage: Stage, computer: Computer, onChange: () => void }} parts
	 *   `onChange` is called whenever there is something new to save
	 */
	constructor({ room, game, stage, computer, onChange }) {
		this.#room = room;
		this.#game = game;
		this.#photos = stage.photograph(room);
		this.#computer = computer;
		this.#onChange = onChange;
		this.#scene = stage.enter(room, game.now);
		$('title').textContent = room.words.title;
		this.#explain(null);
		computer.say(game.log.at(-1) ?? room.words.opening);
		computer.callAttention();
		this.draw();
	}

	get now() {
		return this.#game.now;
	}

	get isOver() {
		return this.#game.isOver;
	}

	get busy() {
		return this.#busy;
	}

	draw() {
		this.#drawTray();
		this.#drawSpots();
		/** @type {HTMLButtonElement} */ ($('undo')).disabled = this.#busy || !this.#game.log.length;
		$('again').classList.toggle('call', this.#warned);
		this.#learn();
	}

	#learn() {
		const { log, hints, hasMoreHints } = this.#game;
		this.#computer.learn({ words: this.#room.words, log, hints, hasMoreHints });
	}

	askHint() {
		this.#game.askHint();
		this.#learn();
		this.#onChange();
	}

	/** @param {K['item']} item */
	#nameOf(item) {
		return this.#room.words.items[item].name;
	}

	#drawTray() {
		$('tray').replaceChildren(
			...namesIn(this.#room.words.items).map((item) => {
				const slot = el('div', 'slot');
				slot.append(this.#itemButton(item), this.#infoButton(item));
				return slot;
			}),
		);
	}

	/** @param {K['item']} item */
	#itemButton(item) {
		const stock = this.#room.rules.stock(this.#game.now, item);
		const element = button({ id: `it-${item}`, className: 'it' }, () => {
			if (this.#busy) return;
			this.#held = this.#held === item ? null : item;
			this.draw();
		});
		element.disabled = !isAvailable(stock);
		element.setAttribute('aria-pressed', String(this.#held === item));
		element.append(
			picture(this.#photos[item]),
			el('span', 'nm', this.#nameOf(item)),
			el('span', 'ct', stockLabel(stock)),
		);
		return element;
	}

	/** @param {K['item']} item */
	#infoButton(item) {
		const element = button({ id: `inf-${item}`, className: 'inf', text: 'i' }, () =>
			this.#explain(this.#explained === item ? null : item),
		);
		element.setAttribute('aria-label', `What ${this.#nameOf(item).toLowerCase()} does`);
		element.setAttribute('aria-expanded', String(this.#explained === item));
		return element;
	}

	/** Opens the info box about one item, or closes it. @param {K['item'] | null} item */
	#explain(item) {
		this.#explained = item;
		$('info').hidden = item === null;
		for (const b of document.querySelectorAll('.inf')) b.setAttribute('aria-expanded', String(b.id === `inf-${item}`));
		if (item === null) return;
		const text = el('div');
		text.append(el('h3', '', this.#nameOf(item)), list(this.#room.words.items[item].info));
		const close = button({ id: 'info-close', className: 'q', text: 'Close' }, () => {
			this.#explain(null);
			$(`inf-${item}`).focus();
		});
		$('info').replaceChildren(picture(this.#photos[item]), text, close);
	}

	#drawSpots() {
		const spots = this.#busy || this.#game.isOver ? [] : this.#room.rules.spots(this.#game.now);
		this.#buttons = spots.map((spot) => ({ spot, element: this.#spotButton(spot) }));
		$('spots').replaceChildren(...this.#buttons.map(({ element }) => element));
		$('spots').classList.toggle('armed', this.#held !== null);
	}

	/** What a click on a spot does now, and what it says. @param {K['spot']} spot @returns {{ label: string, back: boolean, press: () => void }} */
	#action(spot) {
		const { rules, words } = this.#room;
		const { name } = words.spots[spot];
		const { now } = this.#game;
		const held = this.#held;
		if (held !== null) {
			const press = () => void this.#move({ use: held, on: spot });
			return { label: `Use ${this.#nameOf(held)} on ${name}`, back: false, press };
		}
		const back = rules.takeBack(now, spot);
		if (back) {
			const press = () => void this.#move(back);
			return { label: `Take back what you put on ${name}`, back: true, press };
		}
		const press = () =>
			this.#computer.say({ tried: `You look at ${name}`, effect: rules.look(now, spot), spent: null });
		return { label: `Look at ${name}`, back: false, press };
	}

	/** @param {K['spot']} spot */
	#spotButton(spot) {
		const { name, quiet } = this.#room.words.spots[spot];
		const { label, back, press } = this.#action(spot);
		const className = ['sp', quiet ? 'quiet' : '', back ? 'back' : ''].filter(Boolean).join(' ');
		const element = button({ id: `sp-${spot}`, className }, press);
		element.dataset.k = spot;
		element.setAttribute('aria-label', label);
		element.append(el('i'), el('span', '', back ? 'Take back' : withoutArticle(name)));
		return element;
	}

	/** Keeps every button on its spot while the camera moves. */
	followSpots() {
		for (const { spot, element } of this.#buttons) {
			const [x, y] = this.#scene.onPage(spot);
			element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
		}
	}

	#letGo() {
		if (this.#held === null) return;
		this.#held = null;
		this.draw();
	}

	/** Closes the info box or puts the item in hand back. Says whether there was anything to do. @param {'info' | 'item'} what */
	dismiss(what) {
		if (what === 'info') {
			if (this.#explained === null) return false;
			this.#explain(null);
			return true;
		}
		if (this.#held === null || this.#busy) return false;
		this.#letGo();
		return true;
	}

	/** Uses an item by name, as a click on the item and then on the spot would. @param {string} item @param {string} spot */
	async use(item, spot) {
		const use = uses(this.#room, this.#game.now).find(({ use, on }) => use === item && on === spot);
		if (!use) throw Error(`the player can't use ${item} on ${spot} now`);
		await this.#move(use);
	}

	/** @param {Move<K>} move */
	async #move(move) {
		if (this.#busy) return;
		this.#busy = true;
		this.#explain(null);
		const turn = this.#game.turn(move);
		const { result } = turn;
		this.#computer.say({ tried: result.said.tried, effect: '…', spent: null });
		this.draw();
		await this.#scene.play(move, result);
		this.#game.make(turn);
		this.#busy = false;
		const ranOut = this.#held !== null && !isAvailable(this.#room.rules.stock(this.#game.now, this.#held));
		if (ranOut) this.#held = null;
		this.#computer.say(this.#withWarning(result.said));
		this.draw();
		this.#onChange();
	}

	/** What the player reads after a move, with a warning when it used up something that was needed. @param {Said} said @returns {Said} */
	#withWarning(said) {
		if (this.#game.isOver || !said.spent || this.#game.isWinnable) return said;
		this.#warned = true;
		return { ...said, effect: `${said.effect} ${NO_WAY_OUT}` };
	}

	undo() {
		if (this.#busy) return;
		const undone = this.#game.undo();
		if (!undone) return;
		this.#scene.show(this.#game.now, 'at once');
		this.#warned = false;
		this.#computer.say({
			tried: `Undone: ${undone.tried}`,
			effect: 'Everything is back to how it was before that move.',
			spent: null,
		});
		this.draw();
		this.#onChange();
	}
}
