// What every room must provide. The browser never loads this file.
import type { Vector3 } from 'three';
import type { Hands } from './hands.js';
import type { Setting } from './cave.js';
import type { Prop } from './props.js';
import type { Set } from './stage.js';

/** What survives being saved and loaded. A Map or a class would silently lose what it holds. */
type Plain = string | number | boolean | readonly Plain[] | Facts;
export type Facts = { readonly [name: string]: Plain };

/** The names one room uses: its situations, supplies and tools, places, what a move can cause, and ways out. */
export type Kind = { now: Facts; item: string; spot: string; event: string; ending: string };

export type Frozen<T> = T extends object ? { readonly [K in keyof T]: Frozen<T[K]> } : T;
/** A complete list of names, so looking a name up in it also tells what kind of name it is. */
export type Names<T extends string> = { includes(name: string): name is T } & readonly T[];

/** What the player reads after a move. `spent` is null when nothing was used up. */
export type Said = { readonly tried: string; readonly effect: string; readonly spent: string | null };

/** How much of an item is left: always there, busy somewhere in the room, or a number of uses. */
export type Stock = 'ready' | 'in use' | number;

export type Use<K extends Kind> = { readonly use: K['item']; readonly on: K['spot'] };
export type Take<K extends Kind> = { readonly take: K['item']; readonly from: K['spot'] };
export type Move<K extends Kind> = Use<K> | Take<K>;

/** A way out leaves no situation behind, so a finished room can't be played on. */
export type Carried<K extends Kind> = {
	readonly event: K['event'];
	readonly now: K['now'];
	readonly said: Said;
};
export type Escaped<K extends Kind> = {
	readonly ending: K['ending'];
	readonly said: Said;
};
export type Result<K extends Kind> = Carried<K> | Escaped<K>;

export type Rules<K extends Kind> = {
	start(random: () => number): K['now'];
	/** Where the player can point. */
	spots(now: K['now']): readonly K['spot'][];
	stock(now: K['now'], item: K['item']): Stock;
	/** Throws when the player couldn't make this move. */
	act(now: K['now'], move: Move<K>): Result<K>;
	/** The move that takes back what the player put here, if there is one. */
	takeBack(now: K['now'], spot: K['spot']): Move<K> | null;
	look(now: K['now'], spot: K['spot']): string;
	/** Three levels: something you have seen, then which thing matters, then the step. */
	hint(now: K['now']): readonly [string, string, string];
	/** The part of a situation that can decide the outcome. The solver treats situations with the same gist as one. */
	gist(now: K['now']): Facts;
};

export type Words<K extends Kind> = {
	readonly title: string;
	readonly opening: Said;
	readonly ended: { readonly title: string; readonly story: string };
	/** The buttons that open this room: from the first screen, from another room, and after finishing it. */
	readonly buttons: { readonly start: string; readonly enter: string; readonly again: string };
	readonly items: { readonly [I in K['item']]: { readonly name: string; readonly info: readonly string[] } };
	/** `quiet` spots show their name only when pointed at. */
	readonly spots: {
		readonly [S in K['spot']]: { readonly name: string; readonly look: string; readonly quiet?: true };
	};
	readonly files: readonly { readonly title: string; readonly text: string }[];
};

export type How = 'at once' | 'moving';

export type Scene<K extends Kind> = {
	/** Draws any situation by itself. An animation may only end where show() would have put things. */
	show(now: K['now'], how: How): void;
	/** One animation for every event and every way out. */
	readonly play: { readonly [E in K['event']]: (hands: Hands<K>, now: K['now']) => Promise<void> };
	readonly escape: { readonly [E in K['ending']]: (hands: Hands<K>) => Promise<void> };
	frame(seconds: number, time: number): void;
	readonly at: { readonly [S in K['spot']]: () => Vector3 };
	/** Where an item does its work on a spot. */
	aim(move: Move<K>): Vector3;
};

export type Room<K extends Kind> = {
	readonly rules: Rules<K>;
	readonly words: Words<K>;
	readonly setting: Setting;
	readonly props: { readonly [I in K['item']]: Prop };
	/** Builds the room the way it is now. */
	build(set: Set, now: K['now']): Scene<K>;
};
