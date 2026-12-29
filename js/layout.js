// The camera that fits the room into it and follows what happens.
import * as THREE from 'three';
import { around } from './air.js';
import { approach, liveliness } from './motion.js';
import { clamp, ease, vec } from './shape.js';
/** @import { Bars } from './stage.js' */

/** What the room needs to show around the middle, in the units of the scene. */
const ROOM = { height: 3.1, width: { wide: 5.4, tall: 4.3 } };

export class View {
	camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
	#width = 1;
	#height = 1;
	#distance = 8.6;
	#focus = vec(0, 0, 0);
	#watching = false;
	#closeness = 0;
	#shaking = 0;
	#walked = 0;

	/** Fits the room between the bars, and says how big the picture is. @param {Bars} bars */
	fit({ top, bottom }) {
		const { camera } = this;
		this.#width = innerWidth;
		this.#height = innerHeight;
		camera.aspect = this.#width / this.#height;
		const slope = Math.tan((camera.fov * Math.PI) / 360);
		const forHeight = ((ROOM.height / slope) * this.#height) / (this.#height - bottom - top);
		const forWidth = (camera.aspect > 1 ? ROOM.width.wide : ROOM.width.tall) / (slope * camera.aspect);
		this.#distance = clamp(Math.max(forHeight, forWidth), 8.6, 21);
		camera.setViewOffset(this.#width, this.#height, 0, (bottom - top) * 0.5, this.#width, this.#height);
		camera.updateProjectionMatrix();
		return { width: this.#width, height: this.#height, unit: this.#height / (2 * slope) };
	}

	/** Where a point in the room is on the page. @param {THREE.Vector3} point @returns {[number, number]} */
	onPage(point) {
		const p = point.clone().project(this.camera);
		return [((p.x + 1) / 2) * this.#width, ((1 - p.y) / 2) * this.#height];
	}

	enter() {
		this.#watching = false;
		this.#walked = 0;
	}

	/** @param {THREE.Vector3} point */
	watch(point) {
		this.#focus.copy(point);
		this.#watching = true;
	}

	unwatch() {
		this.#watching = false;
	}

	/** @param {number} strength */
	shake(strength) {
		this.#shaking = Math.max(this.#shaking, strength);
	}

	/** Walks into the tunnel. @param {number} t from 0 to 1 */
	walk(t) {
		this.#walked = liveliness * ease(t);
	}

	/** @param {number} seconds @param {number} time */
	frame(seconds, time) {
		this.#closeness = approach(this.#closeness, this.#watching ? 1 : 0, seconds * 2.6);
		this.#shaking *= Math.exp(-seconds * 5);
		const close = this.#closeness * liveliness;
		const jolt = this.#shaking * liveliness * 0.12;
		const look = this.#focus.clone().multiplyScalar(close * 0.3);
		this.camera.position.set(
			Math.sin(time * 0.21) * 0.12 * liveliness + look.x * 0.55 + around(jolt),
			0.35 + Math.sin(time * 0.17) * 0.07 * liveliness + look.y * 0.4 + around(jolt) - this.#walked * 0.3,
			this.#distance - close * 1.5 - this.#walked * (this.#distance - 1),
		);
		this.camera.lookAt(look.x, look.y, -this.#walked * 6);
	}
}
