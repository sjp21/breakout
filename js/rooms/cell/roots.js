// The five roots that grip the door. Each is two halves, so it can be cut.
import * as THREE from 'three';
import { Looks, approach } from '../../motion.js';
import { MIDDLE } from '../../places.js';
import { relief } from '../../rock.js';
import { clamp, ease, mesh, noise, rough, vec } from '../../shape.js';
import { sound } from '../../sound.js';
/** @import { Motion } from '../../motion.js' */
/** @import { RootCondition } from './cell.ts' */

export const BARK = '#7a6340';
export const PASTE = '#79838a';
const HOT = new THREE.Color('#e0a050');
const INSIDE = '#2a1030';
const AROUND = 13;
const ALONG = 41;

/** The glowing inside of a cut. */
export const cutMaterial = (roughness = 1) =>
	new THREE.MeshStandardMaterial({ color: INSIDE, roughness, emissive: '#ff6a1c', emissiveIntensity: 0 });

/** A cut made by the torch, in a root or in the loose piece. */
export class Cut {
	/** How far it is open, and how hot, from 0 to 1. */
	open = 0;
	heat = 0;
	#motion;

	/** @param {Motion} motion */
	constructor(motion) {
		this.#motion = motion;
	}

	/** @param {number} open */
	burn(open) {
		this.open = open;
		this.heat = 1;
	}

	/** Stays open and cools. */
	cool() {
		return this.#motion.tween(1.4, (t) => {
			this.heat = 1 - t;
		});
	}

	/** Stays open for a moment, then grows shut. @param {number} seconds */
	async heal(seconds) {
		this.burn(1);
		await this.#motion.wait(0.5);
		sound('heal');
		await this.#motion.tween(seconds, (t) => {
			this.open = 1 - ease(t);
			this.heat = 1 - t;
		});
	}
}

/** Bends one half of a root along a curve. */
function bend(
	/** @type {THREE.BufferGeometry} */ geometry,
	/** @type {THREE.Curve<THREE.Vector3>} */ path,
	/** @type {[number, number]} */ [from, to],
	/** @type {number} */ thickness,
	/** @type {number} */ seed,
) {
	const p = geometry.attributes.position;
	for (let j = 0; j < ALONG; j++) {
		const u = from + ((to - from) * j) / (ALONG - 1);
		const center = path.getPoint(u);
		const ahead = path.getTangent(u);
		const side = vec(0, 0, 1).cross(ahead).normalize();
		const up = ahead.clone().cross(side);
		const ridge = 1 + 0.16 * Math.max(0, Math.sin(u * 62)) ** 6;
		for (let i = 0; i < AROUND; i++) {
			const angle = (-i / (AROUND - 1)) * 6.28318;
			const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
			const r = thickness * ridge * (1 + noise(u * 9, cos * 1.5, seed * 5 + sin * 1.5) * 0.18);
			const point = center
				.clone()
				.addScaledVector(side, cos * r)
				.addScaledVector(up, sin * r);
			p.setXYZ(j * AROUND + i, point.x, point.y, point.z);
		}
	}
	p.needsUpdate = true;
	geometry.computeVertexNormals();
}

export class RootModel {
	#coated;
	#coat;
	#angle;
	#seed;
	#looks = new Looks();

	/** @param {{ name: string, degrees: number, seed: number, condition: RootCondition }} root @param {Motion} motion */
	constructor({ name, degrees, seed, condition }, motion) {
		this.#angle = (degrees * Math.PI) / 180;
		this.#seed = seed;
		this.#coated = condition !== 'whole';
		this.#coat = this.#coated ? 1 : 0;
		this.cut = new Cut(motion);
		this.tight = motion.spring(0, 90, 11);
		this.bark = new THREE.MeshStandardMaterial({
			color: BARK,
			roughness: 0.85,
			emissive: '#ff7a1c',
			emissiveIntensity: 0,
			side: THREE.DoubleSide,
			...relief(1, 5),
		});
		this.inside = cutMaterial(0.8);
		const half = () => {
			const o = mesh(new THREE.PlaneGeometry(1, 1, AROUND - 1, ALONG - 1), this.bark);
			o.name = `root ${name}`;
			o.frustumCulled = false;
			return o;
		};
		const end = () => mesh(new THREE.SphereGeometry(0.13, 16, 12), this.inside);
		const coat = new THREE.MeshStandardMaterial({ color: PASTE, roughness: 0.95, ...relief(2, 2) });
		this.wallSide = { half: half(), end: end() };
		this.doorSide = { half: half(), end: end() };
		this.paste = mesh(rough(new THREE.SphereGeometry(0.24, 24, 16), 0.3, 6, seed), coat);
		this.middle = this.along(1.9, 0.3);
	}

