// The situations the clot can be in. The names give away parts of the puzzle.
import type { Frozen } from '../../room.ts';

export type Vein = 'vc' | 'vl' | 'vr';
export type Placed = 'nothing' | 'lump' | 'clay';
export type Scrap = 'bare' | 'lump' | 'clay' | 'frozen' | 'cracked' | 'drunk';

/** Each job belongs to a different vein. */
export type Jobs = {
	[S in Vein]: { [D in Exclude<Vein, S>]: { supply: S; drain: D; flutter: Exclude<Vein, S | D> } }[Exclude<Vein, S>];
}[Vein];

type Open = { is: 'open'; on: Placed };
type Side = Open | { is: 'full of moss' };
type Blocked = { is: 'full of moss' } | { is: 'frozen'; on: 'nothing' | 'clay' };
type Soft = { is: 'soft'; on: Placed };
type Solid = { is: 'frozen'; cracked: boolean; on: 'nothing' | 'clay' };
/** Only the supply can stay blocked, and the clot can only stay frozen while it is. */
type Flow = { supply: Open; clot: Soft } | { supply: Blocked; clot: Soft | Solid };

export type Clot = Frozen<
	{ jobs: Jobs; drain: Side; flutter: Side; lump: 0 | 1 | 2; clay: 0 | 1; moss: 0 | 1; scrap: Scrap } & Flow
>;

export type ClotKind = {
	now: Clot;
	item: 'lump' | 'clay' | 'moss' | 'torch' | 'wrench';
	spot: Vein | 'clot' | 'scrap';
	event:
		| 'put'
		| 'touch'
		| 'take'
		| 'drinkClot'
		| 'drinkSupply'
		| 'drinkVein'
		| 'drinkDry'
		| 'freeze'
		| 'freezeThaw'
		| 'freezeSupply'
		| 'freezeVein'
		| 'freezeDry'
		| 'thaw'
		| 'thawVein'
		| 'scorchClot'
		| 'boom'
		| 'crack'
		| 'hit'
		| 'thud'
		| 'scrapPut'
		| 'scrapFreeze'
		| 'scrapScorch'
		| 'scrapPop'
		| 'scrapCrack'
		| 'scrapHit'
		| 'scrapDrink';
	ending: 'shrivel' | 'shatter';
};
