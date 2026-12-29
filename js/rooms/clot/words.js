// Every fixed text of the clot. What a move does is told in rules.js.
/** @import { Words } from '../../room.ts' */
/** @import { ClotKind, Vein } from './clot.ts' */

const VEIN = /** @type {const} */ ({ look: 'Watch it against the clot. When does it swell?' });

/** @type {Pick<Words<ClotKind>['spots'], Vein>} */
export const veins = {
	vc: { name: 'the ceiling vein', ...VEIN },
	vl: { name: 'the left vein', ...VEIN },
	vr: { name: 'the right vein', ...VEIN },
};

/** @type {Words<ClotKind>} */
export const words = {
	title: 'The clot',
	opening: {
		tried: 'Something soft fills the tunnel',
		effect: 'It swells and sinks. Three veins run into it. Watch them for a moment.',
		spent: null,
	},
	ended: {
		title: 'You’re through',
		story:
			'Cold air pours past you from somewhere higher up. This is as far as the first version goes: the hangar isn’t built yet.',
	},
	buttons: { start: 'Skip to the clot', enter: 'Go down the tunnel', again: 'Play the clot again' },
	items: {
		lump: {
			name: 'Black lumps',
			info: [
				'Burns cold: light it, and it freezes what it’s stuck to.',
				'Does nothing until it’s lit.',
				'Each lump burns once.',
			],
		},
		clay: {
			name: 'Red clay',
			info: ['Hit it, and a moment later it hits back much harder.', 'Fire doesn’t set it off.', 'Works once.'],
		},
		moss: { name: 'Dry moss', info: ['Drinks fluid until it’s full.', 'Works once.'] },
		torch: {
			name: 'Blowtorch',
			info: [
				'Lights things that burn.',
				'Melts ice.',
				'Only scorches the clot, which closes over again.',
				'Never runs out.',
			],
		},
		wrench: {
			name: 'Wrench',
			info: ['Good for hitting things.', 'Soft things soak up the blow. Brittle things crack.', 'Never wears out.'],
		},
	},
	spots: {
		clot: { name: 'the clot', look: 'Warm, rubbery and swelling about every four seconds.' },
		...veins,
		scrap: {
			name: 'the scrap of clot',
			look: 'A torn-off scrap, connected to nothing. Try things here first: tests never use up supplies.',
		},
	},
	files: [
		{
			title: 'The clot',
			text: 'It’s soft and warm, so it soaks up knocks. It refills itself for as long as fluid flows in.',
		},
		{
			title: 'The veins',
			text: 'One vein brings fluid in. The other two carry it away. The one that brings fluid in gets thinner while the clot swells.',
		},
	],
};
