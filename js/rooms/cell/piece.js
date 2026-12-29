// The loose piece of root on the bench, where the player can try things out.
import * as THREE from 'three';
import { BENCH } from '../../places.js';
import { plinth, relief } from '../../rock.js';
import { fbm, mesh, reshape, vec } from '../../shape.js';
import { THREAD, pebbleShape, pebbleStone } from './props.js';
import { BARK, Cut, PASTE, cutMaterial } from './roots.js';
/** @import { How } from '../../room.ts' */
/** @import { Set } from '../../stage.js' */
/** @import { Cell } from './cell.ts' */

/** One half of the piece, flat where it can break. @param {number} side -1 or 1 @param {THREE.Material} bark */
function half(side, bark) {
	const shape = reshape(new THREE.SphereGeometry(0.34, 30, 22), (px, py, pz) => {
		const long = Math.sign(px) * Math.abs(px / 0.34) ** 0.6 * 0.52;
		const [y, z] = [py * 0.74, pz * 0.74];
		const k = 1 + fbm(long * 3, y * 3, z * 3, 3) * 0.28;
		return [long * side < 0 ? 0 : long * k, y * k, z * k];
	});
	return mesh(shape, bark);
}

/** A slot with a dark inside and glowing edges. @param {THREE.Material} glowing */
function slot(glowing) {
	const length = 0.24;
	const edge = mesh(new THREE.SphereGeometry(1, 24, 12), glowing, false);
	edge.scale.set(length * 1.06, 0.09, 0.05);
	const hole = mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: '#07030a' }), false);
	hole.scale.set(length, 0.062, 0.062);
	const all = new THREE.Group().add(edge, hole);
	all.position.set(0, 0.1, 0.3);
	all.rotation.set(-0.35, 0, 0.3);
	return all;
}

export class LoosePiece {
	#left;
	#right;
	#edges = cutMaterial();
	#slot = slot(this.#edges);
	#paste = mesh(
		new THREE.SphereGeometry(0.24, 28, 12),
		new THREE.MeshStandardMaterial({ color: PASTE, roughness: 0.95 }),
	);
	#loop = mesh(new THREE.TorusGeometry(0.33, 0.022, 8, 50), THREAD);
	#pebble = mesh(pebbleShape(), pebbleStone());
	#split;

	/** @param {Set} set @param {string} stone */
	constructor(set, stone) {
		const bark = new THREE.MeshStandardMaterial({ color: BARK, roughness: 0.85, ...relief(1, 3) });
		this.cut = new Cut(set.motion);
		this.#left = half(-1, bark);
		this.#right = half(1, bark);
		this.#split = set.motion.spring(0, 90, 9);
		this.#paste.scale.set(1.1, 0.7, 0.3);
		this.#paste.position.set(0, 0.1, 0.22);
		this.#paste.rotation.x = -0.35;
		this.#loop.rotation.y = 1.571;
		this.#pebble.position.y = 0.35;
		const all = new THREE.Group().add(this.#left, this.#right, this.#slot, this.#paste, this.#loop, this.#pebble);
		all.position.copy(BENCH);
		set.world.add(plinth(stone), all);
	}

	/** @param {Cell} now @param {How} how */
	show({ piece }, how) {
		this.#paste.visible = piece === 'paste' || piece === 'cut open';
		this.#loop.visible = piece === 'thread';
		this.#pebble.visible = piece === 'pebble';
		this.cut.open = piece === 'cut open' ? 1 : 0;
		this.squeeze(0);
		this.#split.go(piece === 'crushed' ? 1 : 0, how);
		const isFresh = piece !== 'crushed' && this.#split.x > 0.5;
		if (isFresh) this.#split.x = 0;
	}

	/** The thread around it shrinks. @param {number} t */
	squeeze = (t) => {
		this.#loop.scale.set(1 - t * 0.35, 0.85 - t * 0.25, 1);
	};

	frame() {
		const split = this.#split.x;
		for (const [part, side] of /** @type {const} */ ([
			[this.#left, -1],
			[this.#right, 1],
		])) {
			part.position.set(side * split * 0.16, -split * 0.05, 0);
			part.rotation.z = -side * split * 0.5;
		}
		const { open, heat } = this.cut;
		this.#slot.visible = open > 0.02;
		this.#slot.scale.set(open || 0.01, open || 0.01, 1);
		this.#edges.emissiveIntensity = heat * 5;
	}
}

/** Where water lands on it. */
export const PIECE_TOP = BENCH.clone().add(vec(0, 0.24, 0.12));
