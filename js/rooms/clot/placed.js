// What the player has stuck on the clot, a vein or the scrap. It pops up when it's put there, and moss swells as it drinks.
import * as THREE from 'three';
import { discard, ease, vec } from '../../shape.js';
import { DRY_MOSS, mossTuft, props } from './props.js';
import { SPOTS, on, onScrap } from './rules.js';
/** @import { How } from '../../room.ts' */
/** @import { Clot, ClotKind } from './clot.ts' */

/** @typedef {ClotKind['spot']} Spot */
/** @typedef {'lump' | 'clay' | 'moss'} Thing */
/** @typedef {{ thing: Thing, object: THREE.Object3D, surface: THREE.MeshStandardMaterial | null, size: number, popped: number, drunk: number, swell: number }} Model */

const DRY = new THREE.Color(DRY_MOSS);
const GREEN = new THREE.Color('#4fae4a');

export class PlacedThings {
	/** @type {Map<Spot, Model>} */
	#models = new Map();
	#world;
	#at;

	/** @param {THREE.Group} world @param {(spot: Spot) => THREE.Vector3} at */
	constructor(world, at) {
		this.#world = world;
		this.#at = at;
	}

	/** @param {Clot} now @param {How} how */
	show(now, how) {
		for (const spot of SPOTS) {
			const thing = spot === 'scrap' ? onScrap(now) : on(now, spot);
			if (this.#models.get(spot)?.thing === thing) continue;
			this.remove(spot);
			if (thing !== 'nothing') this.put(spot, thing, how);
		}
	}

	/** @param {Spot} spot @param {Thing} thing @param {How} how @param {number} [swell] how much moss grows as it drinks */
	put(spot, thing, how, swell = 0.6) {
		const done = how === 'at once' ? 1 : 0;
		const { object, surface } = thing === 'moss' ? mossTuft() : { object: props[thing].model(), surface: null };
		const small = spot === 'scrap';
		object.position.copy(this.#at(spot)).add(vec(0, small ? 0.12 : 0, 0));
		this.#world.add(object);
		this.#models.set(spot, { thing, object, surface, size: small ? 0.5 : 1.15, popped: done, drunk: done, swell });
	}

	/** @param {Spot} spot */
	remove(spot) {
		const model = this.#models.get(spot);
		if (model) discard(model.object);
		this.#models.delete(spot);
	}

	/** The clay trembles harder and harder before it hits back. @param {Spot} spot @param {number} t */
	tremble(spot, t) {
		const model = this.#models.get(spot);
		if (model) model.object.position.x = this.#at(spot).x + Math.sin(t * 90) * 0.05 * t;
	}

	/** @param {number} seconds @param {number} time */
	frame(seconds, time) {
		for (const model of this.#models.values()) {
			model.popped = Math.min(1, model.popped + seconds * 5);
			let size = model.size * ease(model.popped);
			if (model.surface) {
				model.drunk = Math.min(1, model.drunk + seconds * 0.7);
				model.surface.color.copy(DRY).lerp(GREEN, model.drunk);
				size *= 1 + model.swell * ease(model.drunk);
			}
			model.object.scale.setScalar(Math.max(0.01, size));
			if (model.thing === 'clay' && Math.random() < 0.5) model.object.rotation.z = Math.sin(time * 45) * 0.03;
		}
	}
}
