// The slab that fills the doorway, with its iron bar and the roots that hold it.
import * as THREE from 'three';
import { breath } from '../../cave.js';
import { recordOf } from '../../lists.js';
import { MIDDLE } from '../../places.js';
import { relief } from '../../rock.js';
import { clamp, ease, fbm, mesh, noise, reshape, rough, vec } from '../../shape.js';
import { RootModel } from './roots.js';
import { ROOTS, heated, loose, pulling, taut } from './rules.js';
/** @import { How } from '../../room.ts' */
/** @import { Set } from '../../stage.js' */
/** @import { Cell, Root } from './cell.ts' */

/** @type {{ readonly [R in Root]: number }} */
const DEGREES = { top: 112, ur: 34, lr: -22, bot: -98, left: 196 };
/** @type {[number, number][]} */
const OUTLINE = [
	[-1.55, 1.45],
	[-0.5, 1.93],
	[0.95, 1.78],
	[1.78, 1.0],
	[1.98, -0.35],
	[1.35, -1.5],
	[0.1, -1.95],
	[-1.2, -1.62],
	[-1.95, -0.55],
	[-1.93, 0.6],
];
const REST = vec(0, MIDDLE, -0.75);

/** How far a point lies inside the outline. @param {number} x @param {number} y */
const inside = (x, y) =>
	Math.min(
		...OUTLINE.map(([ax, ay], i) => {
			const [bx, by] = OUTLINE[(i + 1) % OUTLINE.length];
			const [ex, ey] = [bx - ax, by - ay];
			return ((x - ax) * ey - (y - ay) * ex) / Math.hypot(ex, ey);
		}),
	);

/** The layered front of the slab. */
function face() {
	const geometry = new THREE.PlaneGeometry(4.2, 4.2, 150, 150);
	const points = geometry.attributes.position;
	const light = new THREE.Color('#74868a');
	const ore = new THREE.Color('#8f7a4c');
	const color = new THREE.Color();
	/** @type {number[]} */
	const colors = [];
	/** @param {number} x @param {number} y */
	const layer = (x, y) => (x * 0.35 + y * 0.94 + noise(x * 0.8, y * 0.8, 2) * 0.3) * 7;
	for (let i = 0; i < points.count; i++) {
		const [x, y] = [points.getX(i), points.getY(i)];
		color.set('#46565c').lerp(light, 0.5 + 0.5 * noise(x * 1.5, y * 3, 1));
		color.lerp(ore, 0.6 * clamp(Math.sin(layer(x, y)) * 6 - 5, 0, 1));
		colors.push(color.r, color.g, color.b);
	}
	geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
	const all = [...(geometry.index?.array ?? [])];
	const kept = [];
	for (let i = 0; i < all.length; i += 3) {
		const corners = all.slice(i, i + 3);
		if (corners.every((c) => inside(points.getX(c), points.getY(c)) > 0)) kept.push(...corners);
	}
	geometry.setIndex(kept);
	reshape(geometry, (x, y) => [x, y, 0.48 + Math.sin(layer(x, y)) * 0.025 + fbm(x * 2, y * 2, 4, 3) * 0.07]);
	return mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...relief(2, 2) }));
}

/** @param {THREE.Material} stone */
function slab(stone) {
	const outline = new THREE.Shape(OUTLINE.map(([x, y]) => new THREE.Vector2(x, y)));
	const bevel = { depth: 0.65, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 1 };
	return mesh(new THREE.ExtrudeGeometry(outline, bevel).translate(0, 0, -0.4), stone);
}

/** A straight iron bar on two brackets. */
function handle() {
	const steel = new THREE.MeshStandardMaterial({ color: '#aebfc0', metalness: 0.6, roughness: 0.4 });
	const bar = new THREE.Group();
	bar.position.set(-0.05, 0.3, 0.98);
	bar.rotation.z = -0.1;
	const rod = mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.2, 16), steel);
	rod.rotation.z = 1.571;
	bar.add(rod);
	for (const x of [-0.4, 0.4]) {
		const bracket = mesh(new THREE.BoxGeometry(0.15, 0.22, 0.5), steel);
		bracket.position.set(x, 0, -0.24);
		bar.add(bracket);
	}
	return bar;
}

export class Door {
	object = new THREE.Group();
	#set;
	#bar = handle();
	#push;
	#sag;
	#torn = 0;
	#free = false;

