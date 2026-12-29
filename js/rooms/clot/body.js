// The clot itself, the three veins that run into it, and the scrap on the bench. All of it can freeze.
import * as THREE from 'three';
import { glow } from '../../light.js';
import { recordOf } from '../../lists.js';
import { BENCH, MIDDLE } from '../../places.js';
import { Tissue, plinth, relief } from '../../rock.js';
import { clamp, curve, fbm, mesh, noise, reshape, rough, vec } from '../../shape.js';
import { VEINS, fed, frozen, job, on } from './rules.js';
/** @import { How } from '../../room.ts' */
/** @import { Triple } from '../../shape.js' */
/** @import { Set } from '../../stage.js' */
/** @import { Clot, ClotKind, Vein } from './clot.ts' */

const FULL = new THREE.Color('#c8487f');
const EMPTY = new THREE.Color('#3a2a3a');
const FLESH = {
	color: '#e0567f',
	rim: '#ff4fd8',
	core: '#7a2408',
	rimAmount: 0.55,
	roughness: 0.28,
	clearcoat: 1,
};

/** One crack over the front of the clot. @param {number} i */
function crackPath(i) {
	/** @type {Triple[]} */
	const path = [];
	let angle = i * 1.05 + 0.3;
	let [x, y] = [-0.15, 0.2];
	for (let k = 0; k < 6; k++) {
		const out = (x / 2.05) ** 2 + (y / 1.92) ** 2;
		path.push([x, y, Math.sqrt(Math.max(0.02, 1 - out)) * 1.62]);
		angle += noise(i * 2, k, 7) * 1.4;
		x += Math.cos(angle) * 0.24;
		y += Math.sin(angle) * 0.24;
	}
	return curve(path);
}
function cracks() {
	const white = new THREE.MeshBasicMaterial({ color: '#eafaff' });
	const all = new THREE.Group();
	for (let i = 0; i < 6; i++) all.add(new THREE.Mesh(new THREE.TubeGeometry(crackPath(i), 24, 0.014, 5), white));
	return all;
}

