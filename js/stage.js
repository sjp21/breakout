// Everything you see. It sets up a room, plays its moves, and draws it many times a second.
import * as THREE from 'three';
import { Air } from './air.js';
import { Cave } from './cave.js';
import { Flame, Hands } from './hands.js';
import { View } from './layout.js';
import { HelmetLamp, Light } from './light.js';
import { namesIn, recordOf } from './lists.js';
import { Motion } from './motion.js';
import { discard } from './shape.js';
import { Traveler } from './traveler.js';
/** @import { How, Kind, Move, Result, Room } from './room.ts' */

/** How high the bars are that cover the room at the top and the bottom of the page. @typedef {{ top: number, bottom: number }} Bars */
/**
 * What a room gets to work with.
 * @typedef {{
 *   readonly world: THREE.Group, readonly motion: Motion, readonly air: Air, readonly view: View,
 *   readonly flame: Flame, readonly traveler: Traveler, readonly cave: Cave,
 * }} Set
 */

/** One room, set up on the stage. @template {Kind} K */
class RoomOnStage {
	#room;
	#light;
	#lamp;
	#scene;

	/** @param {Room<K>} room @param {K['now']} now @param {{ air: Air, view: View, light: Light, time: number }} shared */
	constructor(room, now, { air, view, light, time }) {
		const { setting } = room;
		const traveler = new Traveler(setting.traveler, time);
		/** @type {Set} */
		this.set = {
			world: new THREE.Group(),
			motion: new Motion(),
			air,
			view,
			flame: new Flame(),
			traveler,
			cave: new Cave(setting),
		};
		const { world, cave, flame } = this.set;
		this.#room = room;
		this.#light = light;
		this.#lamp = new HelmetLamp(setting.lamp);
		world.add(cave.object, traveler.object, air.sparks.object, air.dust.object, flame.light);
		this.#lamp.addTo(world);
		air.enter();
		view.enter();
		light.enter(world, setting.fog);
		this.#scene = room.build(this.set, now);
		this.#scene.show(now, 'at once');
	}

	/** @param {K['now']} now @param {How} how */
	show(now, how) {
		this.#scene.show(now, how);
	}

	/** @param {K['spot']} spot */
	at(spot) {
		return this.#scene.at[spot]();
	}

	/** Where a spot is on the page. @param {K['spot']} spot */
	onPage(spot) {
		return this.set.view.onPage(this.at(spot));
	}

	/** @param {Move<K>} move @param {Result<K>} result */
	async play(move, result) {
		const [item, spot] = 'take' in move ? [move.take, move.from] : [move.use, move.on];
		const at = this.at(spot);
		const hands = new Hands(this.set, this.#room.props[item], { item, spot, at, aim: this.#scene.aim(move) });
		await hands.reach();
		if ('now' in result) {
			await this.#scene.play[result.event](hands, result.now);
			this.#scene.show(result.now, 'moving');
		} else {
			await this.#scene.escape[result.ending](hands);
			await this.#walkOut();
		}
		hands.end();
	}

	async #walkOut() {
		this.set.view.unwatch();
		await this.set.motion.tween(2.4, (t) => {
			this.set.view.walk(t);
			this.#light.darken(Math.max(0, t * 1.6 - 0.6));
		});
	}

	/** @param {number} seconds @param {number} time */
	frame(seconds, time) {
		const { motion, cave, traveler, flame, air, view } = this.set;
		motion.frame(seconds);
		cave.frame(time);
		this.#scene.frame(seconds, time);
		traveler.frame(seconds, time);
		this.#lamp.follow(traveler);
		flame.frame(seconds, air);
		air.frame(seconds);
		view.frame(seconds, time);
	}
}

/** Fewer pixels on slow machines. */
class Sharpness {
	ratio = Math.min(devicePixelRatio, 1.75);
	#frames = 0;
	#slow = 0;

	/** Says whether the picture just got less sharp. @param {number} seconds since the last frame */
	adapt(seconds) {
		this.#frames++;
		if (seconds > 0.026 && seconds < 0.2) this.#slow++;
		if (this.#frames < 90) return false;
		const tooSlow = this.#slow > 60 && this.ratio > 0.7;
		this.#frames = this.#slow = 0;
		if (tooSlow) this.ratio = Math.max(0.7, this.ratio * 0.78);
		return tooSlow;
	}
}

export class Stage {
	time = 0;
	/** Tests that only look at the scene switch drawing off. */
	drawing = true;
	#air = new Air();
	#view = new View();
	#sharpness = new Sharpness();
	#light;
	#measure;
	/** @type {Pick<RoomOnStage<Kind>, 'set' | 'at' | 'frame'> | null} */
	#room = null;

	/** @param {HTMLCanvasElement} canvas @param {() => Bars} measure */
	constructor(canvas, measure) {
		this.#light = new Light(canvas, this.#view.camera);
		this.#measure = measure;
	}

	get renderer() {
		return this.#light.renderer;
	}

	/** The room on the stage, for tests that look at the scene. */
	get set() {
		if (!this.#room) throw Error('there is no room on the stage');
		return this.#room.set;
	}

	/** Where a spot of the room is, for tests that look at the scene. @param {string} spot */
	at(spot) {
		if (!this.#room) throw Error('there is no room on the stage');
		return this.#room.at(spot);
	}

	/** Pictures of all the items of a room, for the tray. @template {Kind} K @param {Pick<Room<K>, 'props'>} room @returns {{ readonly [I in K['item']]: string }} */
	photograph({ props }) {
		return recordOf(namesIn(props), (/** @type {K['item']} */ item) => this.#light.photograph(props[item]));
	}

	/** Puts a room on the stage in place of the last one. @template {Kind} K @param {Room<K>} room @param {K['now']} now */
	enter(room, now) {
		if (this.#room) discard(this.#room.set.world);
		const next = new RoomOnStage(room, now, { air: this.#air, view: this.#view, light: this.#light, time: this.time });
		this.#room = next;
		return next;
	}

	/** Fits the picture into the page. */
	fit() {
		const { width, height, unit } = this.#view.fit(this.#measure());
		this.#light.resize(width, height, this.#sharpness.ratio);
		this.#air.resize(unit * this.#sharpness.ratio);
	}

	/** @param {number} seconds since the last frame */
	frame(seconds) {
		if (this.#sharpness.adapt(seconds)) this.fit();
		const step = Math.min(seconds, 0.05);
		this.time += step;
		this.#room?.frame(step, this.time);
		if (this.drawing) this.#light.draw(step, this.time);
	}
}
