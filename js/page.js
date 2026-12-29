// Small helpers for the elements of the page.
/** @import { Bars } from './stage.js' */

/** @param {string} id */
export function $(id) {
	const element = document.getElementById(id);
	if (!element) throw Error(`the page has no ${id}`);
	return element;
}

/** @template {keyof HTMLElementTagNameMap} T @param {T} tag @param {string} [className] @param {string} [text] */
export function el(tag, className = '', text = '') {
	const element = document.createElement(tag);
	if (className) element.className = className;
	if (text) element.textContent = text;
	return element;
}

/** @param {{ id: string, className: string, text?: string }} look @param {() => void} press */
export function button({ id, className, text }, press) {
	const element = el('button', className, text);
	element.id = id;
	element.onclick = press;
	return element;
}

/** @param {string} src */
export function picture(src) {
	const image = el('img');
	image.src = src;
	image.alt = '';
	return image;
}

/** @param {readonly string[]} lines */
export function list(lines) {
	const ul = el('ul');
	ul.append(...lines.map((line) => el('li', '', line)));
	return ul;
}

/** What the room keeps free for a caption that stands above the supplies. A longer one grows over the room without moving it. */
const CAPTION_HEIGHT = 70;

/** @returns {Bars} */
export function bars() {
	const caption = $('cap').getBoundingClientRect();
	const tray = $('tray').getBoundingClientRect();
	const isStacked = caption.bottom <= tray.top;
	return {
		top: $('ui').hidden ? 0 : $('tools').offsetHeight * 0.8,
		bottom: tray.height + 14 + (isStacked ? CAPTION_HEIGHT : 0),
	};
}
