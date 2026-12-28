// Runs in the page. Describes what can be seen as a list of things with numbers, so two situations can be compared exactly.
// The traveler, the camera, the helmet beam and the loose particles move on their own, so they are left out.
/** @import { BufferAttribute, BufferGeometry, Light, Mesh, MeshPhysicalMaterial, Object3D } from 'three' */
/** @import { Shown, State } from '../../js/types.ts' */
/** @typedef {{ kind: string, box?: import('three').Box3, numbers: number[] }} Thing */
/** @type {WeakMap<BufferGeometry, { version: number, numbers: number[] }>} */
const shape = new WeakMap();
/** @param {BufferGeometry} geometry */
function measure(geometry) {
  const p = /** @type {BufferAttribute} */ (geometry.attributes.position), known = shape.get(geometry);
  if (known && known.version === p.version) return known.numbers;
  const mean = [0, 0, 0], spread = [0, 0, 0], a = p.array, n = p.count;
  geometry.computeBoundingBox();
  for (let i = 0; i < a.length; i++) mean[i % 3] += a[i] / n;
  for (let i = 0; i < a.length; i++) spread[i % 3] += (a[i] - mean[i % 3]) ** 2 / n;
  const numbers = [...mean, ...spread.map(Math.sqrt)];
  shape.set(geometry, { version: p.version, numbers });
  return numbers;
}
/** @param {MeshPhysicalMaterial} m   every kind has some of its fields */
const surface = m => {
  const glow = m.emissive ? m.emissive.toArray().map(c => c * m.emissiveIntensity) : [], u = m.userData.u;
  return [...(m.color?.toArray() ?? []), ...glow, m.opacity, m.roughness ?? 0, ...(u ? [u.uFrost.value, u.uSwell.value * 5, u.uWave.value * 5] : [])];
};

/** @param {Shown} stage */
export async function picture(stage) {
  await rest(stage);
  return things(stage, [stage.guy, stage.key, stage.cone, stage.fire.obj, stage.dust.obj]);
}
// Puts everything exactly where it was heading, at the same moment on the clock.
/** @param {Shown} stage */
export async function rest(stage) {
  for (const s of Object.values(stage.S)) { if (Math.abs(s.x - s.t) > .05) throw Error('the scene never came to rest'); s.x = s.t; s.v = 0; }
  stage.time = 100;
  const dice = Math.random; Math.random = () => .25; await still(); Math.random = dice;
}
/** @param {Object3D} o @returns {o is Mesh<BufferGeometry, MeshPhysicalMaterial>} */
const isMesh = o => 'isMesh' in o;
/** @param {Object3D} o @returns {o is Light} */
const isLight = o => 'isLight' in o;
// Everything that can be seen right now, apart from what is left out.
/** @param {Shown} stage @param {Object3D[]} leaveOut */
export function things(stage, leaveOut) {
  stage.world.updateMatrixWorld(true);
  const skip = new Set(leaveOut), /** @type {Thing[]} */ things = [];
  /** @param {Object3D} o */
  const visit = o => {
    if (skip.has(o) || !o.visible) return;
    const m = o.matrixWorld.elements;
    if (isMesh(o)) { const measured = measure(o.geometry); things.push({ kind: `${o.geometry.attributes.position.count} points, ${o.material.type}`, box: o.geometry.boundingBox?.clone().applyMatrix4(o.matrixWorld), numbers: [...m, ...measured, ...surface(o.material)] }); }
    if (isLight(o) && o.intensity > .05) things.push({ kind: o.type, numbers: [m[12], m[13], m[14], ...o.color.toArray(), o.intensity] });
    o.children.forEach(visit);
  };
  visit(stage.world);
  return things;
}

// The things in one picture that have no match in the other.
/** @param {Thing[]} a @param {Thing[]} b */
export function differences(a, b, tolerance = .012) {
  const left = [...b], only = [];
  for (const x of a) {
    const i = left.findIndex(y => y.kind === x.kind && y.numbers.every((n, k) => Math.abs(n - x.numbers[k]) <= tolerance));
    if (i < 0) only.push(x); else left.splice(i, 1);
  }
  return [...only, ...left];
}
/** @param {Thing[]} things */
export const describe = things => things.map(({ kind, box, numbers }) => `${kind} at ${(box ? /** @type {const} */ (['x', 'y', 'z']).map(k => (box.min[k] + box.max[k]) / 2) : numbers.slice(0, 3)).map(n => n.toFixed(2)).join(' ')}`);
/** @param {Thing[]} things */
const kinds = things => things.map(t => t.kind).sort().join();
/** @param {Thing[]} a @param {Thing[]} b */
export const same = (a, b) => kinds(a) === kinds(b) && !differences(a, b).length;

// Lets everything that is still moving come to rest.
export const settle = async () => { await run(3, 50); for (let i = 0; i < 10 && Object.values(game.stage.S).some(s => Math.abs(s.x - s.t) + Math.abs(s.v) > .004); i++) await run(1, 50); };

// Opens the game in this situation, at rest.
/** @param {State} s */
export async function show(s) { game.begin(s.ch, { ch: s.ch, s: structuredClone(s), log: [], hints: 0, level: -1, base: '', secs: 0 }); await settle(); }

// Where each visible part of something is.
/** @param {Object3D} o */
export function boxes(o) {
  o.updateWorldMatrix(true, true); const /** @type {import('three').Box3[]} */ found = [];
  o.traverseVisible(q => { if (isMesh(q)) { q.geometry.computeBoundingBox(); if (q.geometry.boundingBox) found.push(q.geometry.boundingBox.clone().applyMatrix4(q.matrixWorld)); } });
  return found;
}
// How far a long thing strays from a straight line between its ends.
/** @param {Mesh} o */
export function bend(o) {
  const a = o.geometry.attributes.position.array, at = (/** @type {number} */ i) => [a[i], a[i + 1], a[i + 2]], from = at(0), to = at(a.length - 3), line = to.map((n, i) => n - from[i]), length = Math.hypot(...line);
  let most = 0; for (let i = 0; i < a.length; i += 3) { const p = at(i).map((n, k) => n - from[k]), along = p.reduce((s, n, k) => s + n * line[k], 0) / length; most = Math.max(most, Math.sqrt(Math.max(0, p.reduce((s, n) => s + n * n, 0) - along * along))); }
  return most / length;
}
