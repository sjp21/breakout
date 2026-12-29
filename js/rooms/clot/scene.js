// How the clot looks and moves.
import * as THREE from 'three';
import { around } from '../../air.js';
import { glow } from '../../light.js';
import { recordOf } from '../../lists.js';
import { ABOVE_BENCH, FLOOR, MIDDLE } from '../../places.js';
import { clamp, copies, ease, onBall, rough, vec } from '../../shape.js';
import { sound } from '../../sound.js';
import { Body } from './body.js';
import { PlacedThings } from './placed.js';
import { VEINS, frozen } from './rules.js';
/** @import { Setting } from '../../cave.js' */
/** @import { Hands } from '../../hands.js' */
/** @import { Spring } from '../../motion.js' */
/** @import { Scene } from '../../room.ts' */
/** @import { Set } from '../../stage.js' */
/** @import { Clot, ClotKind, Vein } from './clot.ts' */

/** @typedef {Hands<ClotKind>} ClotHands */
/** @typedef {(hands: ClotHands, now: Clot) => Promise<void>} Play */

/** @type {Setting} */
export const setting = {
	fog: '#1a1230',
	wall: '#4b3f78',
	glow: '#b06bff',
	lamp: '#ffc890',
	rim: { color: '#6d4a86', glow: 0.35 },
	seed: 40,
	traveler: 'right',
	keepClear: [2.95],
	fill: { traveler: 2.4, wall: 5 },
};

const THAWING_STIFFNESS = 5;
const SHARD_LIES = FLOOR + 0.05;

/** The clot breaks into pieces that fly out and land on the floor. */
class Shards {
	#flying;
	object;

	constructor() {
		const count = 300;
		const ice = new THREE.MeshPhysicalMaterial({
			color: '#8fd4ff',
			roughness: 0.06,
			clearcoat: 1,
			emissive: '#1b5f92',
			emissiveIntensity: 0.55,
			flatShading: true,
			transparent: true,
			opacity: 0.82,
		});
		this.#flying = Array.from({ length: count }, (_, i) => {
			const deep = 0.5 + Math.random() * 0.5;
			const at = onBall(i, count)
				.multiply(vec(1.9 * deep, 1.8 * deep, 1.4 * deep))
				.add(vec(0, MIDDLE, -0.3));
			return {
				at,
				speed: at
					.clone()
					.multiplyScalar(1.5 + Math.random() * 1.6)
					.add(vec(0, 1.2, 2 + Math.random() * 2)),
				turn: vec(Math.random() * 6, Math.random() * 6, 0),
				spin: around(14),
				size: vec(0.35 + Math.random() * 1.5, 0.3 + Math.random() * 1.1, 0.15 + Math.random() * 0.5),
			};
		});
		const shape = rough(new THREE.IcosahedronGeometry(0.17, 0), 1.1, 5, 2);
		this.object = copies(shape, ice, count, (o, i) => this.#place(o, i));
		this.object.castShadow = true;
		this.object.frustumCulled = false;
	}

	/** @param {THREE.Object3D} o @param {number} i */
	#place(o, i) {
		const { at, turn, size } = this.#flying[i];
		o.position.copy(at);
		o.rotation.set(turn.x, turn.y, 0);
		o.scale.copy(size);
	}

	/** @param {number} seconds */
	fly(seconds) {
		const one = new THREE.Object3D();
		this.#flying.forEach((shard, i) => {
			shard.speed.y -= 9 * seconds;
			shard.at.addScaledVector(shard.speed, seconds);
			if (shard.at.y < SHARD_LIES) {
				shard.at.y = SHARD_LIES;
				shard.speed.multiplyScalar(0.4);
				shard.speed.y *= -0.5;
				shard.spin *= 0.5;
			}
			shard.turn.x += shard.spin * seconds;
			this.#place(one, i);
			one.updateMatrix();
			this.object.setMatrixAt(i, one.matrix);
		});
		this.object.instanceMatrix.needsUpdate = true;
	}
}

