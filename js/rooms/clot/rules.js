// How the clot behaves, as pure logic: no graphics, no clock, no dice except in start(). Contains solutions.
import { namesIn, pick } from '../../lists.js';
import { capitalized, cleared, covered, oneLess, referee, tell } from '../../turn.js';
import { veins, words } from './words.js';
/** @import { Result, Rules } from '../../room.ts' */
/** @import { Outcome } from '../../turn.js' */
/** @import { Clot, ClotKind, Jobs, Placed, Scrap, Vein } from './clot.ts' */

/** @typedef {ClotKind['item']} Item */
/** @typedef {ClotKind['spot']} Spot */
/** @typedef {Outcome<ClotKind>} Caused */
/** @typedef {'clot' | Vein} Place */
/** @typedef {Extract<Clot, { supply: { is: 'open' } }>} Fed */

export const VEINS = namesIn(veins);
export const SPOTS = namesIn(words.spots);

/** Every way to share out the jobs, grouped by the job of the right vein. @type {readonly (readonly Jobs[])[]} */
const DEALS = [
	[
		{ supply: 'vr', drain: 'vc', flutter: 'vl' },
		{ supply: 'vr', drain: 'vl', flutter: 'vc' },
	],
	[
		{ supply: 'vl', drain: 'vr', flutter: 'vc' },
		{ supply: 'vc', drain: 'vr', flutter: 'vl' },
	],
	[
		{ supply: 'vl', drain: 'vc', flutter: 'vr' },
		{ supply: 'vc', drain: 'vl', flutter: 'vr' },
	],
];

const MOSSY = /** @type {const} */ ({ is: 'full of moss' });
const THINGS = { lump: 'the black lump', clay: 'the red clay', moss: 'the moss' };

/** @param {Spot} spot */
const nameOf = (spot) => words.spots[spot].name;

/** @param {Clot} now @param {Vein} vein */
export function job({ jobs }, vein) {
	if (vein === jobs.supply) return 'supply';
	return vein === jobs.drain ? 'drain' : 'flutter';
}

/** Fluid still flows into the clot. @param {Clot} now @returns {now is Fed} */
export const fed = (now) => now.supply.is === 'open';

/** @param {Clot} now @param {Place} place */
const partAt = (now, place) => (place === 'clot' ? now.clot : now[job(now, place)]);

/** @param {Clot} now @param {Place} place */
export function on(now, place) {
	const part = partAt(now, place);
	return part.is === 'full of moss' ? 'moss' : part.on;
}

/** @param {Clot} now @param {Place} place */
export const frozen = (now, place) => partAt(now, place).is === 'frozen';

/** Puts a thing on a place, or clears it away. A lump doesn't stick to ice, and moss leaves no room. @param {Clot} now @param {Place} place @param {Placed} thing @returns {Clot} */
function lay(now, place, thing) {
	const part = place === 'clot' ? place : job(now, place);
	if (part === 'drain') return { ...now, drain: { is: 'open', on: thing } };
	if (part === 'flutter') return { ...now, flutter: { is: 'open', on: thing } };
	if (part === 'supply' && fed(now)) return { ...now, supply: { is: 'open', on: thing } };
	if (part === 'clot' && now.clot.is === 'soft') return { ...now, clot: { is: 'soft', on: thing } };
	if (fed(now) || thing === 'lump') throw Error(`${thing} can’t be on ${place}`);
	return part === 'clot'
		? { ...now, clot: { ...now.clot, on: thing } }
		: { ...now, supply: { is: 'frozen', on: thing } };
}

// Each item, on the clot or a vein

