// Every fixed text of the cell. What a move does is told in rules.js.
/** @import { Words } from '../../room.ts' */
/** @import { CellKind } from './cell.ts' */

const ROOT = /** @type {const} */ ({
	look: 'A stone root, grown from the wall into the slab. At rest, all five look the same.',
	quiet: true,
});

/** @type {Words<CellKind>} */
export const words = {
	title: 'The cell',
	opening: {
		tried: 'Pick something, then click where to use it',
		effect: 'A stone slab has grown over the doorway. Five roots grip it, but only one is really holding it.',
		spent: null,
	},
	ended: {
		title: 'You’re out of the cell',
		story:
			'Behind you, pale stone is already closing the doorway. Ahead, the tunnel slopes down, and something in it is pulsing.',
	},
	buttons: { start: 'Start in the cell', enter: 'Play again from the cell', again: 'Play the cell again' },
	items: {
		thread: {
			name: 'Pale thread',
			info: [
				'Shrinks hard when heated, and pulls on whatever it’s tied to.',
				'Slackens again as it cools.',
				'Very strong. You can tie and untie it as often as you like.',
			],
		},
		sack: {
			name: 'Chalky pebbles',
			info: ['Very light when dry.', 'Soaks up water and becomes extremely heavy.', 'Heat dries it out again.'],
		},
		paste: {
			name: 'Grey paste',
			info: [
				'Where you spread it, cuts in this stone stay open.',
				'Fire doesn’t harm it.',
				'Sets for good, so you can’t scrape it off.',
			],
		},
		water: { name: 'Water', info: ['Plain water. It does nothing to this stone.', 'Dry, porous things soak it up.'] },
		torch: {
			name: 'Blowtorch',
			info: [
				'Cuts this stone, but the cut closes in about three seconds.',
				'Heats and dries things.',
				'Never runs out.',
			],
		},
		wrench: {
			name: 'Wrench',
			info: ['Good for pulling, twisting and hitting.', 'Too weak to force the door by hand.', 'Never wears out.'],
		},
	},
	spots: {
		ring: { name: 'the door handle', look: 'An iron bar, bolted to the slab. You could pull on it.' },
		hook: {
			name: 'the ceiling hook',
			look: 'A hook in the ceiling, worn smooth. It would take a lot of weight.',
		},
		cleat: { name: 'the floor cleat', look: 'A cleat fixed to the floor. It doesn’t budge.' },
		chip: {
			name: 'the loose piece of root',
			look: 'A broken-off piece of one of the roots. Try things here first: tests never use up supplies.',
		},
		end: { name: 'the loose end', look: 'The free end of the thread, hanging from the hook.' },
		thread: { name: 'the thread', look: 'Your thread. It hums a little when you touch it.' },
		sack: { name: 'the sack', look: 'Your sack of pebbles.' },
		top: { name: 'the top root', ...ROOT },
		ur: { name: 'the upper right root', ...ROOT },
		lr: { name: 'the lower right root', ...ROOT },
		bot: { name: 'the bottom root', ...ROOT },
		left: { name: 'the left root', ...ROOT },
	},
	files: [
		{
			title: 'The wall and its roots',
			text: 'If you cut one, it grows back together in about three seconds, as long as the two ends still touch.',
		},
		{
			title: 'The door',
			text: 'A stone slab with five roots across it. Only one root is holding it, and the rest just grew over the top. They look the same until something pulls on the door. The slab weighs as much as three people.',
		},
	],
};
