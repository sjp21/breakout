// The cave around every room: a wide chamber, the doorway with its rim, the throat behind it, and glowing roots.
import * as THREE from 'three';
import { glow } from './light.js';
import { FLOOR, MIDDLE } from './places.js';
import { Tissue, dripstone, relief } from './rock.js';
import { clamp, fbm, mesh, noise, reshape, rough, vec } from './shape.js';
/** @import { Triple } from './shape.js' */

/**
 * What makes one room's cave different from another's.
 * `seed` gives the stone its own shape. `keepClear` lists places along the ceiling, from left to right, without dripstone.
 * `fill` says from where, left to right, light falls on the traveler and on the wall beside them.
 * @typedef {{
 *   fog: string, wall: string, glow: string, lamp: string, rim: { color: string, glow: number }, seed: number,
 *   traveler: 'left' | 'right', keepClear: readonly number[], fill: { traveler: number, wall: number },
 * }} Setting
 */

const DOORWAY = 2.25;

/** A tunnel with ribs, wider than round, with a flattened floor. */
function tunnel(
	/** @type {{ width: number, height: number, from: number, to: number, around: number, along: number, bumps: number }} */ size,
	/** @type {number} */ seed,
) {
	/** @param {number} n */
	const squared = (n) => Math.sign(n) * Math.abs(n) ** 0.72;
	return reshape(new THREE.PlaneGeometry(1, 1, size.around, size.along), (u, v) => {
		const angle = (u + 0.5) * -6.28318 - 1.5708;
		const z = size.from + (v + 0.5) * (size.to - size.from);
		const x = squared(Math.cos(angle)) * size.width;
		const y = squared(Math.sin(angle)) * size.height;
		const rib = Math.abs(Math.sin(z * 1.25 + noise(x * 0.4, y * 0.4, seed) * 1.2)) ** 6;
		const k = 1 + fbm(x * 0.55 + seed, y * 0.55, z * 0.5, 4) * size.bumps - rib * 0.055;
		return [x * k, y * k < FLOOR ? FLOOR + (y * k - FLOOR) * 0.22 : y * k, z];
	});
}

/** How far the back wall stands out, at a distance from the middle of the doorway. */
function wallDepth(
	/** @type {number} */ x,
	/** @type {number} */ y,
	/** @type {number} */ r,
	/** @type {number} */ seed,
) {
	const lip = Math.exp(-((r - DOORWAY) ** 2) * 9);
	const bumps = fbm(x * 0.7 + seed, y * 0.7, 3, 4) * 0.8 * clamp(r - 2, 0, 1);
	return bumps + lip * 0.5 + Math.max(0, r - 4) * 0.22;
}

/** Ring `i` of the three that line the doorway. @param {number} i @param {number} seed */
function rimShape(i, seed) {
	return reshape(new THREE.TorusGeometry(2.12 + i * 0.17, 0.15 - i * 0.025, 18, 140), (x, y, z) => {
		const k = 1 + noise(x * 1.3 + i * 5, y * 1.3, seed) * 0.045;
		return [x * k, y * k, z + noise(x, y, i * 3 + seed) * 0.12 - 0.55 + i * 0.03];
	});
}

/** The path of one glowing root, from the doorway outward over the wall. @param {number} i @param {number} seed */
function rootPath(i, seed) {
	const path = [];
	let angle = (i / 15) * 6.283 + 0.2;
	let r = 2.5;
	for (let k = 0; k < 9; k++) {
		const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
		if (Math.abs(x) > 5.5 || y > 3 || y < -2.2) break;
		path.push(vec(x, y + MIDDLE, -0.86 + wallDepth(x, y, r, seed)));
		angle += noise(i * 3.3, k * 0.8, seed) * 0.3;
		r += 0.36;
	}
	return path;
}