	get parts() {
		return [this.wallSide.half, this.wallSide.end, this.doorSide.half, this.doorSide.end, this.paste];
	}

	/** What goes with the door when it's torn out. */
	get tornParts() {
		return [this.doorSide.half, this.doorSide.end, ...(this.#coated ? [this.paste] : [])];
	}

	/** A point on the line this root follows, from the middle of the door outward. @param {number} r @param {number} z */
	along(r, z, aside = 0) {
		const [cos, sin] = [Math.cos(this.#angle), Math.sin(this.#angle)];
		return vec(cos * r - sin * aside, sin * r + cos * aside + MIDDLE, z);
	}

	/** @param {RootCondition} condition */
	show(condition) {
		this.#coated = condition !== 'whole';
		this.cut.open = condition === 'cut' ? 1 : 0;
	}

	/** Curved when slack, straight when it carries the load. @param {{ push: number, sag: number }} door */
	#path({ push, sag }, /** @type {number} */ tight) {
		const down = vec(0, sag, 0);
		const slack = [
			this.along(3.05, -0.5, 0.05),
			this.along(2.65, 0.12, 0.2),
			this.along(2.2, 0.3 + push * 0.4, -0.16),
			this.along(1.6, 0.26 + push * 0.9, 0.16).add(down),
			this.along(1.22, -0.15 + push).add(down),
		];
		const tense = [
			this.along(3.05, -0.5),
			this.along(2.6, 0.06),
			this.along(2.15, 0.2 + push * 0.3),
			this.along(1.6, 0.22 + push * 0.8),
			this.along(1.22, -0.15 + push),
		];
		return new THREE.CatmullRomCurve3(slack.map((point, i) => point.lerp(tense[i], tight)));
	}

	/**
	 * @param {number} seconds @param {{ push: number, sag: number, torn: number }} door
	 *   how far the door is pushed out, sagged and torn off
	 * @param {boolean} burning whether the torch is on
	 */
	frame(seconds, door, burning) {
		this.#coat = approach(this.#coat, this.#coated ? 1 : 0, seconds * 7);
		this.paste.visible = this.#coat > 0.02 && this.cut.open < 0.5;
		this.paste.scale.setScalar(this.#coat);
		const { cut } = this;
		if (cut.heat > 0 && cut.open === 1 && !burning) cut.heat = Math.max(0, cut.heat - seconds * 0.5);
		this.inside.emissiveIntensity = cut.heat * 3;
		const tight = clamp(this.tight.x, 0, 1.1);
		const heat = Math.min(1, tight);
		this.bark.emissiveIntensity = heat * 0.75;
		this.bark.color.set(BARK).lerp(HOT, heat * 0.7);
		this.#draw(door, tight);
	}

	/** Reshapes the root, but only when something about it changed. @param {{ push: number, sag: number, torn: number }} door @param {number} tight */
	#draw(door, tight) {
		const { torn } = door;
		const { open } = this.cut;
		if (!this.#looks.changed([door.push, door.sag, tight, open, torn, this.#coated])) return;
		const path = this.#path(door, tight);
		const gap = 0.08 * open + torn * 0.16;
		const thickness = 0.125 - 0.035 * tight;
		const size = (this.#coated ? 1.25 : 0.98) * Math.min(1, open * 3 + torn);
		this.middle.copy(path.getPoint(0.5));
		this.inside.color.set(this.#coated ? PASTE : INSIDE);

		/** @param {RootModel['wallSide']} side @param {[number, number]} stretch @param {number} endsAt */
		const drawSide = ({ half, end }, stretch, endsAt) => {
			bend(half.geometry, path, stretch, thickness, this.#seed);
			end.position.copy(path.getPoint(endsAt));
			end.quaternion.setFromUnitVectors(vec(0, 0, 1), path.getTangent(endsAt));
			end.scale.set(size, size, size * 0.35);
		};
		this.wallSide.end.visible = this.doorSide.end.visible = open > 0.02 || torn > 0;
		drawSide(this.wallSide, [0, 0.5 - gap], 0.5 - gap);
		if (torn) return;
		drawSide(this.doorSide, [0.5 + gap, 1], 0.5 + gap);
		this.paste.position.copy(this.middle);
	}
}
