// Everything loose in the air: sparks, dust, water, steam and wind.
import * as THREE from 'three';
import { FLOOR, MIDDLE } from './places.js';
/** @import { Triple } from './shape.js' */

/**
 * `size` goes from the first number to the second during its life.
 * @typedef {{ at: Triple, speed: Triple, color: Triple, life: number, gravity: number, drag: number, size: [number, number], alpha: number }} Particle
 */
/** @type {Omit<Particle, 'at'>} */
const PLAIN = { speed: [0, 0, 0], color: [1, 1, 1], life: 1, gravity: 0, drag: 0.5, size: [0.06, 0.02], alpha: 1 };

/** How deep a particle sinks into the uneven floor. */
const RESTING = FLOOR - 0.05;

const VERTEX = `attribute vec4 col;attribute float size;varying vec4 v;uniform float k;
void main(){v=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=size*k/-m.z;}`;
const FRAGMENT = `varying vec4 v;
void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(v.rgb,v.a*a*a);}`;

/** Between -1 and 1. */
const swing = () => Math.random() * 2 - 1;
/** Between -a half and a half of the width. @param {number} width */
export const around = (width) => (Math.random() - 0.5) * width;

/** A fixed number of particles, drawn in one go. The oldest makes room for the newest. */
class Pool {
	/** @param {number} count @param {THREE.Blending} blending */
	constructor(count, blending) {
		/** @type {(Particle & { age: number })[]} */
		this.particles = Array.from({ length: count }, () => ({ ...PLAIN, at: [0, 0, 0], life: 0, age: 1 }));
		this.next = 0;
		this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
		this.color = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
		this.size = new THREE.BufferAttribute(new Float32Array(count), 1);
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', this.position);
		geometry.setAttribute('col', this.color);
		geometry.setAttribute('size', this.size);
		this.scale = { value: 600 };
		const material = new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			blending,
			uniforms: { k: this.scale },
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
		});
		this.object = new THREE.Points(geometry, material);
		this.object.frustumCulled = false;
	}

	/** @param {Pick<Particle, 'at'> & Partial<Particle>} particle */
	emit(particle) {
		const { speed = PLAIN.speed, at } = particle;
		this.particles[this.next] = { ...PLAIN, ...particle, at: [...at], speed: [...speed], age: 0 };
		this.next = (this.next + 1) % this.particles.length;
	}

	/** @param {number} count @param {THREE.Vector3} p @param {(swing: () => number) => Omit<Partial<Particle>, 'at'>} make */
	burst(count, p, make) {
		for (let i = 0; i < count; i++) {
			this.emit({ at: [p.x + swing() * 0.08, p.y + swing() * 0.08, p.z + swing() * 0.08], ...make(swing) });
		}
	}

	/** @param {number} seconds */
	frame(seconds) {
		this.particles.forEach((q, i) => {
			if (q.age >= q.life) {
				this.size.setX(i, 0);
				return;
			}
			q.age += seconds;
			const t = Math.min(1, q.age / q.life);
			const slowed = Math.exp(-q.drag * seconds);
			for (const axis of [0, 1, 2]) {
				q.speed[axis] *= slowed;
				q.at[axis] += q.speed[axis] * seconds;
			}
			this.position.setXYZ(i, ...q.at);
			this.color.setXYZW(i, ...q.color, q.alpha * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.15)));
			this.size.setX(i, q.size[0] + (q.size[1] - q.size[0]) * t);
			q.speed[1] -= q.gravity * seconds;
			if (q.at[1] < RESTING && q.gravity > 0) {
				q.at[1] = RESTING;
				q.speed = [q.speed[0] * 0.5, q.speed[1] * -0.2, q.speed[2] * 0.5];
			}
		});
		for (const attribute of [this.position, this.color, this.size]) attribute.needsUpdate = true;
	}
}

export class Air {
	constructor() {
		this.sparks = new Pool(900, THREE.AdditiveBlending);
		this.dust = new Pool(700, THREE.NormalBlending);
		this.sparks.object.name = 'sparks';
		this.dust.object.name = 'dust';
		this.windy = false;
	}

	/** A new room, with the way out still shut. */
	enter() {
		this.windy = false;
	}

	/** How many pixels something one unit big and one unit away covers. @param {number} pixels */
	resize(pixels) {
		this.sparks.scale.value = this.dust.scale.value = pixels;
	}

	/** A soft cloud. @param {THREE.Vector3} p @param {number} count @param {Triple} [color] */
	puff(p, count, color = [0.75, 0.7, 0.8], push = 1) {
		this.dust.burst(count, p, (swing) => ({
			speed: [swing() * push, swing() * push * 0.6 + 0.3, swing() * push + 0.4],
			life: 0.9 + Math.random() * 0.6,
			size: [0.1, 0.5],
			alpha: 0.32,
			color,
			drag: 2,
		}));
	}

	/** A bit of stone that cracks off and drops: small, dark and quick, so it never reads as a bubble. @param {THREE.Vector3} p */
	grit(p, push = 0.2) {
		const shade = 0.5 + Math.random() * 0.4;
		this.dust.emit({
			at: [p.x, p.y, p.z],
			speed: [around(push), -0.2 - Math.random() * push, Math.random() * push],
			gravity: 6,
			drag: 0.1,
			life: 0.7 + Math.random() * 0.5,
			size: [0.03 + Math.random() * 0.025, 0.025],
			alpha: 0.9,
			color: [0.62 * shade, 0.56 * shade, 0.46 * shade],
		});
	}

	/** @param {number} seconds */
	frame(seconds) {
		if (Math.random() < seconds * 14) this.#mote();
		if (this.windy) for (let i = 0; i < 3; i++) this.#gust();
		this.sparks.frame(seconds);
		this.dust.frame(seconds);
	}

	#mote() {
		this.dust.emit({
			at: [around(9), around(5), Math.random() * 6],
			speed: [around(0.15), 0.04, 0.08],
			life: 6,
			size: [0.022, 0.022],
			alpha: 0.55,
			color: [1, 0.9, 0.75],
			drag: 0,
		});
	}

	#gust() {
		const angle = Math.random() * 6.283;
		const r = Math.random() * 1.9;
		this.dust.emit({
			at: [Math.cos(angle) * r, Math.sin(angle) * r + MIDDLE, -0.5],
			speed: [Math.cos(angle) * 0.5, Math.sin(angle) * 0.5, 3 + Math.random() * 2],
			life: 1.1,
			size: [0.02, 0.03],
			alpha: 0.4,
			color: [0.6, 0.7, 0.66],
			drag: 0.6,
		});
	}
}
