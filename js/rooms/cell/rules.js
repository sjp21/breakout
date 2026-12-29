// How the cell behaves, as pure logic: no graphics, no clock, no dice except in start(). Contains solutions.
import { namesIn, pick } from '../../lists.js';
import { capitalized, cleared, covered, oneLess, referee, tell } from '../../turn.js';
import { words } from './words.js';
/** @import { Frozen, Move, Rules } from '../../room.ts' */
/** @import { Outcome } from '../../turn.js' */
/** @import { Cell, CellKind, Piece, Rig, Root, RootCondition } from './cell.ts' */

/** @typedef {CellKind['item']} Item */
/** @typedef {CellKind['spot']} Spot */
/** @typedef {Outcome<CellKind>} Caused */

/** @type {Cell['roots']} */
const WHOLE = { top: 'whole', ur: 'whole', lr: 'whole', bot: 'whole', left: 'whole' };
export const ROOTS = namesIn(WHOLE);
const DABS = 2;

/** @type {Frozen<Rig>} */
const SACK_FELL = { sack: 'floor', ring: false, hook: false, cleat: false, hot: false };

/** @param {Spot} spot */
const nameOf = (spot) => words.spots[spot].name;

/** What the thread is tied to. @param {Cell} now */
export function tied({ rig }) {
	if (rig.sack === 'hanging wet') return { ring: true, hook: true, cleat: false };
	if (rig.sack === 'hanging dry') return { ring: rig.ring, hook: true, cleat: false };
	return { ring: rig.ring, hook: rig.hook, cleat: rig.cleat };
}

/** The sack is full of water. @param {Cell} now */
export const soaked = ({ rig }) => rig.sack === 'hanging wet' || rig.sack === 'floor';

/** The thread is hot, so it pulls until the next move. @param {Cell} now */
export const heated = ({ rig }) => rig.sack !== 'hanging dry' && rig.hot;

/** A weight pulls on the door, with nobody touching anything. @param {Cell} now */
export const pulling = ({ rig }) => rig.sack === 'hanging wet';

/** Nothing holds the door any more. @param {Cell} now */
export const loose = ({ holding, roots }) => roots[holding] === 'cut';

/** Something pulls on the door. @param {Cell} now */
export const strained = (now) => heated(now) || pulling(now);

/** The root that holds the door is stretched tight. The other four stay slack. @param {Cell} now */
export const taut = (now) => strained(now) && !loose(now);

/** @param {Cell} now */
const pasteLeft = ({ roots }) => DABS - ROOTS.filter((root) => roots[root] !== 'whole').length;

/** The free end of the thread hangs from the hook. @param {Cell} now */
function endHangs(now) {
	const { hook, cleat } = tied(now);
	return now.rig.sack === 'tray' && hook && !cleat;
}

/** The thread with its heat gone. @param {Frozen<Rig>} rig @returns {Frozen<Rig>} */
const cooled = (rig) => (rig.sack === 'hanging dry' ? rig : { ...rig, hot: false });

/** The thread shrunk tight, or null when an end is free. @param {Frozen<Rig>} rig @returns {Frozen<Rig> | null} */
function shrunk(rig) {
	if (rig.sack === 'hanging wet') return { ...rig, hot: true };
	if (rig.sack === 'hanging dry' || !rig.ring || !rig.cleat) return null;
	return { ...rig, ring: true, cleat: true, hot: true };
}

/** @param {Cell} now @param {Root} root @param {RootCondition} condition @returns {Cell} */
const withRoot = (now, root, condition) => ({ ...now, roots: { ...now.roots, [root]: condition } });

/**
 * The thread tied differently. A dry sack comes off it, and goes back into the tray.
 * @param {Cell} now @param {Partial<ReturnType<typeof tied>>} change @returns {Cell}
 */
function retied(now, change) {
	const sack = now.rig.sack === 'floor' ? 'floor' : 'tray';
	return { ...now, rig: { sack, ...tied(now), ...change, hot: false } };
}

// Each item, on the real door

