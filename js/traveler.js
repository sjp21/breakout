// The traveler in the orange suit: how they stand, reach and look around.
import * as THREE from 'three';
import { approach } from './motion.js';
import { relief } from './rock.js';
import { clamp, mesh, vec } from './shape.js';
/** @import { Triple } from './shape.js' */

const HEAD = 1.78;
const LAMP = vec(0.2, 0.16, -0.16);

/** @param {{ color: string } & THREE.MeshStandardMaterialParameters} look */
const material = (look) => new THREE.MeshStandardMaterial(look);

/** @param {number} radius @param {number} length */
const limb = (radius, length) => new THREE.CapsuleGeometry(radius, length, 8, 20);

/**
 * @param {THREE.Group} parent @param {THREE.BufferGeometry} shape @param {THREE.Material} surface
 * @param {Triple} position @param {Triple} [turn] @param {Triple} [scale]
 */
function put(parent, shape, surface, position, turn = [0, 0, 0], scale = [1, 1, 1]) {
	const o = mesh(shape, surface);
	o.position.set(...position);
	o.rotation.set(...turn);
	o.scale.set(...scale);
	parent.add(o);
}

const FLAT = 1.571;

function suitMaterials() {
	const cloth = { color: '#f0661c', roughness: 0.62, ...relief(3, 3), normalScale: new THREE.Vector2(0.35, 0.35) };
	return {
		suit: material(cloth),
		grey: material({ color: '#c9ccc4', roughness: 0.5 }),
		dark: material({ color: '#23292d', roughness: 0.6 }),
	};
}
/** @typedef {ReturnType<typeof suitMaterials>} Materials */

/** @param {THREE.Group} body @param {Materials} materials */
function buildBody(body, { suit, grey, dark }) {
	for (const s of [-1, 1]) {
		put(body, limb(0.15, 0.34), suit, [s * 0.17, 0.72, 0], [0, 0, s * 0.04]);
		put(body, limb(0.135, 0.28), suit, [s * 0.19, 0.3, 0.02]);
		put(body, limb(0.13, 0.16), dark, [s * 0.2, 0.09, -0.05], [FLAT, 0, 0], [1, 1.1, 0.8]);
		put(body, new THREE.TorusGeometry(0.145, 0.025, 8, 24), grey, [s * 0.18, 0.5, 0.01], [FLAT, 0, 0]);
	}
	put(body, limb(0.29, 0.34), suit, [0, 1.2, 0], [0, 0, 0], [1, 1, 0.82]);
	put(body, new THREE.TorusGeometry(0.27, 0.035, 8, 32), dark, [0, 0.94, 0], [FLAT, 0, 0], [1, 0.82, 1]);
	put(body, new THREE.BoxGeometry(0.44, 0.56, 0.2, 2, 2, 2), grey, [0, 1.27, 0.3]);
	for (const x of [-0.13, 0.13]) put(body, limb(0.075, 0.36), dark, [x, 1.27, 0.43]);
	const signal = material({ color: '#000', emissive: '#59ffd8', emissiveIntensity: 2.5 });
	put(body, new THREE.BoxGeometry(0.1, 0.07, 0.02), signal, [0, 1.5, 0.41]);
	put(body, new THREE.TorusGeometry(0.2, 0.045, 10, 28), dark, [0, 1.58, 0], [FLAT, 0, 0]);
}

/** @param {Materials} materials */
function buildHead({ suit, grey }) {
	const head = new THREE.Group();
	head.position.set(0, HEAD, 0);
	const visor = new THREE.MeshPhysicalMaterial({ color: '#1c2430', roughness: 0.06, metalness: 0.6, clearcoat: 1 });
	const bulb = material({ color: '#fff', emissive: '#ffe0b0', emissiveIntensity: 1.6 });
	put(head, new THREE.SphereGeometry(0.25, 32, 24), grey, [0, 0, 0]);
	put(head, new THREE.SphereGeometry(0.235, 32, 24, 0, 6.3, 0, 1.15), visor, [0, 0, -0.045], [-1.5, 0, 0]);
	put(head, new THREE.BoxGeometry(0.09, 0.32, 0.05), suit, [0, 0.1, 0.2], [-0.5, 0, 0]);
	put(head, new THREE.CylinderGeometry(0.05, 0.06, 0.1, 16), bulb, [0.2, 0.16, -0.1], [FLAT, 0, 0]);
	return head;
}