/** @param {Set} set @param {Clot} start @returns {Scene<ClotKind>} */
export function build(set, start) {
	const { motion, air, world } = set;
	const body = new Body(set, setting.wall);
	const { clot, scrap, veins } = body;
	const coldLight = glow('#5cc4ff', 0, vec(0, 0, 0), 8);
	world.add(coldLight);
	let shown = start;

	/** @type {Scene<ClotKind>['at']} */
	const at = {
		clot: () => vec(-0.15, 0.15, 1.3),
		...recordOf(VEINS, (name) => () => veins[name].at.clone()),
		scrap: () => ABOVE_BENCH.clone(),
	};
	const placed = new PlacedThings(world, (spot) => at[spot]());

	/** @type {Scene<ClotKind>['show']} */
	const show = (now, how) => {
		shown = now;
		body.show(now, how);
		placed.show(now, how);
	};
	/** @param {Clot} now */
	const next = (now) => show(now, 'moving');

	/** @param {ClotHands} hands @returns {Vein} */
	const veinOf = ({ spot }) => {
		if (!VEINS.includes(spot)) throw Error('only a vein can do this');
		return spot;
	};

	/** Warm fluid runs through a vein, from the rock to the player's spot or from there back out of the clot. @param {Vein} name @param {'in' | 'back'} way @param {number} seconds */
	const flow = (name, way, seconds) => {
		const { course, spot } = veins[name];
		const speed = way === 'back' ? -1.1 : 1.1;
		return motion.tween(seconds, (t) => {
			for (let i = 0; i < 4; i++) {
				const fromClot = 1 - (1.12 - spot) * Math.min(1, t * 1.3) * Math.random();
				const fromRock = spot * (0.35 + 0.65 * Math.random());
				const u = clamp(way === 'back' ? fromClot : fromRock, 0, 1);
				const p = course.getPointAt(u);
				const ahead = course.getTangentAt(u).multiplyScalar(speed);
				air.sparks.emit({
					at: [p.x + around(0.2), p.y + around(0.2), p.z + 0.24],
					speed: [ahead.x, ahead.y, ahead.z],
					life: 0.45,
					drag: 0,
					size: [0.2, 0.1],
					color: [1, 0.5, 0.16],
					alpha: 0.6,
				});
			}
		});
	};

	/** Cold blue flames around a point. @param {THREE.Vector3} p */
	const coldFlames = (p) => {
		for (let i = 0; i < 3; i++) {
			air.sparks.emit({
				at: [p.x + around(0.3), p.y + (Math.random() - 0.3) * 0.25, p.z + 0.1],
				speed: [around(0.3), 0.9 + Math.random() * 0.7, 0.1],
				life: 0.6,
				size: [0.3, 0.03],
				color: [0.2, 0.6, 1],
				alpha: 0.55,
			});
		}
		if (Math.random() >= 0.6) return;
		air.dust.emit({
			at: [p.x, p.y, p.z + 0.2],
			speed: [around(1.6), around(1.6), 0.5],
			life: 1.2,
			size: [0.15, 0.6],
			alpha: 0.14,
			color: [0.8, 0.95, 1],
			drag: 1.5,
		});
	};

	/** The lump burns cold, and frost spreads over what it sits on. @param {ClotHands} hands */
	const freeze = async (hands) => {
		const { frost } = body.part(hands.spot);
		await hands.torch(0.5);
		const back = hands.leave();
		sound('cold');
		coldLight.position.copy(hands.at).add(vec(0, 0.1, 0.5));
		await motion.tween(1.7, (t) => {
			coldLight.intensity = 12 * Math.sin(Math.PI * Math.min(1, t * 1.1));
			frost.target = 1;
			if (t > 0.3) frost.x = Math.max(frost.x, (t - 0.3) / 0.7);
			coldFlames(hands.at);
		});
		coldLight.intensity = 0;
		await back;
		return frost;
	};
	/** The frost goes slowly while `melt` runs. @param {Spring} frost @param {Clot} now @param {Promise<void>} melt */
	const thaw = async (frost, now, melt) => {
		next(now);
		await frost.slowly(THAWING_STIFFNESS, melt);
	};
	/** @type {Play} */
	const freezeForGood = async (hands, now) => {
		await freeze(hands);
		next(now);
		sound('ice');
		await motion.wait(0.6);
	};

	/** The moss swells and the vein goes flat. @param {ClotHands} hands @param {Clot} now */
	const drinkFrom = async (hands, now) => {
		const name = veinOf(hands);
		sound('drink');
		hands.give(() => next(now));
		veins[name].flat.target = 1;
		await motion.wait(1.3);
		return name;
	};

	/** The clay takes a knock, trembles, and gives it back much harder. @param {ClotHands} hands @param {number} strength @param {number} sparks */
	const hitBack = async (hands, strength, sparks) => {
		await hands.swing();
		const back = hands.leave();
		await motion.tween(1.5, (t) => placed.tremble(hands.spot, t));
		await back;
		placed.remove(hands.spot);
		hands.bang(strength);
		air.sparks.burst(sparks, hands.at, (swing) => ({
			speed: [swing() * 4, swing() * 4, 2 + swing() * 2],
			life: 0.5,
			size: [0.16, 0.02],
			color: [1, 0.55, 0.25],
		}));
		air.puff(hands.at, 20, [0.8, 0.45, 0.35], 2.4);
	};

	/** @param {(hands: ClotHands) => void} react @returns {Play} */
	const knock = (react) => (hands, now) =>
		hands.knock(() => {
			react(hands);
			next(now);
		});
	const chip = knock((hands) => {
		sound('ice');
		air.dust.burst(24, hands.at, (swing) => ({
			speed: [swing() * 2, swing() * 2, 1.5],
			gravity: 6,
			life: 0.8,
			size: [0.07, 0.04],
			color: [0.85, 0.97, 1],
			alpha: 0.9,
		}));
	});
	/** @type {Play} */
	const put = async (hands, now) => {
		sound('squish');
		hands.give(() => next(now));
		if (hands.item === 'lump') air.puff(hands.at, 8, [0.8, 0.95, 1], 0.6);
		await motion.wait(0.45);
	};
	/** @type {Play} */
	const scorch = async (hands, now) => {
		await hands.torch(0.8);
		sound('steam');
		air.puff(hands.at, 8, [0.9, 0.7, 0.75], 0.8);
		clot.ripple.x = 0.03;
		next(now);
		await hands.leave();
	};
	/** The flame melts ice while `melt` says what softens. @param {ClotHands} hands @param {Clot} now @param {() => void} melt */
	const meltIce = async (hands, now, melt) => {
		await hands.steam(1.3, { often: 0.6, color: [0.85, 0.95, 1] }, melt);
		next(now);
		await hands.leave();
	};

	return {
		show,
		at,
		aim: (move) => at['use' in move ? move.on : move.from](),

		play: {
			put,
			scrapPut: put,
			touch: (hands) => hands.tryOut(),
			take: (hands, now) => hands.takeAway(() => next(now)),

			freeze: freezeForGood,
			scrapFreeze: freezeForGood,
			freezeSupply: async (hands, now) => {
				await freeze(hands);
				await flow(veinOf(hands), 'in', 1);
				next(now);
				sound('ice');
				await motion.wait(0.6);
			},
			freezeThaw: async (hands, now) => {
				const frost = await freeze(hands);
				await motion.wait(0.5);
				sound('heal');
				await thaw(frost, now, motion.wait(1.3));
			},
			freezeVein: async (hands, now) => {
				const frost = await freeze(hands);
				const vein = veinOf(hands);
				await motion.wait(0.5);
				sound('heal');
				await flow(vein, 'back', 0.7);
				await thaw(frost, now, flow(vein, 'back', 1.2));
			},
			freezeDry: async (hands, now) => {
				const frost = await freeze(hands);
				await motion.wait(0.5);
				await thaw(frost, now, motion.wait(1.3));
			},
			thaw: (hands, now) =>
				meltIce(hands, now, () => {
					clot.frost.target = 0;
				}),
			thawVein: (hands, now) => {
				const vein = veins[veinOf(hands)];
				return meltIce(hands, now, () => {
					if (!frozen(now, 'clot')) clot.frost.target = 0;
					vein.frost.target = 0;
				});
			},

			drinkClot: async (hands, now) => {
				sound('drink');
				hands.give(() => placed.put('clot', 'moss', 'moving'));
				clot.size.target = 0.84;
				await motion.wait(1.4);
				clot.size.target = 1;
				sound('heal');
				await motion.wait(1);
				next(now);
			},
			scrapDrink: async (hands, now) => {
				sound('drink');
				hands.give(() => next(now));
				await motion.wait(1.6);
			},
			drinkVein: async (hands, now) => {
				const name = await drinkFrom(hands, now);
				sound('heal');
				await flow(name, 'back', 0.7);
				veins[name].flat.target = 0;
				await flow(name, 'back', 1);
			},
			drinkSupply: async (hands, now) => {
				await flow(await drinkFrom(hands, now), 'in', 1.2);
			},
			drinkDry: async (hands, now) => {
				await drinkFrom(hands, now);
				await motion.wait(0.4);
			},

			boom: async (hands, now) => {
				await hitBack(hands, 0.45, 50);
				if (hands.spot === 'clot') {
					clot.ripple.x = 0.16;
					clot.size.speed += 2;
				}
				next(now);
				await motion.wait(1);
			},
			scrapPop: async (hands, now) => {
				await hitBack(hands, 0.15, 14);
				scrap.size.speed -= 9;
				next(now);
				await motion.wait(1);
			},
			crack: chip,
			scrapCrack: chip,
			hit: knock(() => {}),
			thud: knock(() => {
				clot.ripple.x = 0.05;
			}),
			scrapHit: knock(() => {
				scrap.size.speed -= 4;
			}),
			scorchClot: scorch,
			scrapScorch: scorch,
		},

		escape: {
			shrivel: async (hands) => {
				sound('drink');
				hands.give(() => placed.put('clot', 'moss', 'moving', 1.4));
				await motion.tween(2.2, (t) => {
					clot.size.target = 1 - ease(t) * 0.72;
				});
				sound('wind');
				air.windy = true;
				await motion.wait(0.5);
			},
			shatter: async (hands) => {
				await hitBack(hands, 0.45, 50);
				clot.vanish();
				sound('ice');
				hands.bang(0.9);
				air.windy = true;
				set.cave.beyond.intensity = 50;
				const shards = new Shards();
				world.add(shards.object);
				air.dust.burst(90, vec(0, 0, 1), (swing) => ({
					speed: [swing() * 4, swing() * 4, 2 + swing() * 2],
					life: 1.8,
					size: [0.5, 1.8],
					alpha: 0.09,
					color: [0.7, 0.9, 1],
					drag: 1.6,
				}));
				await motion.tween(2, (_, seconds) => shards.fly(seconds));
			},
		},

		frame(seconds, time) {
			body.frame(time, shown);
			placed.frame(seconds, time);
		},
	};
}
