// Runs in the page. Describes what can be seen as a list of things with numbers, so two situations can be compared exactly.
// The traveler, the camera, the helmet beam and the loose particles move on their own, so they are left out.
/** @import { BufferAttribute, BufferGeometry, Light, Mesh, MeshPhysicalMaterial, Object3D } from 'three' */
/** @import { Tissue } from '../../js/rock.js' */
/** @import { Kinds, RoomName } from '../../js/rooms.SPOILERS/rooms.js' */
/** @typedef {import('../../js/stage.js').Stage['forTests']} Stage */
/** @typedef {{ kind: string, box?: import('three').Box3, numbers: number[] }} Thing */
/** @type {WeakMap<BufferGeometry, { version: number, numbers: number[] }>} */
const shape = new WeakMap();
/** @param {BufferGeometry} geometry */
function measure(geometry) {
	const p = /** @type {BufferAttribute} */ (geometry.attributes.position),
		known = shape.get(geometry);
	if (known && known.version === p.version) return known.numbers;
	const mean = [0, 0, 0],
		spread = [0, 0, 0],
		a = p.array,
		n = p.count;
	geometry.computeBoundingBox();
	for (let i = 0; i < a.length; i++) mean[i % 3] += a[i] / n;
	for (let i = 0; i < a.length; i++) spread[i % 3] += (a[i] - mean[i % 3]) ** 2 / n;
	const numbers = [...mean, ...spread.map(Math.sqrt)];
	shape.set(geometry, { version: p.version, numbers });
	return numbers;
}
/** @param {MeshPhysicalMaterial & Partial<Pick<Tissue, 'living'>>} m */
const numbersOfMaterial = (m) => {
	const glow = m.emissive ? m.emissive.toArray().map((c) => c * m.emissiveIntensity) : [],
		u = m.living;
	return [
		...(m.color?.toArray() ?? []),
		...glow,
		m.opacity,
		m.roughness ?? 0,
		...(u ? [u.uFrost.value, u.uSwell.value * 5, u.uWave.value * 5] : []),
	];
};

export const LOOSE = ['sparks', 'dust'];
/** @param {Stage} stage */
export const room = (stage) => things(stage, ['traveler', 'lamp', 'beam', ...LOOSE]);
/** @param {Stage} stage */
export async function picture(stage) {
	await rest(stage);
	return room(stage);
}
// Draws the scene as it is now, always at the same moment on the clock.
/** @param {Stage} stage */
export async function pose(stage) {
	stage.time = 100;
	const dice = Math.random;
	Math.random = () => 0.25;
	await still();
	Math.random = dice;
}
// Puts everything exactly where it was heading.
/** @param {Stage} stage */
export async function rest(stage) {
	for (const s of stage.set.motion.springs) {
		if (Math.abs(s.x - s.target) > 0.05) throw Error('the scene never came to rest');
		s.settle();
	}
	await pose(stage);
}
/** @param {Object3D} o @returns {o is Mesh<BufferGeometry, MeshPhysicalMaterial>} */
const isMesh = (o) => 'isMesh' in o;
/** @param {Object3D} o @returns {o is Light} */
const isLight = (o) => 'isLight' in o;
/** @param {Stage} stage @param {string} name */
export const named = (stage, name) => {
	const found = stage.set.world.getObjectsByProperty('name', name);
	if (!found.length) throw Error(`nothing in the room is called ${name}`);
	return found;
};
/** @param {Stage} stage @param {string} name */
export const meshNamed = (stage, name) => {
	const o = named(stage, name).find(isMesh);
	if (!o) throw Error(`${name} has no surface`);
	return o;
};
/** @param {Stage} stage @param {string[]} leaveOut */
export function things(stage, leaveOut) {
	const { world } = stage.set;
	world.updateMatrixWorld(true);
	const skip = new Set(leaveOut.flatMap((name) => named(stage, name))),
		/** @type {Thing[]} */ things = [];
	/** @param {Object3D} o */
	const visit = (o) => {
		if (skip.has(o) || !o.visible) return;
		const m = o.matrixWorld.elements;
		if (isMesh(o)) {
			const measured = measure(o.geometry);
			things.push({
				kind: `${o.geometry.attributes.position.count} points, ${o.material.type}`,
				box: o.geometry.boundingBox?.clone().applyMatrix4(o.matrixWorld),
				numbers: [...m, ...measured, ...numbersOfMaterial(o.material)],
			});
		}
		if (isLight(o) && o.intensity > 0.05)
			things.push({ kind: o.type, numbers: [m[12], m[13], m[14], ...o.color.toArray(), o.intensity] });
		o.children.forEach(visit);
	};
	visit(world);
	return things;
}