/** @param {Materials} materials @param {number} s -1 for the left arm, 1 for the right */
function buildArm({ suit, dark }, s) {
	const upper = new THREE.Group();
	const lower = new THREE.Group();
	upper.position.set(s * 0.34, 1.42, 0);
	lower.position.set(s * 0.07, -0.38, 0);
	put(upper, limb(0.105, 0.24), suit, [s * 0.04, -0.18, 0], [0, 0, s * 0.12]);
	put(lower, limb(0.095, 0.22), suit, [0, -0.14, 0]);
	put(lower, new THREE.SphereGeometry(0.105, 16, 12), dark, [0, -0.34, 0]);
	upper.add(lower);
	return { upper, lower };
}

/** What the traveler looks at with nothing to do. @param {number} time */
const wandering = (time) => vec(Math.sin(time * 0.27) * 0.35, 0.1 + Math.sin(time * 0.19) * 0.15, 0);

export class Traveler {
	/** @type {THREE.Vector3 | null} */
	#busyWith = null;
	#reach = 0;

	/** @param {'left' | 'right'} side where the traveler stands @param {number} time */
	constructor(side, time) {
		const materials = suitMaterials();
		this.side = side;
		this.object = new THREE.Group();
		this.object.name = 'traveler';
		this.head = buildHead(materials);
		this.arms = { left: buildArm(materials, -1), right: buildArm(materials, 1) };
		buildBody(this.object, materials);
		this.object.add(this.head, this.arms.left.upper, this.arms.right.upper);
		this.object.position.set(side === 'left' ? -3.5 : 3.7, -2.42, 3.1);
		this.object.rotation.y = side === 'left' ? -0.55 : 0.55;
		this.object.scale.setScalar(1.08);
		this.gaze = wandering(time);
		this.lampAt = vec(0, 0, 0);
	}

	/** Where the traveler holds something before using it. */
	get handAt() {
		return this.object.position.clone().add(vec(this.side === 'left' ? 0.75 : -0.75, 1.35, -0.5));
	}

	/** @param {THREE.Vector3} point */
	reachFor(point) {
		this.#busyWith = point;
	}

	rest() {
		this.#busyWith = null;
	}

	/** @param {number} seconds @param {number} time */
	frame(seconds, time) {
		this.#reach = approach(this.#reach, this.#busyWith ? 1 : 0, seconds * 7);
		const nearArm = this.side === 'left' ? this.arms.right : this.arms.left;
		[this.arms.left, this.arms.right].forEach((arm, i) => {
			const act = arm === nearArm ? this.#reach : this.#reach * 0.25;
			arm.upper.rotation.x = 0.06 + Math.sin(time * 1.6 + i) * 0.02 + act * 1.45;
			arm.lower.rotation.x = 0.25 + act * 0.25;
		});

		this.head.position.y = HEAD + Math.sin(time * 1.6) * 0.008;
		this.gaze.lerp(this.#busyWith ?? wandering(time), Math.min(1, seconds * 4));
		const ahead = this.object.worldToLocal(this.gaze.clone()).sub(this.head.position);
		const up = clamp(Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)), -0.6, 0.6);
		this.head.rotation.set(up, clamp(Math.atan2(-ahead.x, -ahead.z), -1, 1), 0, 'YXZ');
		this.head.updateWorldMatrix(true, false);
		this.lampAt = this.head.localToWorld(LAMP.clone());
	}
}
