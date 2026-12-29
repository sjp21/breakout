import type { Object3D, Vector3 } from 'three';
import type { Air } from './air.js';
import type { Cave, Setting } from './cave.js';
import type { Flame, Hands } from './hands.js';
import type { View } from './layout.js';
import type { How, Motion } from './motion.js';
import type { Prop } from './props.js';

/** What survives being saved and loaded. A Map or a class would silently lose what it holds. */
type Plain = string | number | boolean | readonly Plain[] | Facts;
export type Facts = { readonly [name: string]: Plain };

export type Kind = { now: Facts; item: string; spot: string; event: string; ending: string };

export type Frozen<T> = T extends object ? { readonly [K in keyof T]: Frozen<T[K]> } : T;

export type Said = { readonly tried: string; readonly effect: string; readonly spent: string | null };

export type Left = 0 | 1 | 2;
export type Stock = 'ready' | 'in use' | Left;

export type Use<K extends Kind> = { readonly use: K['item']; readonly on: K['spot'] };
export type Take<K extends Kind> = { readonly take: K['item']; readonly from: K['spot'] };
export type Move<K extends Kind> = Use<K> | Take<K>;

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
	/** Every situation the room can begin with. A saved game that began in any other is not opened. */
	readonly starts: readonly K['now'][];
	spots(now: K['now']): readonly K['spot'][];
	stock(now: K['now'], item: K['item']): Stock;
	/** Throws when the player couldn't make this move. */
	act(now: K['now'], move: Move<K>): Result<K>;
	takeBack(now: K['now'], spot: K['spot']): Move<K> | null;
	look(now: K['now'], spot: K['spot']): string;
	/** Three levels: something you have seen, then which thing matters, then the step. */
	hint(now: K['now']): readonly [string, string, string];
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

type Particles = { readonly [P in 'sparks' | 'dust']: Pick<Air[P], 'emit' | 'burst'> };

/** What a room may do on the stage. */
export type StageSet = {
	readonly world: { add(...things: Object3D[]): void };
	readonly motion: Pick<Motion, 'spring' | 'tween' | 'wait'>;
	readonly air: Pick<Air, 'puff' | 'grit'> & Particles;
	readonly view: Pick<View, 'shake'>;
	readonly flame: Pick<Flame, 'burning'>;
	readonly cave: Pick<Cave, 'openDoorway'>;
};

/** The hands while a room uses them. The stage brings them there and puts them away. */
export type RoomHands<K extends Kind> = Omit<Hands<K>, 'reach' | 'end'>;

export type Scene<K extends Kind> = {
	/** Draws any situation by itself. An animation may only end where show() would have put things. */
	show(now: K['now'], how: How): void;
	readonly play: { readonly [E in K['event']]: (hands: RoomHands<K>, now: K['now']) => Promise<void> };
	readonly escape: { readonly [E in K['ending']]: (hands: RoomHands<K>) => Promise<void> };
	frame(seconds: number, time: number): void;
	readonly at: { readonly [S in K['spot']]: () => Vector3 };
	worksAt(move: Move<K>): Vector3;
};

export type Room<K extends Kind> = {
	readonly rules: Rules<K>;
	readonly words: Words<K>;
	readonly setting: Setting;
	readonly props: { readonly [I in K['item']]: Prop };
	build(set: StageSet, now: K['now']): Scene<K>;
};
