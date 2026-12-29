import * as THREE from 'three';
import { Air } from './air.js';
import { Cave } from './cave.js';
import { Flame, Hands } from './hands.js';
import { View } from './layout.js';
import { HelmetLamp, Light } from './light.js';
import { namesIn, recordOf } from './lists.js';
import { Motion } from './motion.js';
import { discardButMaterials } from './shape.js';
import { Traveler } from './traveler.js';
/** @import { Bars } from './layout.js' */
/** @import { How } from './motion.js' */
/** @import { Kind, Move, Result, Room } from './room.ts' */

/** @template {Kind} K */
class RoomOnStage {
	#room;
	#light;
	#lamp;
	#scene;

	/** @param {Room<K>} room @param {K['now']} now @param {{ air: Air, view: View, light: Light, time: number }} shared */
	constructor(room, now, { air, view, light, time }) {
		const { setting } = room;
		const world = new THREE.Group();
		const cave = new Cave(setting);
		const flame = new Flame();
		const traveler = new Traveler(setting.traveler, time);
		const set = { world, motion: new Motion(), air, view, flame, traveler, cave };
		this.set = set;
		this.#room = room;
		this.#light = light;
		this.#lamp = new HelmetLamp(setting.lamp);
		world.add(cave.object, traveler.object, air.sparks.object, air.dust.object, flame.light);
		this.#lamp.addTo(world);
		view.enter();
		light.enter(world, setting.fog);
		this.#scene = room.build(set, now);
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

	/** @param {K['spot']} spot */
	onPage(spot) {
		return this.set.view.onPage(this.at(spot));
	}

	/** @param {Move<K>} move @param {Result<K>} result */
	async play(move, result) {
		const [item, spot] = 'take' in move ? [move.take, move.from] : [move.use, move.on];
		const spotAt = this.at(spot);
		const hands = new Hands(this.set, this.#room.props[item], {
			item,
			spot,
			spotAt,
			worksAt: this.#scene.worksAt(move),
		});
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
		cave.frame(time, air);
		this.#scene.frame(seconds, time);
		traveler.frame(seconds, time);
		this.#lamp.follow(traveler);
		flame.frame(seconds, air);
		air.frame(seconds);
		view.frame(seconds, time);
	}
}

class Sharpness {
	pixelRatio = Math.min(devicePixelRatio, 1.75);
	#frames = 0;
	#slow = 0;

	/** @param {number} seconds */
	lowerIfSlow(seconds) {
		this.#frames++;
		if (seconds > 0.026 && seconds < 0.2) this.#slow++;
		if (this.#frames < 90) return false;
		const tooSlow = this.#slow > 60 && this.pixelRatio > 0.7;
		this.#frames = this.#slow = 0;
		if (tooSlow) this.pixelRatio = Math.max(0.7, this.pixelRatio * 0.78);
		return tooSlow;
	}
}

export class Stage {
	#time = 0;
	#drawing = true;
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

	/** The page tests set the clock, skip the drawing and look behind the scenes here. The game never does. */
	get forTests() {
		const stage = this;
		const room = () => {
			if (!stage.#room) throw Error('there is no room on the stage');
			return stage.#room;
		};
		return {
			set time(/** @type {number} */ time) {
				stage.#time = time;
			},
			set drawing(/** @type {boolean} */ drawing) {
				stage.#drawing = drawing;
			},
			get set() {
				return room().set;
			},
			at: (/** @type {string} */ spot) => room().at(spot),
			frame: (/** @type {number} */ seconds) => stage.frame(seconds),
			renderer: stage.#light.renderer,
		};
	}

	/** @template {Kind} K @param {Pick<Room<K>, 'props'>} room @returns {{ readonly [I in K['item']]: string }} */
	photograph({ props }) {
		return recordOf(namesIn(props), (/** @type {K['item']} */ item) => this.#light.photograph(props[item]));
	}

	/** @template {Kind} K @param {Room<K>} room @param {K['now']} now @returns {Pick<RoomOnStage<K>, 'show' | 'play' | 'onPage'>} */
	enter(room, now) {
		if (this.#room) discardButMaterials(this.#room.set.world);
		const next = new RoomOnStage(room, now, { air: this.#air, view: this.#view, light: this.#light, time: this.#time });
		this.#room = next;
		return next;
	}

	fit() {
		const { width, height, pixelsPerUnit } = this.#view.fit(this.#measure());
		this.#light.resize(width, height, this.#sharpness.pixelRatio);
		this.#air.setScale(pixelsPerUnit * this.#sharpness.pixelRatio);
	}

	/** @param {number} seconds */
	frame(seconds) {
		if (this.#sharpness.lowerIfSlow(seconds)) this.fit();
		const step = Math.min(seconds, 0.05);
		this.#time += step;
		this.#room?.frame(step, this.#time);
		if (this.#drawing) this.#light.draw(step, this.#time);
	}
}