/** @param {Cell} now @returns {Caused} */
function tieRing(now) {
	const { rig } = now;
	const ring = !tied(now).ring;
	if (rig.sack === 'hanging wet') {
		const effect = 'You untie the handle, and the sack drags the thread down with it. It hits the floor hard.';
		return { event: 'drop', now: { ...now, rig: SACK_FELL }, effect };
	}
	const effect = ring ? 'The thread is tied to the handle.' : 'You untie the thread from the handle.';
	if (rig.sack === 'hanging dry') return { event: 'tie', now: { ...now, rig: { ...rig, ring } }, effect };
	return { event: 'tie', now: retied(now, { ring }), effect };
}

/** @param {Cell} now @returns {Caused} */
function tieHook(now) {
	const hook = !tied(now).hook;
	if (pulling(now)) return { event: 'strain', now, effect: 'There’s far too much weight on it to unhook.' };
	const down =
		now.rig.sack === 'hanging dry' ? 'You take the thread and the sack down.' : 'You take the thread off the hook.';
	return { event: 'tie', now: retied(now, { hook }), effect: hook ? 'The thread now runs over the hook.' : down };
}

/** @param {Cell} now @returns {Caused} */
function tieCleat(now) {
	const cleat = !tied(now).cleat;
	if (pulling(now)) {
		return { event: 'strain', now, effect: 'The end is tied to the sack, and you can’t lift the sack.' };
	}
	const effect = cleat ? 'The end is tied off at the cleat.' : 'You untie the thread from the cleat.';
	return { event: 'tie', now: retied(now, { cleat }), effect };
}

/** @param {Cell} now @param {Spot} spot @returns {Caused} */
function useThread(now, spot) {
	if (spot === 'ring') return tieRing(now);
	if (spot === 'hook') return tieHook(now);
	if (spot === 'cleat') return tieCleat(now);
	const effect = ROOTS.includes(spot)
		? 'There’s nothing here to tie it to. It’s grown tight against the slab.'
		: 'You retie the knot. Nothing changes.';
	return { event: 'touch', now, effect };
}

/** @param {Cell} now @param {Spot} spot @returns {Caused} */
function useSack(now, spot) {
	if (endHangs(now) && (spot === 'end' || spot === 'thread')) {
		return {
			event: 'hang',
			now: { ...now, rig: { sack: 'hanging dry', ring: tied(now).ring } },
			effect: 'The sack hangs from the thread. It’s so light that the line stays slack.',
		};
	}
	const effect = 'You hold the sack against it. It weighs next to nothing, so nothing happens.';
	return { event: 'touch', now, effect };
}

/** @param {Cell} now @param {Spot} spot @returns {Caused} */
function usePaste(now, spot) {
	if (!ROOTS.includes(spot)) {
		return { event: 'touch', now, effect: 'It wouldn’t do much here, so you scrape it back into the tin.' };
	}
	if (now.roots[spot] !== 'whole') return { event: 'touch', now, effect: 'That root is already coated.' };
	const next = withRoot(now, spot, 'coated');
	return {
		event: 'paste',
		now: next,
		effect: 'That root goes still and dull. The paste has set for good.',
		spent: `1 dab of paste, ${pasteLeft(next)} left`,
	};
}

/** @param {Cell} before @param {Spot} spot @returns {Caused} */
function useWater(before, spot) {
	const now = { ...before, water: oneLess(before.water) };
	const spent = `1 pour of water, ${now.water} left`;
	if (spot !== 'sack') {
		return { event: 'pour', now, effect: 'The water runs down and pools on the floor.', spent };
	}
	if (soaked(now)) {
		const effect = 'The pebbles are already full. The water runs off onto the floor.';
		return { event: 'pour', now, effect, spent };
	}
	if (!tied(now).ring) {
		const effect =
			'The pebbles drink and turn enormously heavy. With nothing holding the other end, the sack drags the thread down.';
		return { event: 'drop', now: { ...now, rig: SACK_FELL }, effect, spent };
	}
	if (loose(now)) {
		const effect = 'The sack plunges. No root is holding the door now, so it tears free.';
		return { ending: 'plug', effect, spent };
	}
	const root = nameOf(now.holding);
	const effect = `The pebbles drink and turn enormously heavy. The door lurches forward, then ${root} snaps straight and holds it.`;
	return { event: 'soak', now: { ...now, rig: { sack: 'hanging wet', hot: false } }, effect, spent };
}

