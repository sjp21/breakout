// The things you hold: what every item needs, and the two tools that come along to every room.
import * as THREE from 'three';
import { curve, mesh } from './shape.js';
/** @import { Triple } from './shape.js' */

/**
 * How an item is held while it's used. One that `mirrors` turns the other way in the hand of a traveler on the right.
 * @typedef {{ turn: Triple, offset: Triple, mirrors?: true }} Grip
 */
/**
 * An item: its model, how it's turned for its picture in the tray, and its grip.
 * @typedef {{ model: () => THREE.Group, photo: Triple, grip: Grip }} Prop
 */

/** How most things are photographed and held. */
export const PHOTO = /** @type {Triple} */ ([0.28, -0.45, 0]);
export const GRIP = {
	turn: /** @type {Triple} */ ([0.2, -0.3, 0]),
	offset: /** @type {Triple} */ ([0, 0, 0.12]),
};
/** @param {() => THREE.Group} model @returns {Prop} */
export const plain = (model) => ({ model, photo: PHOTO, grip: GRIP });

export const STEEL = new THREE.MeshStandardMaterial({ color: '#aeb9bd', metalness: 0.9, roughness: 0.32 });
export const ORANGE = new THREE.MeshStandardMaterial({ color: '#ff6a1f', metalness: 0.1, roughness: 0.45 });
const BLACK = new THREE.MeshStandardMaterial({ color: '#1a1e22', roughness: 0.7 });

/** @param {THREE.Object3D[]} parts */
export const assemble = (...parts) => new THREE.Group().add(...parts);

/** @template {THREE.Object3D} O @param {O} o @param {Triple} position @returns {O} */
export function placed(o, ...position) {
	o.position.set(...position);
	return o;
}

function torchModel() {
	const dome = new THREE.SphereGeometry(0.13, 24, 12, 0, 6.3, 0, 1.57);
	const pipe = curve([
		[0, 0, 0.5],
		[0, 0.1, 0.42],
		[0, 0.07, 0.22],
		[0, 0, 0.04],
	]);
	const bands = [-0.36, -0.7].map((y) => {
		const band = placed(mesh(new THREE.TorusGeometry(0.131, 0.013, 8, 32), BLACK), 0, y, 0.5);
		band.rotation.x = 1.571;
		return band;
	});
	const nozzle = placed(mesh(new THREE.CylinderGeometry(0.062, 0.042, 0.13, 18), BLACK), 0, 0.012, 0.06);
	nozzle.rotation.x = 1.25;
	return assemble(
		placed(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.62, 24), ORANGE), 0, -0.52, 0.5),
		placed(mesh(dome, ORANGE), 0, -0.21, 0.5),
		...bands,
		placed(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 16), STEEL), 0, -0.06, 0.5),
		mesh(new THREE.TubeGeometry(pipe, 24, 0.03, 10), STEEL),
		nozzle,
	);
}

function wrenchModel() {
	const outline = new THREE.Shape();
	outline.moveTo(-0.07, -0.95);
	outline.absarc(0, -0.95, 0.07, Math.PI, 0);
	outline.lineTo(0.06, -0.2);
	outline.quadraticCurveTo(0.2, -0.14, 0.2, 0.04);
	outline.lineTo(0.1, 0.16);
	outline.lineTo(0.07, -0.02);
	outline.lineTo(-0.07, -0.02);
	outline.lineTo(-0.1, 0.16);
	outline.lineTo(-0.2, 0.04);
	outline.quadraticCurveTo(-0.2, -0.14, -0.06, -0.2);
	outline.closePath();
	const bevel = { depth: 0.06, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 };
	const grip = placed(mesh(new THREE.CapsuleGeometry(0.085, 0.36, 6, 14), ORANGE), 0, -0.72, 0);
	grip.scale.z = 0.6;
	return assemble(placed(mesh(new THREE.ExtrudeGeometry(outline, bevel), STEEL), 0, 0, -0.03), grip);
}

/** @type {Prop} */
export const torch = {
	model: torchModel,
	photo: [0.28, -0.9, 0],
	grip: { turn: [0.1, -0.5, 0], offset: [0, 0, 0.16], mirrors: true },
};
/** @type {Prop} */
export const wrench = {
	model: wrenchModel,
	photo: [0.28, -0.45, -0.6],
	grip: { turn: [0.2, -0.3, 0.5], offset: [0.12, 0.1, 0.3] },
};
