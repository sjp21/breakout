import * as THREE from 'three';
import { Looks, liveliness } from '../../motion.js';
import { FLOOR_Y } from '../../places.js';
import { clamp, curve, discardButMaterials, mesh, vec } from '../../shape.js';
import { PEBBLE, THREAD, pebbleSack } from './props.js';
import { heated, soaked, strained, tied } from './rules.js';
/** @import { How } from '../../motion.js' */
/** @import { StageSet } from '../../room.ts' */
/** @import { Cell } from './cell.ts' */

export const HOOK = vec(2.95, 1.75, 1.5);
export const CLEAT = vec(3.0, -2.2, 1.9);
const KNOT_ON_CLEAT = CLEAT.clone().add(vec(0, 0.24, 0.06));
const SACK_LIES = FLOOR_Y + 0.97;
const THREAD_LIES = FLOOR_Y + 0.02;
const DRY = new THREE.Color(PEBBLE);
const WET = new THREE.Color('#2f3a40');

const ironMaterial = () => new THREE.MeshStandardMaterial({ color: '#9fb4b2', metalness: 0.55, roughness: 0.4 });

/** @param {THREE.Material} iron */
function hookModel(iron) {
	const path = curve([
		[0, 1.9, 0],
		[0, 0.4, 0],
		[-0.02, 0.1, 0],
		[0.12, -0.08, 0],
		[0.3, 0.02, 0],
		[0.31, 0.2, 0],
	]);
	const o = mesh(new THREE.TubeGeometry(path, 40, 0.055, 10), iron);
	o.position.copy(HOOK).add(vec(-0.12, 0.06, 0));
	return o;
}

/** @param {THREE.Material} iron */
function cleatModel(iron) {
	const all = new THREE.Group();
	all.position.copy(CLEAT);
	const bar = mesh(new THREE.CapsuleGeometry(0.06, 0.62, 6, 14), iron);
	bar.rotation.z = 1.571;
	bar.position.y = 0.2;
	const base = mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.1, 24), iron);
	base.position.y = -0.09;
	all.add(bar, base);
	for (const x of [-0.14, 0.14]) {
		const post = mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 12), iron);
		post.position.set(x, 0.06, 0);
		all.add(post);
	}
	return all;
}

/** @param {THREE.Vector3} at */
function knot(at) {
	const o = mesh(new THREE.TorusKnotGeometry(0.055, 0.022, 40, 6), THREAD);
	o.position.copy(at);
	return o;
}

/** @param {THREE.Vector3} at */
const pile = (at) =>
	[0, 1, 2, 3].map((i) => {
		const o = mesh(new THREE.TorusGeometry(0.2 + i * 0.03, 0.024, 7, 36), THREAD);
		o.rotation.set(1.571, 0.1 * Math.sin(i * 2), 0);
		o.position.copy(at).add(vec(0, i * 0.035, 0));
		return o;
	});

/** @param {THREE.Vector3} from @param {THREE.Vector3} to @param {number} slack @param {number} tremble */
function line(from, to, slack, tremble) {
	const points = Array.from({ length: 15 }, (_, i) => {
		const t = i / 14;
		const point = from.clone().lerp(to, t);
		const down = slack * from.distanceTo(to) * 0.2 - (i % 2 ? tremble : -tremble);
		point.y -= Math.sin(Math.PI * t) * down;
		return point;
	});
	return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 42, 0.026, 7), THREAD);
}

export class Rig {
	#set;
	#now;
	#thread = new THREE.Group();
	#sack = pebbleSack(0.95);
	#height;
	#slack;
	#wetness;
	#swing;
	#whipped = false;
	#gone = false;
	/** @type {number | null} */
	#fallsFrom = null;
	#looks = new Looks();