/** @param {Cell} now @param {Root} root @param {boolean} pulled @returns {Caused} */
function cutRoot(now, root, pulled) {
	const holds = root === now.holding;
	if (holds && pulled) {
		const effect =
			'The pull yanks the cut ends apart before they can grow back together. Nothing else holds the door, and it tears free.';
		return { ending: 'plug', effect };
	}
	if (now.roots[root] === 'whole') {
		return holds
			? {
					event: 'cutTwitch',
					now,
					effect:
						'The door shudders as you cut. But the two ends still touch, and three seconds later they’ve grown back together.',
				}
			: {
					event: 'cutHeal',
					now,
					effect:
						'You cut right through, and the door doesn’t move. The two ends still touch, and three seconds later they’ve grown back together.',
				};
	}
	const cut = withRoot(now, root, 'cut');
	return holds
		? {
				event: 'cutLoose',
				now: cut,
				effect:
					'You cut right through, and the ends can’t grow back. The door drops a little in its frame. It’s loose, but very heavy.',
			}
		: {
				event: 'cutOpen',
				now: cut,
				effect:
					'You cut right through, and the ends can’t grow back. The door doesn’t move. This root wasn’t holding it.',
			};
}

/** @param {Cell} now @returns {Caused} */
function heatThread(now) {
	const rig = shrunk(now.rig);
	if (!rig) {
		const effect = 'The thread shrinks fast. The loose end whips up, with nothing to pull against.';
		return { event: 'shrinkFree', now, effect };
	}
	if (loose(now)) {
		return { ending: 'plug', effect: 'The thread shrinks and hauls the loose door right out of the wall.' };
	}
	const root = capitalized(nameOf(now.holding));
	const effect = `The thread shrinks and hauls on the door. ${root} snaps straight and holds it. The thread is still tight, but it’s cooling.`;
	return { event: 'shrink', now: { ...now, rig }, effect };
}

/** @param {Cell} now @returns {Caused} */
function drySack(now) {
	const { rig } = now;
	const effect = 'Steam pours off the pebbles. They’re dry, pale and weightless again.';
	if (rig.sack === 'hanging wet') {
		return { event: 'dry', now: { ...now, rig: { sack: 'hanging dry', ring: true } }, effect };
	}
	return { event: 'dry', now: { ...now, rig: { sack: 'tray', ...tied(now), hot: false } }, effect };
}

/** @param {Cell} now @param {Spot} spot @param {boolean} pulled @returns {Caused} */
function useTorch(now, spot, pulled) {
	if (ROOTS.includes(spot)) return cutRoot(now, spot, pulled);
	if (spot === 'thread') return heatThread(now);
	if (spot === 'sack' && soaked(now)) return drySack(now);
	return { event: 'scorch', now, effect: 'It glows for a moment, then cools. No harm done.' };
}

/** Pulls hard on the door for a moment. @param {Cell} now @param {string} whenLoose @param {(root: string) => string} whenHeld @returns {Caused} */
const heave = (now, whenLoose, whenHeld) =>
	loose(now)
		? { event: 'strain', now, effect: whenLoose }
		: { event: 'tug', now, effect: whenHeld(nameOf(now.holding)) };

/** @param {Cell} now */
const wrenchRing = (now) =>
	heave(
		now,
		'The loose door slides a finger’s width, then slumps back. It’s too heavy to move by hand.',
		(root) =>
			`You heave on the handle. The door shifts a finger’s width, then ${root} goes tight and stops it. The other four stay slack.`,
	);

/** @param {Cell} now @returns {Caused} */
const wrenchThread = (now) =>
	shrunk(now.rig)
		? heave(
				now,
				'You lever the thread tighter. The door slides a little, then slumps back.',
				(root) => `You lever the thread tighter. The door shifts, then ${root} goes tight and stops it.`,
			)
		: { event: 'touch', now, effect: 'There’s no tension in it to work with.' };

