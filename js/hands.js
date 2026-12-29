// What the traveler does with one item during one move: reach in, use it, and pull back. Every room uses the same gestures.
import { around } from './air.js';
import { glow } from './light.js';
import { discard, ease, vec } from './shape.js';
import { sound } from './sound.js';
/** @import * as THREE from 'three' */
/** @import { Kind } from './room.ts' */
/** @import { Prop } from './props.js' */
/** @import { Set } from './stage.js' */
/** @import { Triple } from './shape.js' */

/** The jet of the blowtorch, with the light it throws. */
export class Flame {
	/** @type {{ from: () => THREE.Vector3, to: THREE.Vector3 } | null} */
	#jet = null;
	light = glow('#ff9a4a', 0, vec(0, 0, 0), 6);

	get burning() {
		return this.#jet !== null;
	}

	/** @param {() => THREE.Vector3} from @param {THREE.Vector3} to */
	start(from, to) {
		this.#jet = { from, to };
		sound('torch');
	}

	stop() {
		this.#jet = null;
		sound('torchOff');
	}

	/** @param {number} seconds @param {Set['air']} air */
	frame(seconds, { sparks }) {
		if (!this.#jet) {
			this.light.intensity *= Math.exp(-seconds * 9);
			return;
		}
		const from = this.#jet.from();
		const ahead = this.#jet.to.clone().sub(from).normalize();
		this.light.position
			.copy(from)
			.lerp(this.#jet.to, 0.5)
			.add(vec(0, 0, 0.7));
		this.light.intensity = 5 + Math.random() * 3;
		for (let i = 0; i < 5; i++) {
			const push = 2.2 + Math.random();
			sparks.emit({
				at: [from.x, from.y, from.z],
				speed: [ahead.x * push + around(0.35), ahead.y * push + around(0.35), ahead.z * push],
				life: 0.13 + Math.random() * 0.1,
				size: [0.2, 0.05],
				color: i ? [1, 0.42, 0.1] : [0.4, 0.65, 1],
				alpha: 0.7,
			});
		}
		if (Math.random() < 0.8) {
			sparks.emit({
				at: [from.x, from.y, from.z - 0.15],
				speed: [around(3.5), Math.random() * 2.4, 1 + Math.random() * 2],
				gravity: 7,
				life: 0.7,
				size: [0.055, 0.02],
				color: [1, 0.75, 0.3],
				drag: 0.2,
			});
		}
	}
}

/** @template {Kind} K */
export class Hands {
	#set;
	#home;
	#goal;
	/** @type {Triple} */
	#turn;

	/**
	 * @param {Set} set @param {Prop} prop
	 * @param {{ item: K['item'], spot: K['spot'], at: THREE.Vector3, aim: THREE.Vector3 }} move
	 *   `at` is where the player pointed, `aim` where the item does its work
	 */
	constructor(set, prop, { item, spot, at, aim }) {
		this.#set = set;
		this.item = item;
		this.spot = spot;
		this.at = at;
		this.aim = aim;
		const [x, y, z] = prop.grip.turn;
		this.#turn = [x, prop.grip.mirrors && set.traveler.side === 'right' ? -y : y, z];
		this.#home = set.traveler.handAt;
		this.#goal = aim.clone().add(vec(...prop.grip.offset));
		this.object = prop.model();
		this.object.scale.setScalar(0.75);
		set.world.add(this.object);
	}

