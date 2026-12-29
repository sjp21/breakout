/** @typedef {'at once' | 'moving'} How */

export const liveliness = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;

/** @param {number} x @param {number} target @param {number} step */
export const approach = (x, target, step) => x + (target - x) * Math.min(1, step);

export class Looks {
	#last = '';

	/** @param {readonly (string | boolean | number)[]} facts */
	changeTo(facts) {
		const looks = facts.map((fact) => (typeof fact === 'number' ? fact.toFixed(3) : fact)).join();
		if (looks === this.#last) return false;
		this.#last = looks;
		return true;
	}
}

export class Spring {
	#stiffness;
	#damping;

	/** @param {number} x @param {number} stiffness @param {number} damping */
	constructor(x, stiffness, damping) {
		this.x = x;
		this.target = x;
		this.speed = 0;
		this.#stiffness = stiffness;
		this.#damping = damping;
	}

	/** @param {number} target @param {How} how */
	go(target, how) {
		this.target = target;
		if (how === 'at once') this.settle();
	}

	hold() {
		this.target = this.x;
		this.speed = 0;
	}

	settle() {
		this.x = this.target;
		this.speed = 0;
	}

	/** @param {number} stiffness @param {Promise<void>} work */
	async slowly(stiffness, work) {
		const usual = this.#stiffness;
		this.#stiffness = stiffness;
		await work;
		this.#stiffness = usual;
	}

	/** @param {number} seconds */
	step(seconds) {
		this.speed += (this.#stiffness * (this.target - this.x) - this.#damping * this.speed) * seconds;
		this.x += this.speed * seconds;
	}
}

/** @typedef {{ passed: number, seconds: number, draw: (t: number, step: number) => void, done: () => void }} Tween */

export class Motion {
	/** @type {Spring[]} */
	springs = [];
	/** @type {Tween[]} */
	tweens = [];

	/** @param {number} x @param {number} stiffness @param {number} damping */
	spring(x, stiffness, damping) {
		const spring = new Spring(x, stiffness, damping);
		this.springs.push(spring);
		return spring;
	}

	/** @param {number} seconds @param {(t: number, step: number) => void} draw @returns {Promise<void>} */
	tween(seconds, draw) {
		return new Promise((done) => this.tweens.push({ passed: 0, seconds, draw, done }));
	}

	/** @param {number} seconds */
	wait(seconds) {
		return this.tween(seconds, () => {});
	}

	/** @param {number} seconds */
	frame(seconds) {
		for (const spring of this.springs) {
			spring.step(seconds / 2);
			spring.step(seconds / 2);
		}
		for (const tween of [...this.tweens]) {
			tween.passed += seconds;
			const t = Math.min(1, tween.passed / tween.seconds);
			tween.draw(t, seconds);
			if (t < 1) continue;
			this.tweens.splice(this.tweens.indexOf(tween), 1);
			tween.done();
		}
	}
}
