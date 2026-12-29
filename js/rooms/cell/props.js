// The supplies of the cell.
import * as THREE from 'three';
import { GRIP, ORANGE, PHOTO, STEEL, assemble, placed, plain, torch, wrench } from '../../props.js';
import { copies, mesh, onBall, rough, vec } from '../../shape.js';
/** @import { Room } from '../../room.ts' */
/** @import { CellKind } from './cell.ts' */

export const THREAD = new THREE.MeshStandardMaterial({
	color: '#f3e3c2',
	roughness: 0.5,
	emissive: '#5a4326',
	emissiveIntensity: 0.35,
});
export const pebbleShape = () => rough(new THREE.IcosahedronGeometry(0.13, 2), 0.5, 9);
export const PEBBLE = '#efeadd';
export const pebbleStone = () => new THREE.MeshStandardMaterial({ color: PEBBLE, roughness: 0.95 });

/** A net of thread full of pebbles, hanging from its top. */
export function pebbleSack(scale = 1) {
	const count = 95;
	const stone = pebbleStone();
	const pebbles = copies(pebbleShape(), stone, count, (o, i) => {
		const { x, y, z } = onBall(i, count, 2.39996);
		const narrow = 0.4 * (y > 0 ? 1 - y * 0.45 : 1);
		o.position.set(x * narrow, y * 0.48 - 0.5, z * narrow);
		o.rotation.set(i, i * 2, i * 3);
		o.scale.setScalar(0.85 + ((i * 37) % 10) / 22);
	});
	pebbles.castShadow = pebbles.receiveShadow = true;
	const object = assemble(pebbles);
	for (let i = 0; i < 6; i++) {
		const angle = (i / 6) * 6.283;
		const outline = [
			[0, 0.05],
			[0.2, -0.12],
			[0.44, -0.5],
			[0.36, -0.85],
			[0, -1.05],
		].map(([r, y]) => vec(Math.cos(angle) * r, y, Math.sin(angle) * r));
		object.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline), 24, 0.014, 6), THREAD));
	}
	for (const [r, y] of [
		[0.4, -0.3],
		[0.46, -0.55],
		[0.37, -0.8],
	]) {
		const ring = placed(mesh(new THREE.TorusGeometry(r, 0.013, 6, 40), THREAD), 0, y, 0);
		ring.rotation.x = Math.PI / 2;
		object.add(ring);
	}
	object.scale.setScalar(scale);
	return { object, stone };
}

function threadModel() {
	const loops = Array.from({ length: 9 }, (_, i) => {
		const loop = mesh(new THREE.TorusGeometry(0.27 + Math.sin(i * 2.1) * 0.03, 0.022, 8, 48), THREAD);
		loop.rotation.set(1.5 + Math.sin(i * 1.7) * 0.12, Math.cos(i * 2.3) * 0.12, 0);
		return placed(loop, 0, (i - 4) * 0.03, 0);
	});
	return assemble(...loops);
}

function pasteModel() {
	const grey = new THREE.MeshStandardMaterial({ color: '#7d8588', roughness: 0.85 });
	const heap = placed(mesh(rough(new THREE.SphereGeometry(0.24, 24, 16), 0.35, 5), grey), 0, 0.11, 0);
	heap.scale.y = 0.5;
	return assemble(mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.2, 32), STEEL), heap);
}

/** Where water runs out of the flask, from its middle. */
export const FLASK_MOUTH = vec(0, 0.38, 0);

function flaskModel() {
	const glass = new THREE.MeshPhysicalMaterial({
		color: '#bfe9ff',
		roughness: 0.08,
		transparent: true,
		opacity: 0.35,
		clearcoat: 1,
	});
	const outline = [
		[0, -0.4],
		[0.22, -0.4],
		[0.25, -0.3],
		[0.25, 0.02],
		[0.1, 0.2],
		[0.09, 0.34],
	].map(([x, y]) => new THREE.Vector2(x, y));
	const water = { color: '#2f9fe0', roughness: 0.1, emissive: '#0b4f7a', emissiveIntensity: 0.6 };
	return assemble(
		placed(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 24), new THREE.MeshStandardMaterial(water)), 0, -0.2, 0),
		mesh(new THREE.LatheGeometry(outline, 28), glass, false),
		placed(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 18), ORANGE), 0, 0.38, 0),
	);
}

/** @type {Room<CellKind>['props']} */
export const props = {
	thread: { model: threadModel, photo: [-0.7, -0.45, 0], grip: GRIP },
	sack: plain(() => assemble(placed(pebbleSack(0.8).object, 0, 0.42, 0))),
	paste: plain(pasteModel),
	water: { model: flaskModel, photo: PHOTO, grip: { turn: GRIP.turn, offset: [-0.25, 0.7, 0.05] } },
	torch,
	wrench,
};