/** @param {Cell} now @param {Spot} spot @returns {Caused} */
function useWrench(now, spot) {
	if (spot === 'ring') return wrenchRing(now);
	if (spot === 'thread') return wrenchThread(now);
	if (ROOTS.includes(spot)) {
		return { event: 'scrape', now, effect: 'The wrench skids off and leaves a scratch. The scratch fades.' };
	}
	return { event: 'hit', now, effect: 'A dull clang. Nothing changes.' };
}

/** @type {{ readonly [I in Item]: (now: Cell, spot: Spot, pulled: boolean) => Caused }} */
const USE = {
	thread: useThread,
	sack: useSack,
	paste: usePaste,
	water: useWater,
	torch: useTorch,
	wrench: useWrench,
};

// Each item, on the loose piece of root

const FRESH = 'You pick up a fresh piece. ';
/** What can sit on the piece and come off again. */
const ON_PIECE = { paste: 'the grey paste', thread: 'the thread', pebble: 'the pebble' };

/** @param {Piece} piece */
const cover = (piece) => (piece === 'paste' || piece === 'thread' || piece === 'pebble' ? ON_PIECE[piece] : null);

/** @param {Cell} now @returns {Caused} */
function torchPiece(now) {
	const { piece } = now;
	if (piece === 'paste') {
		const effect = 'The paste ignores the flame. The stone under it splits, and this time the cut stays open.';
		return { event: 'chipCutOpen', now: { ...now, piece: 'cut open' }, effect };
	}
	if (piece === 'cut open') {
		return { event: 'chipCutOpen', now, effect: 'The cut is already open. It stays that way.' };
	}
	if (piece === 'thread') {
		const effect = 'The thread shrinks hard in the heat and snaps the piece in two.';
		return { event: 'chipCrush', now: { ...now, piece: 'crushed' }, effect };
	}
	const effect = 'The flame cuts straight through. Three seconds later, the cut has closed.';
	return { event: 'chipHeal', now: { ...now, piece: 'bare' }, effect: (piece === 'crushed' ? FRESH : '') + effect };
}

/** A piece the player can go on with, and what they are told if it's a new one. @param {Cell} now */
function wholePiece(now) {
	const broken = now.piece === 'crushed' || now.piece === 'cut open';
	/** @type {Cell} */
	const next = broken ? { ...now, piece: 'bare' } : now;
	return { next, note: broken ? FRESH : '' };
}

/** @param {Cell} now @returns {Caused} */
function wetPiece(now) {
	const { next, note } = wholePiece(now);
	if (next.piece === 'pebble') {
		const effect = 'The pebble drinks a single drop, turns dark, and crushes the piece under its new weight.';
		return { event: 'chipCrush', now: { ...next, piece: 'crushed' }, effect };
	}
	return { event: 'chipSplash', now: next, effect: `${note}The water runs off. Nothing else happens.` };
}

/** @param {Cell} now @returns {Caused} */
function hitPiece(now) {
	const { next, note } = wholePiece(now);
	if (next.piece === 'paste') return { event: 'chipHit', now, effect: 'You leave a dent in the paste. It holds.' };
	if (cover(next.piece)) return { event: 'chipHit', now, effect: 'You knock it. Nothing happens.' };
	return { event: 'chipHit', now: next, effect: `${note}You leave a dent. It fills itself in.` };
}

/** @param {keyof typeof ON_PIECE} piece @param {string} effect @returns {(now: Cell) => Caused} */
const putOnPiece = (piece, effect) => (now) => {
	const { next, note } = wholePiece(now);
	const old = cover(next.piece);

	return { event: 'chipPut', now: { ...next, piece }, effect: (old ? cleared(old) : note) + effect };
};

/** @type {{ readonly [I in Item]: (now: Cell) => Caused }} */
const TEST = {
	thread: putOnPiece('thread', 'You wrap a short strand around it. It hangs loose.'),
	sack: putOnPiece('pebble', 'You set one pebble on top. It weighs nothing.'),
	paste: putOnPiece('paste', 'A smear of paste goes on. The stone under it stops moving.'),
	water: wetPiece,
	torch: torchPiece,
	wrench: hitPiece,
};

/** What an item really touches: whatever already sits on the spot, then the spot itself. @param {Cell} now @param {Item} item @param {Spot} spot */
function target({ piece }, item, spot) {
	const place = nameOf(spot);
	const touches = item === 'torch' || item === 'wrench' || item === 'water';
	if (spot !== 'chip' || !touches) return place;
	if (piece === 'cut open') return 'the cut piece of root';
	return covered(cover(piece), place);
}