/** @param {Clot} now @param {keyof typeof THINGS} thing @returns {Caused} */
function noRoom(now, thing) {
	return { event: 'touch', now, effect: `There’s no room. ${capitalized(THINGS[thing])} is already there.` };
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function useLump(now, place) {
	const here = on(now, place);
	if (here !== 'nothing') return noRoom(now, here);
	if (frozen(now, place)) {
		return { event: 'touch', now, effect: 'It’s already frozen solid, so you keep the lump.' };
	}
	const lump = oneLess(now.lump);
	return {
		event: 'put',
		now: { ...lay(now, place, 'lump'), lump },
		effect: 'The lump sticks. Frost creeps out a little way around it.',
		spent: `1 black lump, ${lump} left`,
	};
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function useClay(now, place) {
	const here = on(now, place);
	if (here !== 'nothing') return noRoom(now, here);
	return {
		event: 'put',
		now: { ...lay(now, place, 'clay'), clay: 0 },
		effect: 'The clay sticks. It trembles for a moment, then goes still.',
		spent: 'Your red clay, none left',
	};
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function useMoss(now, place) {
	const here = on(now, place);
	if (here !== 'nothing') return noRoom(now, here);
	if (frozen(now, place)) {
		const ice = place === 'clot' ? 'The clot is hard as glass.' : 'The vein is frozen solid.';
		return { event: 'touch', now, effect: `${ice} There’s nothing for the moss to drink, so you take it back.` };
	}
	return { ...(place === 'clot' ? drainClot(now) : drainVein(now, place)), spent: 'Your dry moss, none left' };
}

/** @param {Clot} now @returns {Caused} */
function drainClot(now) {
	if (fed(now)) {
		const effect = 'The moss drinks until it’s full. The clot dips, then fills itself back up.';
		return { event: 'drinkClot', now: { ...now, moss: 0 }, effect };
	}
	const effect = 'The moss drinks and drinks. With nothing to refill it, the clot shrivels to a skin.';
	return { ending: 'shrivel', effect };
}

/** @param {Clot} now @param {Vein} vein @returns {Caused} */
function drainVein(now, vein) {
	const part = job(now, vein);
	if (part === 'supply') {
		const effect =
			'The moss swells fat and the vein goes flat. Nothing comes back out of the clot to refill it. The clot stops pulsing.';
		return { event: 'drinkSupply', now: { ...now, moss: 0, supply: MOSSY }, effect };
	}
	/** @type {Clot} */
	const next = part === 'drain' ? { ...now, moss: 0, drain: MOSSY } : { ...now, moss: 0, flutter: MOSSY };
	if (fed(now)) {
		const effect =
			'The moss swells fat and the vein goes flat. Then fluid runs back out of the clot and fills it again.';
		return { event: 'drinkVein', now: next, effect };
	}
	const effect = 'The moss swells fat and the vein goes flat. It wasn’t feeding the clot, so nothing else changes.';
	return { event: 'drinkDry', now: next, effect };
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function useTorch(now, place) {
	const part = partAt(now, place);
	const here = on(now, place);
	if (here === 'lump') {
		const spent = 'The black lump burned away';
		return { ...(place === 'clot' ? freezeClot(now) : freezeVein(now, place)), spent };
	}
	if (part.is === 'frozen') return place === 'clot' ? meltClot(now) : meltSupply(now, part.on);
	const effect =
		here === 'clay'
			? 'The clay dries a little. It’s still trembling.'
			: 'It sizzles and shrinks back, then closes over.';
	return { event: 'scorchClot', now, effect };
}

/** @param {Clot} now @returns {Caused} */
function freezeClot(now) {
	if (fed(now)) {
		const effect =
			'The lump burns cold and blue. The clot turns to glass, then something warm flows in and softens it again.';
		return { event: 'freezeThaw', now: lay(now, 'clot', 'nothing'), effect };
	}
	const effect = 'The lump burns cold and blue. The clot turns to glass from edge to edge, and stays frozen.';
	return { event: 'freeze', now: { ...now, clot: { is: 'frozen', cracked: false, on: 'nothing' } }, effect };
}

/** @param {Clot} now @param {Vein} vein @returns {Caused} */
function freezeVein(now, vein) {
	if (job(now, vein) === 'supply') {
		const effect =
			'The lump burns cold and blue, and the vein freezes solid. Nothing warm comes back out of the clot to thaw it. The clot stops pulsing.';
		return { event: 'freezeSupply', now: { ...now, supply: { is: 'frozen', on: 'nothing' } }, effect };
	}
	const next = lay(now, vein, 'nothing');
	if (fed(now)) {
		const effect = 'The vein frosts over. Then warm fluid runs back out of the clot and thaws it.';
		return { event: 'freezeVein', now: next, effect };
	}
	const effect =
		'The vein frosts over, then slowly thaws in the warm air. It wasn’t feeding the clot, so nothing else changes.';
	return { event: 'freezeDry', now: next, effect };
}

/** @param {Clot} now @returns {Caused} */
function meltClot(now) {
	const soft = /** @type {const} */ ({ is: 'soft', on: now.clot.on });
	return {
		event: 'thaw',
		now: { ...now, clot: soft },
		effect: 'The ice melts under the flame. The clot is soft again.',
	};
}

/** @param {Clot} now @param {Placed} thing @returns {Caused} */
function meltSupply(now, thing) {
	const effect = frozen(now, 'clot')
		? 'The ice melts and the vein fills again. Warm fluid pours into the clot, and it thaws too.'
		: 'The ice melts and the vein fills again. The clot starts pulsing.';
	return {
		event: 'thawVein',
		now: { ...now, supply: { is: 'open', on: thing }, clot: { is: 'soft', on: now.clot.on } },
		effect,
	};
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function useWrench(now, place) {
	if (on(now, place) === 'clay') return { ...hitClay(now, place), spent: 'Your red clay' };
	if (place === 'clot' && !fed(now) && now.clot.is === 'frozen') {
		const effect = 'A crack runs across the frozen clot. You’d need a much harder hit to break it.';
		return { event: 'crack', now: { ...now, clot: { ...now.clot, cracked: true } }, effect };
	}
	if (frozen(now, place)) return { event: 'hit', now, effect: 'It rings like stone. The vein stays frozen.' };
	return { event: 'thud', now, effect: 'The wrench bounces off. It’s like hitting a pillow.' };
}

/** @param {Clot} now @param {Place} place @returns {Caused} */
function hitClay(now, place) {
	const next = lay(now, place, 'nothing');
	if (place === 'clot') {
		if (frozen(now, place)) {
			const effect = 'The clay swallows the knock, waits, and gives back a far bigger one. The clot shatters.';
			return { ending: 'shatter', effect };
		}
		const effect = 'The clay gives back a far bigger knock. The clot ripples all over and swallows it.';
		return { event: 'boom', now: next, effect };
	}
	const effect = frozen(now, place)
		? 'The clay gives back a far bigger knock. Ice chips fly off, but the vein stays frozen.'
		: 'The clay gives back a far bigger knock. The vein splits, then closes up again.';
	return { event: 'boom', now: next, effect };
}

/** @type {{ readonly [I in Item]: (now: Clot, place: Place) => Caused }} */
const USE = { lump: useLump, clay: useClay, moss: useMoss, torch: useTorch, wrench: useWrench };

// Each item, on the scrap

/** What sits on the scrap. @param {Pick<Clot, 'scrap'>} now */
export function onScrap({ scrap }) {
	if (scrap === 'drunk') return 'moss';
	return scrap === 'lump' || scrap === 'clay' ? scrap : 'nothing';
}

/** @param {Clot} now @returns {Caused} */
function torchScrap(now) {
	const { scrap } = now;
	if (scrap === 'clay') {
		return { event: 'scrapScorch', now, effect: 'The clay dries a little. It’s still trembling.' };
	}
	if (scrap === 'drunk') {
		const effect = 'The full moss hisses and steams. The scrap under it stays shriveled.';
		return { event: 'scrapScorch', now, effect };
	}
	if (scrap === 'lump') {
		const effect = 'The lump burns with a cold blue flame. The scrap turns to glass and stays that way.';
		return { event: 'scrapFreeze', now: { ...now, scrap: 'frozen' }, effect };
	}
	const effect = 'It sizzles, shrinks back and goes soft again.';
	return { event: 'scrapScorch', now: { ...now, scrap: 'bare' }, effect };
}

/** @param {Clot} now @returns {Caused} */
function hitScrap(now) {
	const { scrap } = now;
	if (scrap === 'clay') {
		const effect = 'The clay swallows the knock. A moment later, it gives back a much bigger one.';
		return { event: 'scrapPop', now: { ...now, scrap: 'bare' }, effect };
	}
	if (scrap === 'frozen' || scrap === 'cracked') {
		const effect = 'It chips and cracks, but it doesn’t break.';
		return { event: 'scrapCrack', now: { ...now, scrap: 'cracked' }, effect };
	}
	if (scrap === 'lump') {
		return { event: 'scrapHit', now, effect: 'The wrench bounces off the lump. The scrap wobbles.' };
	}
	if (scrap === 'drunk') return { event: 'scrapHit', now, effect: 'A dull squelch. The moss stays full.' };
	return { event: 'scrapHit', now, effect: 'The wrench bounces. The scrap wobbles.' };
}

/** @param {ClotKind['event']} event @param {Scrap} scrap @param {string} effect @returns {(now: Clot) => Caused} */
const putOnScrap = (event, scrap, effect) => (now) => {
	const old =
		now.scrap === 'lump' || now.scrap === 'clay' ? cleared(THINGS[now.scrap]) : 'You tear off a fresh scrap. ';
	return { event, now: { ...now, scrap }, effect: (now.scrap === 'bare' ? '' : old) + effect };
};

/** @type {{ readonly [I in Item]: (now: Clot) => Caused }} */
const TEST = {
	lump: putOnScrap('scrapPut', 'lump', 'You set a crumb of the black stuff on the scrap. It’s cold to hold.'),
	clay: putOnScrap('scrapPut', 'clay', 'You press a pinch of clay on. It trembles.'),
	moss: putOnScrap('scrapDrink', 'drunk', 'A tuft of moss swells up fat. The scrap shrivels to a skin.'),
	torch: torchScrap,
	wrench: hitScrap,
};

/** What an item really touches: whatever already sits on the spot, then the spot itself. @param {Clot} now @param {Item} item @param {Spot} spot */
function target(now, item, spot) {
	const name = nameOf(spot);
	if (spot === 'scrap') {
		if (item !== 'torch' && item !== 'wrench') return name;
		if (now.scrap === 'frozen' || now.scrap === 'cracked') return `the ${now.scrap} scrap of clot`;
	}
	const here = spot === 'scrap' ? onScrap(now) : on(now, spot);
	if (here !== 'nothing') return covered(THINGS[here], name);
	return spot !== 'scrap' && frozen(now, spot) ? name.replace('the ', 'the frozen ') : name;
}

// The rules

/** What sits here that can come off again. @param {Clot} now @param {Spot} spot */
function takeBack(now, spot) {
	if (spot === 'scrap') return null;
	const here = on(now, spot);
	return here === 'lump' || here === 'clay' ? { take: here, from: spot } : null;
}

/** @param {Clot} now @param {{ take: 'lump' | 'clay', from: Place }} move @returns {Result<ClotKind>} */
function take(now, { take: thing, from }) {
	const next = lay(now, from, 'nothing');
	return tell(`You take ${THINGS[thing]} off ${nameOf(from)}`, {
		event: 'take',
		now: thing === 'clay' ? { ...next, clay: 1 } : { ...next, lump: now.lump === 0 ? 1 : 2 },
		effect: 'You have it back, as good as new.',
	});
}

/** @param {Clot} now @param {Spot} spot */
function look(now, spot) {
	const usual = words.spots[spot].look;
	if (spot === 'scrap') return usual;
	if (spot === 'clot') return frozen(now, spot) ? 'Frozen hard, like glass.' : usual;
	const supplies = job(now, spot) === 'supply';
	if (frozen(now, spot)) {
		return 'Frozen solid. Nothing gets through to the clot, and nothing warm comes back to thaw it.';
	}
	if (on(now, spot) === 'moss') {
		return supplies
			? 'The moss is full and the vein is flat. Nothing refills it.'
			: 'The moss is full. The clot keeps this vein filled.';
	}
	return fed(now) ? usual : 'It hangs still. No more fluid comes out of the clot.';
}

/** @param {Clot} now @returns {readonly [string, string, string]} */
function hint(now) {
	if (frozen(now, 'clot')) {
		return [
			'It’s brittle now, but the wrench alone isn’t enough.',
			'One of your supplies gives back more than it gets.',
			'Press the clay onto the clot, then hit it with the wrench.',
		];
	}
	if (!fed(now)) {
		const hasLump = now.lump > 0 || on(now, 'clot') === 'lump';
		return [
			'Nothing is refilling the clot now.',
			'It can’t recover from being frozen, or from being drunk dry.',
			hasLump ? 'Put a black lump on the clot and light it.' : 'Put the moss on the clot.',
		];
	}
	return [
		'Watch the clot and the veins together. They don’t all swell at the same moment.',
		'Only one vein feeds the clot. It gets thinner while the clot swells.',
		`Stop the flow in ${nameOf(now.jobs.supply)}. Cold would do it. So would something thirsty.`,
	];
}

/** @type {Pick<Rules<ClotKind>, 'spots' | 'stock'>} */
const { spots, stock } = {
	spots: () => SPOTS,
	stock: (now, item) => (item === 'torch' || item === 'wrench' ? 'ready' : now[item]),
};

/** @type {Rules<ClotKind>['act']} */
const act = referee(
	{ spots, stock, takeBack },
	{
		use(now, { use, on: spot }) {
			const tried = `${words.items[use].name} on ${target(now, use, spot)}`;
			return tell(tried, spot === 'scrap' ? TEST[use](now) : USE[use](now, spot));
		},
		take,
	},
);

/** @type {Rules<ClotKind>} */
export const rules = {
	start: (random) => ({
		jobs: pick(pick(DEALS, random), random),
		supply: { is: 'open', on: 'nothing' },
		drain: { is: 'open', on: 'nothing' },
		flutter: { is: 'open', on: 'nothing' },
		clot: { is: 'soft', on: 'nothing' },
		lump: 2,
		clay: 1,
		moss: 1,
		scrap: 'bare',
	}),
	spots,
	stock,
	act,
	takeBack,
	look,
	hint,
	gist: ({ scrap, clot: { is, on: thing }, ...rest }) => ({ ...rest, clot: { is, on: thing } }),
};