	/** @param {Set} set @param {Cell} now */
	constructor(set, now) {
		this.#set = set;
		const { world, motion } = set;
		const stone = new THREE.MeshStandardMaterial({ color: '#4b5b61', roughness: 0.95, ...relief(2, 2) });
		this.object.add(slab(stone), face(), this.#bar);
		this.object.position.copy(REST);
		this.#push = motion.spring(0, 90, 8);
		this.#sag = motion.spring(0, 60, 9);

		/** @param {Root} name */
		const root = (name) => {
			const seed = ROOTS.indexOf(name);
			const model = new RootModel({ name, degrees: DEGREES[name], seed, condition: now.roots[name] }, motion);
			const knob = mesh(rough(new THREE.CylinderGeometry(0.24, 0.32, 0.2, 7), 0.12, 4, seed), stone);
			knob.rotation.x = 1.571;
			knob.position.copy(model.along(1.22, 0.56)).sub(vec(0, MIDDLE, 0));
			this.object.add(knob);
			const socket = mesh(rough(new THREE.TorusGeometry(0.24, 0.11, 10, 24), 0.4, 4, seed), stone);
			socket.position.copy(model.along(3, -0.35));
			world.add(socket, ...model.parts);
			return model;
		};
		this.roots = recordOf(ROOTS, root);
		world.add(this.object);
	}

	/** @param {Cell} now @param {How} how */
	show(now, how) {
		this.#push.go(heated(now) ? 0.6 : pulling(now) ? 0.4 : loose(now) ? 0.16 : 0, how);
		this.#sag.go(loose(now) ? 1 : 0, how);
		for (const name of ROOTS) {
			this.roots[name].tight.go(taut(now) && now.holding === name ? 1 : 0, how);
			this.roots[name].show(now.roots[name]);
		}
	}

	/** It hasn't been torn out of the wall. */
	get standing() {
		return !this.#free;
	}

	/** A point beside the bar, wherever the door is now. @param {THREE.Vector3} beside */
	#atBar(beside) {
		this.object.updateMatrixWorld();
		return this.#bar.getWorldPosition(vec(0, 0, 0)).add(beside);
	}

	/** Where the hand grips the bar. */
	get gripAt() {
		return this.#atBar(vec(-0.1, 0, 0.08));
	}

	/** Where the thread is tied to the bar. */
	get knotAt() {
		return this.#atBar(vec(0.5, -0.06, 0.02));
	}

	/** @param {number} speed */
	lurch(speed) {
		this.#push.speed += speed;
	}

	/** @param {number} distance */
	nudge(distance) {
		this.#push.x += distance;
	}

	/** Someone pulls the door until the root that holds it goes tight. @param {Root} holding @param {Promise<void>} pull */
	async test(holding, pull) {
		const { tight } = this.roots[holding];
		const [wasTight, wasPushed] = [tight.target, this.#push.target];
		tight.target = 1;
		this.#push.target = wasPushed + 0.16;
		await pull;
		tight.target = wasTight;
		this.#push.target = wasPushed;
	}

	/** Grit cracks off around the edge of the door. */
	crumble(count = 40) {
		for (let i = 0; i < count; i++) {
			const angle = Math.random() * 6.283;
			const r = 1.95 + Math.random() * 0.15;
			this.#set.air.grit(vec(Math.cos(angle) * r, Math.sin(angle) * r + MIDDLE, 0.05), 0.5);
		}
	}

	/** Grit falls off one root. @param {Root} name @param {number} count */
	shed(name, count) {
		const [from, to] = [this.roots[name].along(1.35, 0.3), this.roots[name].along(2.5, 0.2)];
		for (let i = 0; i < count; i++) {
			this.#set.air.grit(
				from
					.clone()
					.lerp(to, Math.random())
					.add(vec(0, -0.08, 0.1)),
			);
		}
	}

	/** The cut ends are pulled apart. */
	async tear() {
		await this.#set.motion.tween(0.18, (t) => {
			this.#torn = t;
		});
		for (const root of Object.values(this.roots)) for (const part of root.tornParts) this.object.attach(part);
	}

	/** The door tips out of the wall and falls over. @param {(t: number) => void} draw */
	async fall(draw) {
		this.#free = true;
		this.#push.hold();
		const from = this.object.position.clone();
		await this.#set.motion.tween(1.15, (t) => {
			const k = t * t;
			this.object.position.set(from.x + k * 0.5, from.y - 1.45 * k * k, from.z + 2.5 * ease(t));
			this.object.rotation.x = -1.25 * k;
			draw(t);
		});
	}

	/** @param {number} seconds @param {number} time */
	frame(seconds, time) {
		const swell = breath(time);
		if (!this.#free) {
			this.object.position.copy(REST).add(vec(0, this.#sag.x * -0.12, this.#push.x + swell * 0.012));
			this.object.scale.setScalar(1 + swell * 0.004);
		}
		const door = { push: this.#push.x, sag: this.#sag.x * -0.12, torn: this.#torn };
		for (const root of Object.values(this.roots)) root.frame(seconds, door, this.#set.flame.burning);
	}
}