// The rules

/** @param {Cell} now @returns {readonly Spot[]} */
function spots(now) {
	const { ring, hook, cleat } = tied(now);
	/** @type {Spot[]} */
	const here = ['ring', ...ROOTS, 'hook', 'cleat', 'chip'];
	if (now.rig.sack !== 'tray') here.push('sack');
	if (endHangs(now)) here.push('end');
	if (ring && (hook || cleat)) here.push('thread');
	return here;
}

/** @param {Cell} now @param {Item} item */
function stock(now, item) {
	if (item === 'paste') return pasteLeft(now);
	if (item === 'water') return now.water;
	return item === 'sack' && now.rig.sack !== 'tray' ? 'in use' : 'ready';
}

/** @param {Cell} now @param {Spot} spot @returns {Move<CellKind> | null} */
function takeBack(now, spot) {
	if (spot === 'ring' || spot === 'hook' || spot === 'cleat')
		return tied(now)[spot] ? { use: 'thread', on: spot } : null;
	return spot === 'sack' && now.rig.sack === 'hanging dry' ? { take: 'sack', from: spot } : null;
}

/** @param {Cell} now @param {Spot} spot */
function look(now, spot) {
	if (ROOTS.includes(spot)) {
		if (now.roots[spot] === 'cut') return 'Cut through, with paste on both ends. It can’t grow back.';
		if (taut(now)) {
			return spot === now.holding
				? 'Stretched tight and shedding dust. This one is holding the door.'
				: 'Slack. It isn’t holding anything.';
		}
		if (now.roots[spot] === 'coated') return 'Coated in paste. The stone underneath has stopped growing.';
	}
	return words.spots[spot].look;
}

/** @param {Cell} now @returns {readonly [string, string, string]} */
function hint(now) {
	const { ring, cleat } = tied(now);
	if (loose(now)) {
		return [
			'The door is loose. Now it’s a weight problem.',
			'Two of your supplies can pull far harder than you can. Check their info icons.',
			'Tie the thread to the handle and the cleat, then heat it. Or hang the sack from the hook and soak it.',
		];
	}
	if (pulling(now)) {
		return [
			'You have all the pull you need. One root is still holding on.',
			'With that weight on the line, a cut doesn’t have to stay open for long.',
			'Look for the root that’s stretched tight, then cut it with the torch.',
		];
	}
	if (ring && cleat) {
		return [
			'The thread is ready to pull. Its info icon says what sets it off.',
			'After heating, the thread stays tight for one more move.',
			'Heat the thread, then cut the root that goes tight straight away.',
		];
	}
	return [
		'Only one of the five roots is holding the door. They look the same until something pulls on it.',
		'Cuts close in three seconds. Either stop them closing, or have something pulling when you cut.',
		'Tie the thread to the handle, then run it to the hook or the cleat. The info icons say what makes it pull.',
	];
}

/** The thread cools a move after it was heated. @param {Cell} now @returns {Cell} */
const later = (now) => ({ ...now, rig: cooled(now.rig) });

/** @type {Rules<CellKind>['act']} */
const act = referee(
	{ spots, stock, takeBack },
	{
		use(now, { use, on }) {
			const tried = `${words.items[use].name} on ${target(now, use, on)}`;
			return tell(tried, on === 'chip' ? TEST[use](later(now)) : USE[use](later(now), on, strained(now)));
		},
		take(now) {
			const effect = 'The sack is off the thread again.';
			return tell('You take back the chalky pebbles', { event: 'take', now: retied(later(now), {}), effect });
		},
	},
);

/** @type {Rules<CellKind>} */
export const rules = {
	start: (random) => ({
		holding: pick(ROOTS, random),
		roots: WHOLE,
		rig: { sack: 'tray', ring: false, hook: false, cleat: false, hot: false },
		water: 2,
		piece: 'bare',
	}),
	spots,
	stock,
	act,
	takeBack,
	look,
	hint,
	gist: ({ piece, ...rest }) => rest,
};