/** Glowing roots that end in pods, grown and not built. @param {THREE.Material} material @param {number} seed */
function glowingRoots(material, seed) {
	const all = new THREE.Group();
	const pod = rough(new THREE.SphereGeometry(0.11, 14, 10), 0.4, 6);
	for (let i = 0; i < 15; i++) {
		const path = rootPath(i, seed);
		const end = path.at(-1);
		if (!end || path.length < 3) continue;
		all.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 40, 0.024, 6), material, false));
		for (let k = 0; k < 3; k++) {
			const o = mesh(pod, material, false);
			o.position.set(end.x + (k - 1) * 0.13, end.y + Math.sin(k * 2.4) * 0.12, end.z + 0.06);
			o.scale.setScalar(0.6 + ((k * 7) % 3) * 0.25);
			all.add(o);
		}
	}
	return all;
}

/** @param {THREE.Material} stone @param {Setting} setting */
function ceiling(stone, { seed, keepClear }) {
	const all = new THREE.Group();
	for (let i = 0; i < 26; i++) {
		const x = noise(i * 1.7, 3, seed) * 9;
		const length = 0.4 + Math.abs(noise(i, 9, seed)) * 1.5;
		const inTheWay = Math.abs(x) <= 1.2 || keepClear.some((clear) => Math.abs(x - clear) <= 0.7);
		if (inTheWay) continue;
		const o = dripstone(length, stone, i);
		o.position.set(x, 2.95 - length * 0.3, i * 0.33 - 0.5);
		all.add(o);
	}
	return all;
}

export class Cave {
	/** @param {Setting} setting */
	constructor(setting) {
		const { seed, wall, rim } = setting;
		const stone = new THREE.MeshStandardMaterial({
			color: wall,
			side: THREE.BackSide,
			roughness: 1,
			...relief(9, 7),
			normalScale: new THREE.Vector2(1.1, 1.1),
		});
		const wide = { width: 6.1, height: 3.25, from: -1.6, to: 26, around: 180, along: 150, bumps: 0.2 };
		const narrow = { width: 2.35, height: 2.25, from: -15, to: -1, around: 70, along: 60, bumps: 0.16 };
		this.object = new THREE.Group();
		for (const size of [wide, narrow]) {
			const o = mesh(tunnel(size, seed), stone);
			o.castShadow = false;
			this.object.add(o);
		}

		const backWall = reshape(new THREE.RingGeometry(2.02, 9, 150, 60), (x, y) => [
			x,
			y,
			-1 + wallDepth(x, y, Math.hypot(x, y), seed),
		]);
		const twoSided = Object.assign(stone.clone(), { side: THREE.DoubleSide, ...relief(5, 5) });
		const tissue = new Tissue({ color: rim.color, rim: setting.glow, rimAmount: rim.glow, ...relief(8, 1) });
		const doorway = [mesh(backWall, twoSided), ...[0, 1, 2].map((i) => mesh(rimShape(i, seed), tissue))];
		for (const o of doorway) o.position.y = MIDDLE;
		this.object.add(...doorway);

		this.glowing = new THREE.MeshStandardMaterial({ color: '#0b2a2a', emissive: setting.glow, roughness: 0.4 });
		this.object.add(glowingRoots(this.glowing, seed));
		this.object.add(ceiling(Object.assign(stone.clone(), { side: THREE.FrontSide }), setting));

		/** The light at the far end of the throat, which floods in when the way is open. */
		this.beyond = glow(setting.glow, 14, vec(0, 0.2, -4), 9);
		this.object.add(
			glow(setting.glow, 16, vec(4.6, 1.6, 1.4), 11),
			glow(setting.glow, 11, vec(-4.9, 1.9, 0.6), 9),
			glow('#7a5cff', 14, vec(0.5, 2.9, 5), 11),
			this.beyond,
			glow('#ffe3c4', 9, vec(setting.fill.traveler, 1.6, 6.2), 5.5),
			glow(setting.glow, 7, vec(setting.fill.wall, 0.6, 2), 3.5),
		);
	}

	/** @param {number} time */
	frame(time) {
		this.glowing.emissiveIntensity = 0.8 + breath(time) * 0.25;
	}
}

/** The slow swelling of everything in the caves, between -1 and 1. @param {number} time */
export const breath = (time) => Math.sin(time * 1.25);
