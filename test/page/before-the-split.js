// Runs in the page. Lets today's tools drive the game from before the split, which kept everything in one stage object.
import { Material } from 'three';
/** @import { Object3D } from 'three' */
/** @typedef {{ x: number, t: number, v: number }} OldSpring */
/** @typedef {{ fire: { obj: Object3D }, dust: { obj: Object3D }, guy: Object3D, key: Object3D, cone: Object3D, sack?: Object3D, clot?: Object3D, S: Record<string, OldSpring>, world: Object3D, time: number, skip: boolean, r: object, frame(seconds: number): void }} OldStage */
/** @typedef {{ stage: OldStage, busy: boolean, g: { s: { done: string } }, begin(room: string, game: object): void, move(item: string, spot: string): Promise<void> }} OldGame */
export function modernize() {
	const old = /** @type {OldGame} */ (/** @type {unknown} */ (window.game)),
		{ stage } = old;
	const named = {
		sparks: () => stage.fire.obj,
		dust: () => stage.dust.obj,
		traveler: () => stage.guy,
		lamp: () => stage.key,
		beam: () => stage.cone,
		sack: () => stage.sack,
		clot: () => stage.clot,
	};
	const springs = () =>
		Object.values(stage.S).map((s) => ({
			get x() {
				return s.x;
			},
			get target() {
				return s.t;
			},
			get speed() {
				return s.v;
			},
			settle() {
				s.x = s.t;
				s.v = 0;
			},
		}));
	const modern = {
		stage: {
			get set() {
				for (const [name, find] of Object.entries(named)) {
					const o = find();
					if (o) o.name = name;
				}
				stage.world.traverse((o) => {
					if ('material' in o && o.material instanceof Material && o.material.userData.u)
						Object.assign(o.material, { living: o.material.userData.u });
				});
				return { world: stage.world, motion: { springs: springs() } };
			},
			get time() {
				return stage.time;
			},
			set time(t) {
				stage.time = t;
			},
			get drawing() {
				return !stage.skip;
			},
			set drawing(on) {
				stage.skip = !on;
			},
			get renderer() {
				return stage.r;
			},
			frame: (/** @type {number} */ seconds) => stage.frame(seconds),
		},
		get busy() {
			return old.busy;
		},
		get now() {
			return old.g.s.done ? null : old.g.s;
		},
		begin: (/** @type {string} */ room, /** @type {object} */ now) => {
			document.getElementById('again')?.classList.remove('call'); // the old game kept this light on in the next room
			old.begin(room, { ch: room, s: now, log: [], hints: 0, level: -1, base: '', secs: 0 });
		},
		use: (/** @type {string} */ item, /** @type {string} */ spot) => old.move(item, spot),
		get isOver() {
			return !!old.g.s.done;
		},
	};
	Object.defineProperty(window, 'game', { value: modern, configurable: true });
}