// The things in one picture that have no match in the other.
/** @param {Thing[]} a @param {Thing[]} b */
export function differences(a, b, tolerance = 0.012) {
	const left = [...b],
		only = [];
	for (const x of a) {
		const i = left.findIndex(
			(y) => y.kind === x.kind && y.numbers.every((n, k) => Math.abs(n - x.numbers[k]) <= tolerance),
		);
		if (i < 0) only.push(x);
		else left.splice(i, 1);
	}
	return [...only, ...left];
}
/** @param {Thing[]} things */
export const describe = (things) =>
	things.map(
		({ kind, box, numbers }) =>
			`${kind} at ${(box ? /** @type {const} */ (['x', 'y', 'z']).map((k) => (box.min[k] + box.max[k]) / 2) : numbers.slice(0, 3)).map((n) => n.toFixed(2)).join(' ')}`,
	);
/** @param {Thing[]} things */
const kinds = (things) =>
	things
		.map((t) => t.kind)
		.sort()
		.join();
/** @param {Thing[]} a @param {Thing[]} b */
export const same = (a, b) => kinds(a) === kinds(b) && !differences(a, b).length;

/** @param {Stage} stage */
export async function draw(stage) {
	stage.drawing = true;
	await still();
	stage.drawing = false;
}

// Lets everything that is still moving come to rest.
export const settle = async () => {
	await run(3, 50);
	for (
		let i = 0;
		i < 10 && game.stage.set.motion.springs.some((s) => Math.abs(s.x - s.target) + Math.abs(s.speed) > 0.004);
		i++
	)
		await run(1, 50);
};

// Opens the game in this situation, at rest.
/** @template {RoomName} N @param {N} room @param {Kinds[N]['now']} now */
export async function show(room, now) {
	game.begin(room, structuredClone(now));
	await settle();
}

// The first thing that can be seen in the room and wasn't there before.
/** @param {Stage} stage @param {readonly Object3D[]} before */
export function newcomer(stage, before) {
	const thing = stage.set.world.children.find((o) => !before.includes(o) && boxes(o).length);
	if (!thing) throw Error('nothing new in the room');
	return thing;
}

// Where each visible part of something is.
/** @param {Object3D} o */
export function boxes(o) {
	o.updateWorldMatrix(true, true);
	const /** @type {import('three').Box3[]} */ found = [];
	o.traverseVisible((q) => {
		if (isMesh(q)) {
			q.geometry.computeBoundingBox();
			if (q.geometry.boundingBox) found.push(q.geometry.boundingBox.clone().applyMatrix4(q.matrixWorld));
		}
	});
	return found;
}
// How far a long thing strays from a straight line between its ends.
/** @param {Mesh} o */
function bend(o) {
	const a = o.geometry.attributes.position.array,
		at = (/** @type {number} */ i) => [a[i], a[i + 1], a[i + 2]],
		from = at(0),
		to = at(a.length - 3),
		line = to.map((n, i) => n - from[i]),
		length = Math.hypot(...line);
	let most = 0;
	for (let i = 0; i < a.length; i += 3) {
		const p = at(i).map((n, k) => n - from[k]),
			along = p.reduce((s, n, k) => s + n * line[k], 0) / length;
		most = Math.max(most, Math.sqrt(Math.max(0, p.reduce((s, n) => s + n * n, 0) - along * along)));
	}
	return most / length;
}
/** @param {Mesh} o */
export const isStraight = (o) => bend(o) < 0.28;
/** @param {Object3D} o */
export function materialOf(o) {
	const /** @type {(MeshPhysicalMaterial & Partial<Pick<Tissue, 'living'>>)[]} */ found = [];
	o.traverse((part) => {
		if (isMesh(part)) found.push(part.material);
	});
	if (!found.length) throw Error(`${o.name} has no surface`);
	return found[0];
}
/** @param {string} png */
export async function pixels(png) {
	const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()),
		canvas = new OffscreenCanvas(image.width, image.height).getContext('2d');
	if (!canvas) throw Error('no canvas');
	canvas.drawImage(image, 0, 0);
	return canvas.getImageData(0, 0, image.width, image.height).data;
}
