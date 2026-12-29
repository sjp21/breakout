// How the cell looks and moves.
import { sound } from '../../sound.js';
import { vec } from '../../shape.js';
import { recordOf } from '../../lists.js';
import { ABOVE_BENCH, FLOOR } from '../../places.js';
import { Door } from './door.js';
import { FLASK_MOUTH } from './props.js';
import { LoosePiece, PIECE_TOP } from './piece.js';
import { CLEAT, HOOK, Rig } from './rig.js';
import { ROOTS, taut } from './rules.js';
/** @import { Setting } from '../../cave.js' */
/** @import { Hands } from '../../hands.js' */
/** @import { Scene } from '../../room.ts' */
/** @import { Set } from '../../stage.js' */
/** @import { Cell, CellKind } from './cell.ts' */
/** @import { Cut } from './roots.js' */

/** @typedef {Hands<CellKind>} CellHands */

/** @type {Setting} */
export const setting = {
	fog: '#0a262b',
	wall: '#2b5f63',
	glow: '#38f0d0',
	lamp: '#ffd2a0',
	rim: { color: '#4a5a55', glow: 0.12 },
	seed: 0,
	traveler: 'left',
	keepClear: [HOOK.x],
	fill: { traveler: -2.2, wall: -4.8 },
};

/** @param {Set} set @param {Cell} start @returns {Scene<CellKind>} */
export function build(set, start) {
	const { motion, air, view } = set;
	const door = new Door(set, start);
	const rig = new Rig(set, start);
	const piece = new LoosePiece(set, setting.wall);
	let shown = start;

	/** @type {Scene<CellKind>['show']} */
	const show = (now, how) => {
		shown = now;
		door.show(now, how);
		rig.show(now, how);
		piece.show(now, how);
	};
	/** @param {Cell} now */
	const next = (now) => show(now, 'moving');

	/** The torch goes through a root. @param {CellHands} hands */
	const cut = async (hands) => {
		if (!ROOTS.includes(hands.spot)) throw Error('only a root can be cut');
		const root = door.roots[hands.spot];
		await hands.torch(1.1, (t) => {
			root.cut.burn(Math.max(root.cut.open, t));
			hands.shift((t - 0.5) * 0.5, (t - 0.5) * 0.28, 0);
		});
		return root;
	};
	/** @param {CellHands} hands @param {{ cut: Cut }} part */
	const growBack = async (hands, { cut }) => {
		await Promise.all([hands.leave(), cut.heal(1.5)]);
	};
	/** @param {CellHands} hands */
	const pour = (hands) => hands.pour(FLASK_MOUTH);

	/** @param {CellHands} hands @param {Cell} now */
	const tie = async (hands, now) => {
		sound('tie');
		await motion.wait(0.15);
		hands.give(() => next(now));
		rig.sway(1.6);
		await motion.wait(0.5);
	};
	/** @param {CellHands} hands @param {Cell} now */
	const knock = (hands, now) => hands.knock(() => next(now));
	/** @param {CellHands} hands */
	const heatThread = (hands) =>
		hands.torch(0.9, (t) => {
			hands.object.position.copy(rig.alongThread(door.knotAt, 0.2 + t * 0.6));
		});

	/** @type {Scene<CellKind>['at']} */
	const at = {
		...recordOf(ROOTS, (name) => () => door.roots[name].middle.clone().add(vec(0, 0, 0.12))),
		ring: () => door.gripAt,
		hook: () => HOOK.clone().add(vec(0, 0, 0.08)),
		cleat: () => CLEAT.clone().add(vec(0, 0.2, 0.1)),
		chip: () => ABOVE_BENCH.clone(),
		end: () => vec(HOOK.x, 0.2, HOOK.z),
		thread: () => rig.threadAt(door.knotAt),
		sack: () => rig.sackAt.add(vec(0, -0.5, 0.4)),
	};

	return {
		show,
		at,
		aim(move) {
			if ('use' in move && move.use === 'water') {
				if (move.on === 'sack') return rig.sackAt.add(vec(0, -0.05, 0.14));
				if (move.on === 'chip') return PIECE_TOP.clone();
			}
			return at['use' in move ? move.on : move.from]();
		},

		play: {
			tie,
			hang: tie,
			touch: (hands) => hands.tryOut(),
			take: (hands, now) => hands.takeAway(() => next(now)),
			hit: knock,
			chipHit: knock,
			scrape: (hands, now) =>
				hands.knock(() => {
					air.sparks.burst(16, hands.at, (swing) => ({
						speed: [swing() * 2, swing() * 2, 1.4],
						life: 0.3,
						size: [0.05, 0.01],
						color: [1, 0.8, 0.5],
					}));
					next(now);
				}),
			scorch: async (hands, now) => {
				await hands.torch(0.8);
				next(now);
				await hands.leave();
			},
			strain: async (hands) => {
				sound('strain');
				await motion.tween(0.7, (t) => {
					hands.twist(Math.sin(t * Math.PI) * 0.7);
					door.nudge(Math.sin(t * Math.PI) * 0.004);
				});
				door.crumble(8);
				await hands.leave();
			},
			tug: async (hands) => {
				const { holding } = shown;
				sound('strain');
				const pull = motion.tween(1.7, (t) => {
					hands.twist(Math.min(1, t * 4) * 0.5 + Math.sin(t * 40) * 0.02);
					door.shed(holding, 2);
				});
				await door.test(holding, pull);
				await hands.leave();
			},
			drop: async (hands, now) => {
				if (hands.item === 'water') await pour(hands);
				hands.give(() => next(now));
				await motion.wait(0.35);
				hands.bang(0.3);
				air.puff(vec(HOOK.x, FLOOR + 0.1, 1.6), 26);
				await motion.wait(0.6);
			},
			paste: async (hands, now) => {
				sound('squish');
				await motion.tween(0.5, (t) => hands.shift(Math.sin(t * 14) * 0.14, Math.cos(t * 11) * 0.1, 0));
				next(now);
				await hands.leave();
			},
			pour: async (hands) => {
				await pour(hands);
				await hands.leave();
			},
			soak: async (hands, now) => {
				await pour(hands);
				next(now);
				await motion.wait(0.3);
				hands.bang(0.22);
				door.crumble();
				door.lurch(5);
				sound('strain');
				hands.hide();
				await motion.wait(1);
			},
			dry: async (hands, now) => {
				await hands.steam(1.4, { often: 0.7, color: [0.9, 0.95, 1] });
				next(now);
				await hands.leave();
			},
			cutHeal: async (hands) => growBack(hands, await cut(hands)),
			cutTwitch: async (hands) => {
				const root = await cut(hands);
				door.lurch(4);
				sound('strain');
				door.crumble(16);
				view.shake(0.1);
				await growBack(hands, root);
			},
			cutOpen: async (hands) => {
				await cut(hands);
				await hands.leave();
			},
			cutLoose: async (hands, now) => {
				await cut(hands);
				sound('snap');
				hands.bang(0.25);
				door.crumble(50);
				next(now);
				await hands.leave();
			},
			shrink: async (hands, now) => {
				await heatThread(hands);
				next(now);
				sound('strain');
				door.crumble(60);
				view.shake(0.2);
				door.lurch(6);
				hands.hide();
				await motion.wait(0.9);
			},
			shrinkFree: async (hands, now) => {
				await heatThread(hands);
				next(now);
				sound('whip');
				await rig.whip();
				hands.hide();
				await motion.wait(0.9);
			},
			chipPut: async (hands, now) => {
				sound('squish');
				hands.give(() => next(now));
				air.puff(hands.at, 4);
				await motion.wait(0.4);
			},
			chipHeal: async (hands, now) => {
				await hands.torch(0.9, (t) => piece.cut.burn(t));
				next(now);
				await Promise.all([hands.leave(), piece.cut.heal(1.4)]);
			},
			chipCutOpen: async (hands) => {
				await hands.torch(0.9, (t) => piece.cut.burn(t));
				await Promise.all([hands.leave(), piece.cut.cool()]);
			},
			chipCrush: async (hands, now) => {
				if (hands.item === 'water') await pour(hands);
				else await hands.torch(0.9, piece.squeeze);
				sound('snap');
				hands.bang(0.12);
				air.puff(hands.at, 18);
				hands.give(() => next(now));
				await motion.wait(0.7);
			},
			chipSplash: async (hands, now) => {
				await pour(hands);
				next(now);
				await hands.leave();
			},
		},

		escape: {
			plug: async (hands) => {
				if (hands.item === 'water') await pour(hands);
				else {
					const { spot } = hands;
					await hands.torch(0.9, (t) => {
						if (!ROOTS.includes(spot)) return;
						door.roots[spot].cut.burn(t);
					});
				}
				hands.hide();
				sound('snap');
				await door.tear();
				hands.bang(0.6);
				door.crumble(120);
				set.cave.beyond.intensity = 60;
				air.windy = true;
				const lowerSack = rig.letGo();
				await door.fall((t) => lowerSack(Math.min(1, t * t * 2)));
				hands.bang(0.7);
				air.dust.burst(70, vec(0.4, -2, 2.2), (swing) => ({
					speed: [swing() * 3, 0.5 + swing() * 0.5, swing() * 2],
					life: 1.8,
					size: [0.3, 1.2],
					alpha: 0.28,
					color: [0.75, 0.68, 0.82],
					drag: 1.8,
				}));
				await motion.wait(0.9);
			},
		},

		frame(seconds, time) {
			door.frame(seconds, time);
			if (taut(shown) && door.standing && Math.random() < 0.35) door.shed(shown.holding, 1);
			rig.frame(time, door.knotAt);
			piece.frame();
		},
	};
}
