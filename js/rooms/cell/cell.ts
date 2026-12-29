// The situations the cell can be in. The names give away parts of the puzzle.
import type { Frozen } from '../../room.ts';

export type Root = 'top' | 'ur' | 'lr' | 'bot' | 'left';
export type RootCondition = 'whole' | 'coated' | 'cut';
export type Piece = 'bare' | 'paste' | 'thread' | 'pebble' | 'cut open' | 'crushed';

/** The thread and the sack are one thing with one position, so they can't disagree. */
export type Rig =
	| { sack: 'tray' | 'floor'; ring: boolean; hook: boolean; cleat: boolean; hot: false }
	| { sack: 'tray' | 'floor'; ring: true; hook: boolean; cleat: true; hot: true }
	| { sack: 'hanging dry'; ring: boolean }
	| { sack: 'hanging wet'; hot: boolean };

export type Cell = Frozen<{
	holding: Root;
	roots: Record<Root, RootCondition>;
	rig: Rig;
	water: 0 | 1 | 2;
	piece: Piece;
}>;

export type CellKind = {
	now: Cell;
	item: 'thread' | 'sack' | 'paste' | 'water' | 'torch' | 'wrench';
	spot: Root | 'ring' | 'hook' | 'cleat' | 'chip' | 'end' | 'thread' | 'sack';
	event:
		| 'tie'
		| 'hang'
		| 'touch'
		| 'strain'
		| 'drop'
		| 'paste'
		| 'pour'
		| 'soak'
		| 'dry'
		| 'take'
		| 'cutHeal'
		| 'cutTwitch'
		| 'cutOpen'
		| 'cutLoose'
		| 'shrink'
		| 'shrinkFree'
		| 'tug'
		| 'scrape'
		| 'hit'
		| 'scorch'
		| 'chipPut'
		| 'chipHeal'
		| 'chipCutOpen'
		| 'chipCrush'
		| 'chipSplash'
		| 'chipHit';
	ending: 'plug';
};
