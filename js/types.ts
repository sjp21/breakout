// Types only, for the type check. The browser never loads this file. The names give away parts of the puzzles.
import type { Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Points, SpotLight, Vector3, WebGLRenderer } from 'three';

export type RoomName = 'cell' | 'clot';
export type Root = 'top' | 'ur' | 'lr' | 'bot' | 'left';
export type Vein = 'vc' | 'vl' | 'vr';
export type Role = 'supply' | 'drain' | 'flutter';
export type CellItem = 'thread' | 'sack' | 'paste' | 'water' | 'torch' | 'wrench';
export type ClotItem = 'lump' | 'clay' | 'moss' | 'torch' | 'wrench';
export type Item = CellItem | ClotItem;
/** What gets used up. */
export type Supply = 'paste' | 'water' | 'lump' | 'clay' | 'moss';
export type CellSpot = Root | 'ring' | 'hook' | 'cleat' | 'chip' | 'end' | 'thread' | 'sack';
/** Where something can stay put in the clot room. */
export type ClotPlace = 'clot' | Vein;
export type ClotSpot = ClotPlace | 'scrap';
export type Spot = CellSpot | ClotSpot;
/** A complete list of names, so looking a name up in it also tells what kind of name it is. */
export type Names<T extends string> = { includes(name: string): name is T } & T[];

type Flag = 0 | 1;
export type CellState = {
  ch: 'cell'; root: Root; ring: Flag; hook: Flag; cleat: Flag; sack: 'tray' | 'hung' | 'floor'; wet: Flag; hot: Flag; paste: number; water: number;
  sp: Partial<Record<Root, 'paste' | 'cut'>>; loose: Flag; chip: '' | 'paste' | 'thread' | 'pebble' | 'cutopen' | 'crushed'; done: '' | 'plug';
};
export type ClotState = {
  ch: 'clot'; role: Record<Vein, Role>; lump: number; clay: number; moss: number; on: Partial<Record<ClotPlace, 'lump' | 'clay' | 'moss'>>;
  starved: Flag; frozen: Flag; cracked: Flag; frozenVein?: Vein; scrap: '' | 'lump' | 'clay' | 'drunk' | 'frozen' | 'cracked'; done: '' | 'shrivel' | 'shatter';
};
export type State = CellState | ClotState;
/** A situation seen as a plain list of named values, whichever room it is. */
export type Fields = Record<string, string | number | object | undefined>;

export type CellFx = 'win' | 'tie' | 'hang' | 'touch' | 'strain' | 'drop' | 'paste' | 'pour' | 'soak' | 'dry' | 'cutHeal' | 'cutTwitch' | 'cutOpen' | 'cutLoose' | 'shrink' | 'shrinkFree'
  | 'tug' | 'scrape' | 'hit' | 'scorch' | 'chipPut' | 'chipHeal' | 'chipCutOpen' | 'chipCrush' | 'chipSplash' | 'chipHit';
export type ClotFx = 'shrivel' | 'shatter' | 'put' | 'touch' | 'drinkClot' | 'drinkSupply' | 'drinkVein' | 'drinkDry' | 'freeze' | 'freezeThaw' | 'freezeSupply' | 'freezeVein' | 'freezeDry' | 'thaw' | 'thawVein'
  | 'scorchClot' | 'boom' | 'crack' | 'hit' | 'thud' | 'scrapPut' | 'scrapFreeze' | 'scrapScorch' | 'scrapPop' | 'scrapCrack' | 'scrapHit' | 'scrapDrink';
/** The animation of a move: 'none' when nothing was left to use, 'take' for taking something back. */
export type Fx = CellFx | ClotFx | 'none' | 'take';

/** What the player reads after a move. */
export type Said = { tried: string; effect: string; spent: string | null };
export type Result<S extends State = State> = { state: S; fx: Fx; tried: string; effect: string; spent: string };
export type TakenBack = Result & { item: Item };
export type Out<F extends Fx> = (fx: F, effect: string, spent?: string) => Result;

/** One move that was played, and the situation it was played in. */
export type Move<S extends State = State> = Result<S> & { before: S; item: Item; spot: Spot };

export type Game = { ch: RoomName; s: State; past: State[]; log: Said[]; hints: number; level: number; base: string; secs: number };

export type Triple = [number, number, number];
export type Particle = { p: Triple; v?: Triple; c?: Triple; life?: number; g?: number; drag?: number; s0?: number; s1?: number; a?: number };
export type LiveParticle = Required<Particle> & { t: number };
export type Spring = { x: number; v: number; t: number; stiff: number; damp: number };
/** The part of the stage that the page tests and tools use. main.js is checked to provide it. */
export type Shown = {
  r: WebGLRenderer; world: Group; S: Record<string, Spring>; time: number; skip?: boolean; comp: { render(seconds?: number): void }; guy: Group; key: SpotLight; cone: Mesh; sack: Group; thread: Group; clot: Group;
  sp: Partial<Record<Spot, { m: MeshStandardMaterial; halves: Mesh[] }>>; vein: Partial<Record<Spot, { m: MeshPhysicalMaterial }>>;
  fire: { obj: Points }; dust: { obj: Points; emit(o: Particle): void }; frame(seconds: number): void; at(spot: Spot): Vector3;
};
export type Page = { readonly g: Game; readonly busy: boolean; stage: Shown; move(item: Item, spot: Spot): Promise<void>; begin(ch: RoomName, saved?: Omit<Game, 'past'> & { past?: State[] }): void };

declare global {
  var game: Page;
  /** Put into the page by test/page/page.mjs. `tap` clicks the element with this id. */
  var run: (seconds: number, ms?: number) => Promise<void>, finish: () => Promise<void>, still: () => Promise<unknown>, evenDice: () => void, tap: (id: string) => void;
  /** Present when the page is shown inside Claude, which can hand the game over to a newer version of the page. */
  var claude: { hot?: { data?: Game; ready?(boot: (saved?: Game) => void): void; snapshot(save: () => Game | null): void } } | undefined;
}