class ClotBody {
	object = new THREE.Group();
	#flesh = new Tissue({
		...FLESH,
		rimPower: 2,
		clearcoatRoughness: 0.15,
		...relief(4, 3),
		normalScale: new THREE.Vector2(0.45, 0.45),
	});
	#cracks;
	#inner = glow('#ff7a3a', 9, vec(0, 0, 1.9), 5);
	#broken = false;

	/** @param {Set} set @param {THREE.Group} cracks */
	constructor({ world, motion }, cracks) {
		this.#cracks = cracks;
		const shape = reshape(new THREE.SphereGeometry(1.92, 110, 80), (x, y, z) => {
			const k = 1 + fbm(x * 0.8 + 4, y * 0.8, z * 0.8, 4) * 0.16;
			return [x * k * 1.06, y * k, z * k * 0.82];
		});
		this.object.name = 'clot';
		this.object.position.set(0, MIDDLE, -0.35);
		this.object.add(mesh(shape, this.#flesh), this.#cracks);
		this.frost = motion.spring(0, 10, 6);
		this.size = motion.spring(1, 26, 8);
		this.beat = motion.spring(1, 10, 6);
		this.ripple = motion.spring(0, 40, 5);
		world.add(this.object, this.#inner);
	}

	/** @param {Clot} now @param {How} how */
	show(now, how) {
		this.frost.go(frozen(now, 'clot') ? 1 : 0, how);
		this.beat.go(fed(now) ? 1 : 0, how);
		this.size.go(1, how);
		this.ripple.go(0, how);
		this.#cracks.visible = now.clot.is === 'frozen' && now.clot.cracked;
	}

	vanish() {
		this.#broken = true;
		this.object.visible = false;
		this.#inner.intensity = 0;
	}

	/** @param {number} time @param {boolean} isFed @returns {number} how far it is swollen by its beat */
	frame(time, isFed) {
		const swell = Math.sin((time * Math.PI) / 2) * this.beat.x;
		const size = this.size.x;
		const frost = clamp(this.frost.x, 0, 1);
		const flat = size < 0.8 ? 1 + (1 - size) * 0.4 : 1;
		this.object.scale.set(size * (1 + swell * 0.05) * flat, size * (1 + swell * 0.06), size * (1 + swell * 0.05));
		this.object.position.y = MIDDLE - (1 - size) * 1.9;
		this.#flesh.live({ time, frost, wave: this.ripple.x });
		if (!this.#broken) this.#inner.intensity = (3.6 + swell * 2.2) * (1 - frost) * (isFed ? 1 : 0.5);
		return swell;
	}
}

/** @type {{ readonly [V in Vein]: { path: Triple[], spot: number } }} */
const COURSE = {
	vc: {
		path: [
			[0.5, 4.6, -0.1],
			[0.2, 3.0, 0.1],
			[0.5, 2.2, 0.1],
			[0.15, 1.1, 0.1],
		],
		spot: 0.66,
	},
	vl: {
		path: [
			[-9, -1.0, 0.6],
			[-5, -1.75, 0.9],
			[-3, -1.7, 0.7],
			[-1.1, -0.8, 0.3],
		],
		spot: 0.77,
	},
	vr: {
		path: [
			[9, 1.6, 0.3],
			[4.9, 0.7, 0.5],
			[3.1, 1.05, 0.4],
			[1.1, 0.4, 0.3],
		],
		spot: 0.77,
	},
};

class VeinBody {
	#skin = new Tissue({
		color: FULL,
		rim: '#ff6fe0',
		core: '#4a0d1a',
		rimAmount: 0.5,
		roughness: 0.35,
		...relief(6, 1),
	});
	#name;

	/** @param {Set} set @param {Vein} name */
	constructor({ world, motion }, name) {
		const { path, spot } = COURSE[name];
		this.#name = name;
		this.course = curve(path);
		/** How far along its course the player's spot is. */
		this.spot = spot;
		this.at = this.course.getPointAt(spot).add(vec(0, 0, 0.2));
		this.flat = motion.spring(0, 20, 8);
		this.frost = motion.spring(0, 14, 7);
		const o = mesh(new THREE.TubeGeometry(this.course, 90, 0.2, 20), this.#skin);
		o.name = `vein ${name}`;
		world.add(o);
	}

	/** @param {Clot} now @param {How} how */
	show(now, how) {
		this.flat.go(on(now, this.#name) === 'moss' && !fed(now) ? 1 : 0, how);
		this.frost.go(frozen(now, this.#name) ? 1 : 0, how);
	}

	/** @param {number} time @param {Clot} now @param {number} beat how strongly the clot beats @param {number} swell how far it is swollen */
	frame(time, now, beat, swell) {
		const frost = clamp(this.frost.x, 0, 1);
		const filled = 1 - this.flat.x;
		const pulse = {
			drain: swell * 0.075 * filled,
			supply: swell * -0.085 * filled,
			flutter: Math.sin(time * 11) * 0.028 * (0.4 + 0.6 * beat * (1 - frost)),
		};
		this.#skin.color.copy(FULL).lerp(EMPTY, clamp(this.flat.x, 0, 1) * 0.75);
		this.#skin.live({ time, frost, swell: this.flat.x * -0.13 + pulse[job(now, this.#name)] });
	}
}

class ScrapBody {
	#flesh = new Tissue(FLESH);
	#body = mesh(rough(new THREE.SphereGeometry(0.36, 40, 28), 0.35, 2.4, 5), this.#flesh);
	#cracks;

	/** @param {Set} set @param {THREE.Group} cracks @param {string} stone */
	constructor({ world, motion }, cracks, stone) {
		this.#cracks = cracks;
		this.#cracks.scale.set(0.17, 0.14, 0.22);
		const all = new THREE.Group().add(this.#body, this.#cracks);
		all.position.copy(BENCH);
		this.frost = motion.spring(0, 12, 6);
		this.size = motion.spring(1, 40, 6);
		world.add(plinth(stone), all);
	}

	/** @param {Clot} now @param {How} how */
	show({ scrap }, how) {
		this.frost.go(scrap === 'frozen' || scrap === 'cracked' ? 1 : 0, how);
		this.size.go(scrap === 'drunk' ? 0.45 : 1, how);
		this.#cracks.visible = scrap === 'cracked';
	}

	frame() {
		const size = this.size.x;
		this.#flesh.live({ time: 0, frost: clamp(this.frost.x, 0, 1) });
		this.#body.scale.set(size, 0.75 * size, size);
	}
}

export class Body {
	/** @param {Set} set @param {string} stone */
	constructor(set, stone) {
		const lines = cracks();
		this.clot = new ClotBody(set, lines);
		this.veins = recordOf(VEINS, (name) => new VeinBody(set, name));
		this.scrap = new ScrapBody(set, lines.clone(), stone);
	}

	/** @param {ClotKind['spot']} spot */
	part(spot) {
		if (VEINS.includes(spot)) return this.veins[spot];
		return spot === 'clot' ? this.clot : this.scrap;
	}

	/** @param {Clot} now @param {How} how */
	show(now, how) {
		for (const part of [this.clot, this.scrap, ...Object.values(this.veins)]) part.show(now, how);
	}

	/** @param {number} time @param {Clot} now */
	frame(time, now) {
		const swell = this.clot.frame(time, fed(now));
		for (const vein of Object.values(this.veins)) vein.frame(time, now, this.clot.beat.x, swell);
		this.scrap.frame();
	}
}