	/** @param {THREE.Vector3} from @param {THREE.Vector3} to @param {number} seconds */
	#carry(from, to, seconds) {
		const [x, y, z] = this.#turn;
		return this.#set.motion.tween(seconds, (t) => {
			const k = ease(t);
			const lift = Math.sin(Math.PI * k) * 0.5;
			this.object.position.lerpVectors(from, to, k).addScaledVector(vec(0, 0.5, 0.9), lift);
			this.object.rotation.set(x, y, z + (1 - k) * 0.4);
		});
	}

	async reach() {
		const { view, traveler } = this.#set;
		view.watch(this.at);
		traveler.reachFor(this.at);
		sound('move');
		await this.#carry(this.#home, this.#goal, 0.5);
	}

	async leave() {
		await this.#carry(this.#goal, this.#home, 0.35);
	}

	/** The item is used up, or now part of the room. */
	hide() {
		this.object.visible = false;
	}

	/** Moves the item away from where it does its work. @param {Triple} by */
	shift(...by) {
		this.object.position.copy(this.#goal).add(vec(...by));
	}

	/** @param {number} angle */
	twist(angle) {
		this.object.rotation.z = this.#turn[2] + angle;
	}

	/** @param {number} seconds @param {(t: number) => void} [draw] */
	async torch(seconds, draw = () => {}) {
		this.#set.flame.start(() => this.object.localToWorld(vec(0, 0, 0)), this.at);
		await this.#set.motion.tween(seconds, draw);
		this.#set.flame.stop();
	}

	/** Heats something wet or frozen until it steams. @param {number} seconds @param {{ often: number, color: Triple }} cloud @param {() => void} [draw] */
	async steam(seconds, { often, color }, draw = () => {}) {
		sound('steam');
		await this.torch(seconds, () => {
			if (Math.random() < often) this.#set.air.puff(this.at, 1, color, 0.8);
			draw();
		});
	}

	/** Tips a vessel around its mouth, which stays right above the target. @param {THREE.Vector3} mouth from the middle of the vessel */
	async pour(mouth) {
		sound('pour');
		const lip = this.aim.clone().add(vec(0, 0.5, 0.03));
		await this.#set.motion.tween(1.25, (t) => {
			const tip = Math.min(1, t * 5) * Math.min(1, (1 - t) * 6);
			this.shift(0, 0, 0);
			this.twist(-tip * 2.1);
			const mouthAt = this.object.localToWorld(mouth.clone());
			this.object.position.addScaledVector(lip.clone().sub(mouthAt), tip);
			if (tip >= 0.75) this.#splash(lip, t > 0.35);
		});
	}

	/** @param {THREE.Vector3} lip @param {boolean} landed */
	#splash(lip, landed) {
		const { dust } = this.#set.air;
		for (let i = 0; i < 4; i++) {
			dust.emit({
				at: [lip.x + around(0.05), lip.y, lip.z + around(0.05)],
				speed: [0, -1 - Math.random() * 0.2, 0],
				gravity: 7,
				drag: 0,
				life: 0.26,
				size: [0.085, 0.06],
				color: [0.45, 0.8, 1],
				alpha: 0.85,
			});
		}
		if (!landed) return;
		for (let i = 0; i < 2; i++) {
			dust.emit({
				at: [this.aim.x + around(0.12), this.aim.y + 0.03, this.aim.z + 0.05],
				speed: [around(1.3), 0.5 + Math.random() * 0.7, Math.random() * 0.7],
				gravity: 6,
				life: 0.7,
				size: [0.05, 0.03],
				color: [0.6, 0.88, 1],
				alpha: 0.8,
			});
		}
	}

	/** Swings the item at the target. */
	async swing() {
		const turn = this.object.rotation.z;
		await this.#set.motion.tween(0.32, (t) => {
			const back = t < 0.55;
			this.object.rotation.z = turn + (back ? t * 1.6 : (1 - t) * 1.9 - 0.4);
			this.object.position.z = this.#goal.z + (back ? t * 0.7 : (1 - t) * 0.8 - 0.16);
		});
		sound('thud');
		this.#set.view.shake(0.06);
	}

	/** Swings the item at the target and pulls back. @param {() => void} land what the hit does */
	async knock(land) {
		await this.swing();
		land();
		await this.leave();
	}

	/** Something heavy moves, and the room shakes. @param {number} strength */
	bang(strength) {
		this.#set.view.shake(strength);
		sound(strength > 0.25 ? 'boom' : 'thud');
	}

	/** Hands something over: it leaves the hand, and `show` puts it in the room. @param {() => void} show */
	give(show) {
		this.hide();
		show();
	}

	/** Takes something the room lets go of. @param {() => void} show */
	async takeAway(show) {
		sound('tie');
		show();
		await this.leave();
	}

	/** Holds the item against the target, and nothing happens. */
	async tryOut() {
		await this.#set.motion.wait(0.3);
		await this.leave();
	}

	end() {
		discard(this.object);
		this.#set.view.unwatch();
		this.#set.traveler.rest();
	}
}
