// The supplies of the clot.
import * as THREE from 'three';
import { assemble, plain, torch, wrench } from '../../props.js';
import { copies, mesh, noise, onBall, rough, vec } from '../../shape.js';
/** @import { Room } from '../../room.ts' */
/** @import { ClotKind } from './clot.ts' */

function lumpModel() {
	const black = { color: '#14161c', roughness: 0.35, metalness: 0.3, flatShading: true };
	const ice = { color: '#dff6ff', emissive: '#6fd0ff', emissiveIntensity: 0.8 };
	const count = 46;
	const crystals = copies(new THREE.OctahedronGeometry(0.018), new THREE.MeshStandardMaterial(ice), count, (o, i) => {
		o.position.copy(onBall(i, count)).multiplyScalar(0.235);
	});
	const rock = rough(new THREE.IcosahedronGeometry(0.24, 1), 0.7, 4, 3);
	return assemble(mesh(rock, new THREE.MeshStandardMaterial(black)), crystals);
}

function clayModel() {
	const red = new THREE.MeshStandardMaterial({ color: '#b5432a', roughness: 0.7 });
	return assemble(mesh(rough(new THREE.SphereGeometry(0.24, 32, 24), 0.5, 3.2, 8), red));
}

export const DRY_MOSS = '#b9a86a';

/** A tuft of moss, and the material that turns green as it drinks. */
export function mossTuft() {
	const count = 420;
	const blade = new THREE.ConeGeometry(0.022, 0.2, 5).translate(0, 0.1, 0);
	const surface = new THREE.MeshStandardMaterial({
		color: DRY_MOSS,
		roughness: 0.9,
		emissive: '#2c3a10',
		emissiveIntensity: 0.4,
	});
	const blades = copies(blade, surface, count, (o, i) => {
		const out = onBall(i, count, 2.39996);
		o.position.copy(out).multiplyScalar(0.17 + 0.05 * noise(out.x * 3, out.y * 3, out.z * 3));
		const lean = out.add(vec(Math.sin(i) * 0.4, Math.cos(i * 1.7) * 0.4, 0)).normalize();
		o.quaternion.setFromUnitVectors(vec(0, 1, 0), lean);
		o.scale.setScalar(0.7 + ((i * 13) % 10) / 12);
	});
	blades.castShadow = true;
	return { object: assemble(blades, mesh(new THREE.SphereGeometry(0.2, 16, 12), surface)), surface };
}

/** @type {Room<ClotKind>['props']} */
export const props = {
	lump: plain(lumpModel),
	clay: plain(clayModel),
	moss: plain(() => mossTuft().object),
	torch,
	wrench,
};