	/** @param {StageSet} set @param {Cell} now */
	constructor(set, now) {
		const { world, motion } = set;
		const iron = ironMaterial();
		this.#set = set;
		this.#now = now;
		this.#thread.name = 'thread';
		this.#sack.object.name = 'sack';
		this.#height = motion.spring(0.7, 70, 7);
		this.#slack = motion.spring(1, 80, 10);
		this.#wetness = motion.spring(0, 12, 8);
		this.#swing = motion.spring(0, 30, 2);
		world.add(hookModel(iron), cleatModel(iron), this.#sack.object, this.#thread);
	}

	/** @param {Cell} now @param {How} how */
	show(now, how) {
		this.#now = now;
		const { sack } = now.rig;
		const { ring, cleat } = tied(now);
		const tight = strained(now);
		const hanging = sack === 'hanging wet' ? (heated(now) ? 0.4 : -0.8) : 0.7;
		this.#height.go(sack === 'floor' ? SACK_LIES : hanging, how);
		this.#wetness.go(soaked(now) ? 1 : 0, how);
		this.#slack.go(tight ? 0 : ring && cleat ? 0.45 : 1, how);
		this.#sack.object.visible = sack !== 'tray';
	}

	get sackAt() {
		return this.#sack.object.position.clone();
	}

	/** @param {THREE.Vector3} onCleat */
	#farEnd(onCleat) {
		return tied(this.#now).hook ? HOOK : onCleat;
	}

	/** @param {THREE.Vector3} knotAt @param {number} t */
	alongThread(knotAt, t) {
		return knotAt
			.clone()
			.lerp(this.#farEnd(CLEAT), t)
			.add(vec(0, 0, 0.3));
	}

	/** @param {THREE.Vector3} knotAt */
	threadAt(knotAt) {
		const far = this.#farEnd(CLEAT.clone().add(vec(0, 0.2, 0)));
		return knotAt
			.clone()
			.lerp(far, 0.77)
			.add(vec(0, -0.05 - this.#slack.x * 0.35, 0));
	}

	/** @param {number} speed */
	sway(speed) {
		this.#swing.speed += speed;
	}

	async whip() {
		this.#whipped = true;
		this.sway(6);
		await this.#set.motion.wait(0.5);
		this.#whipped = false;
	}

	letGo() {
		this.#gone = true;
		this.#fallsFrom = this.#sack.object.position.y;
	}

	/** @param {number} t */
	lowerSack(t) {
		if (this.#fallsFrom === null) throw Error('the sack still hangs');
		this.#sack.object.position.y = THREE.MathUtils.lerp(this.#fallsFrom, SACK_LIES, t);
	}

	/** @param {number} time @param {THREE.Vector3} knotAt */
	frame(time, knotAt) {
		const { object, stone } = this.#sack;
		if (this.#fallsFrom === null) {
			object.position.set(HOOK.x + this.#swing.x * 0.12, this.#height.x, HOOK.z);
			object.rotation.z = this.#swing.x * 0.1;
		}
		const wet = clamp(this.#wetness.x, 0, 1);
		stone.color.copy(DRY).lerp(WET, wet);
		stone.roughness = 0.95 - wet * 0.72;
		this.#draw(time, knotAt);
	}

	/** @param {number} time @param {THREE.Vector3} knotAt */
	#draw(time, knotAt) {
		const slack = this.#slack.x;
		const tremble = slack < 0.2 ? Math.sin(time * 70) * 0.006 * liveliness : 0;
		const { ring, hook, cleat } = tied(this.#now);
		const numbers = [...knotAt.toArray(), this.#sack.object.position.y, slack, this.#swing.x, tremble];
		const { sack } = this.#now.rig;
		if (!this.#looks.changeTo([ring, hook, cleat, sack, this.#whipped, this.#gone, ...numbers])) return;
		for (const part of [...this.#thread.children]) discardButMaterials(part);
		if (this.#gone) return;
		if (ring) this.#thread.add(knot(knotAt), ...this.#fromDoor(knotAt, tremble));
		if (cleat) this.#thread.add(knot(KNOT_ON_CLEAT));
		if (hook) this.#thread.add(...this.#fromHook(tremble));
		if (cleat && !ring && !hook) this.#thread.add(...pile(CLEAT.clone().add(vec(-0.6, -0.08, 0.3))));
	}

	/** @param {THREE.Vector3} knotAt @param {number} tremble */
	#fromDoor(knotAt, tremble) {
		const { hook, cleat } = tied(this.#now);
		if (hook || cleat) return [line(knotAt, this.#farEnd(KNOT_ON_CLEAT), this.#slack.x, tremble)];
		const floor = vec(knotAt.x + 0.15, THREAD_LIES, knotAt.z + 0.5);
		return [line(knotAt, floor, 0, tremble), ...pile(floor)];
	}

	/** @param {number} tremble */
	#fromHook(tremble) {
		const { ring, cleat } = tied(this.#now);
		const parts = [];
		if (this.#now.rig.sack.startsWith('hanging')) parts.push(line(HOOK, this.sackAt, 0, tremble));
		else if (cleat) parts.push(line(HOOK, KNOT_ON_CLEAT, this.#slack.x * 0.4, tremble));
		else {
			const end = vec(HOOK.x + this.#swing.x * 0.5, 0.15 + (this.#whipped ? 1.4 : 0), HOOK.z);
			parts.push(line(HOOK, end, 0, tremble), knot(end));
		}
		if (ring) return parts;
		const floor = vec(HOOK.x - 0.5, THREAD_LIES, HOOK.z + 0.2);
		return [...parts, line(HOOK, floor, 0.1, tremble), ...pile(floor)];
	}
}
