// Shapes, and the noise that makes them look grown instead of built.
import * as THREE from 'three';
/** @typedef {[number, number, number]} Triple */

/** @param {number} x @param {number} y @param {number} z */
export const vec = (x, y, z) => new THREE.Vector3(x, y, z);
/** @param {Triple[]} points */
export const curve = (points) => new THREE.CatmullRomCurve3(points.map((p) => vec(...p)));

export const { clamp } = THREE.MathUtils;
/** @param {number} t */
export const ease = (t) => t * t * (3 - 2 * t);
/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;

/** The numbers 0 to 255 in a fixed random order, twice in a row. */
const SHUFFLED = (() => {
	const order = [...Array(256).keys()];
	let seed = 7;
	for (let i = 255; i; i--) {
		seed = (seed * 16807) % 2147483647;
		const j = seed % (i + 1);
		[order[i], order[j]] = [order[j], order[i]];
	}
	return Uint8Array.from([...order, ...order]);
})();

/** Smooth noise between -1 and 1. @param {number} x @param {number} y @param {number} z */
export function noise(x, y, z) {
	const [X, Y, Z] = [Math.floor(x), Math.floor(y), Math.floor(z)];
	const [u, v, w] = [ease(x - X), ease(y - Y), ease(z - Z)];
	/** @param {number} i @param {number} j @param {number} k */
	const at = (i, j, k) => SHUFFLED[SHUFFLED[SHUFFLED[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 127.5 - 1;
	/** @param {number} k */
	const layer = (k) => mix(mix(at(0, 0, k), at(1, 0, k), u), mix(at(0, 1, k), at(1, 1, k), u), v);
	return mix(layer(0), layer(1), w);
}

/** Noise with finer noise on top. @param {number} x @param {number} y @param {number} z */
export function fbm(x, y, z, octaves = 4) {
	let sum = 0;
	let size = 0.5;
	for (let i = 0; i < octaves; i++) {
		sum += size * noise(x, y, z);
		x *= 2.03;
		y *= 2.03;
		z *= 2.03;
		size *= 0.5;
	}
	return sum;
}

/**
 * Moves every point of a shape.
 * @template {THREE.BufferGeometry} G @param {G} geometry @param {(x: number, y: number, z: number) => Triple} move @returns {G}
 */
export function reshape(geometry, move) {
	const p = geometry.attributes.position;
	for (let i = 0; i < p.count; i++) p.setXYZ(i, ...move(p.getX(i), p.getY(i), p.getZ(i)));
	geometry.computeVertexNormals();
	return geometry;
}

/**
 * Makes a shape uneven.
 * @template {THREE.BufferGeometry} G @param {G} geometry @param {number} amount @param {number} detail @returns {G}
 */
export const rough = (geometry, amount, detail, seed = 0) =>
	reshape(geometry, (x, y, z) => {
		const k = 1 + fbm(x * detail + seed, y * detail, z * detail, 3) * amount;
		return [x * k, y * k, z * k];
	});

/** @template {THREE.BufferGeometry} G @template {THREE.Material} M @param {G} geometry @param {M} material */
export function mesh(geometry, material, shadow = true) {
	const o = new THREE.Mesh(geometry, material);
	o.castShadow = o.receiveShadow = shadow;
	return o;
}

/**
 * Many copies of one shape, each placed by `put`.
 * @param {THREE.BufferGeometry} geometry @param {THREE.Material} material @param {number} count
 * @param {(o: THREE.Object3D, i: number) => void} put
 */
export function copies(geometry, material, count, put) {
	const all = new THREE.InstancedMesh(geometry, material, count);
	const one = new THREE.Object3D();
	for (let i = 0; i < count; i++) {
		put(one, i);
		one.updateMatrix();
		all.setMatrixAt(i, one.matrix);
	}
	return all;
}

/** Point `i` of `count`, spread evenly over a ball. */
export function onBall(/** @type {number} */ i, /** @type {number} */ count, turn = 2.4) {
	const y = 1 - (2 * (i + 0.5)) / count;
	const r = Math.sqrt(1 - y * y);
	return vec(Math.cos(i * turn) * r, y, Math.sin(i * turn) * r);
}

/** Takes something out of the scene and frees its shapes on the graphics card. Materials are shared. @param {THREE.Object3D} o */
export function discard(o) {
	o.removeFromParent();
	o.traverse((part) => {
		if (part instanceof THREE.Mesh || part instanceof THREE.Points) part.geometry.dispose();
		if (part instanceof THREE.Light || part instanceof THREE.InstancedMesh) part.dispose();
	});
}
