// Runs in the page. Describes what can be seen as a list of things with numbers, so two situations can be compared exactly.
// The traveler, the camera, the helmet beam and the loose particles move on their own, so they are left out.
const shape = new WeakMap();
function measure(geometry) {
  const p = geometry.attributes.position, known = shape.get(geometry);
  if (known?.version === p.version) return known.numbers;
  const mean = [0, 0, 0], spread = [0, 0, 0], a = p.array, n = p.count;
  geometry.computeBoundingBox();
  for (let i = 0; i < a.length; i++) mean[i % 3] += a[i] / n;
  for (let i = 0; i < a.length; i++) spread[i % 3] += (a[i] - mean[i % 3]) ** 2 / n;
  const numbers = [...mean, ...spread.map(Math.sqrt)];
  shape.set(geometry, { version: p.version, numbers });
  return numbers;
}
const surface = m => {
  const glow = m.emissive ? m.emissive.toArray().map(c => c * m.emissiveIntensity) : [], u = m.userData.u;
  return [...(m.color?.toArray() ?? []), ...glow, m.opacity, m.roughness ?? 0, ...(u ? [u.uFrost.value, u.uSwell.value * 5, u.uWave.value * 5] : [])];
};

export async function picture(stage) {
  await rest(stage);
  return things(stage, [stage.guy, stage.key, stage.cone, stage.fire.obj, stage.dust.obj]);
}
// Puts everything exactly where it was heading, at the same moment on the clock.
export async function rest(stage) {
  for (const s of Object.values(stage.S)) { if (Math.abs(s.x - s.t) > .05) throw Error('the scene never came to rest'); s.x = s.t; s.v = 0; }
  stage.time = 100;
  const dice = Math.random; Math.random = () => .25; await still(); Math.random = dice;
}
// Everything that can be seen right now, apart from what is left out.
export function things(stage, leaveOut) {
  stage.world.updateMatrixWorld(true);
  const skip = new Set(leaveOut), things = [];
  const visit = o => {
    if (skip.has(o) || !o.visible) return;
    const m = o.matrixWorld.elements;
    if (o.isMesh) { const measured = measure(o.geometry); things.push({ kind: `${o.geometry.attributes.position.count} points, ${o.material.type}`, box: o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), numbers: [...m, ...measured, ...surface(o.material)] }); }
    if (o.isLight && o.intensity > .05) things.push({ kind: o.type, numbers: [m[12], m[13], m[14], ...o.color.toArray(), o.intensity] });
    o.children.forEach(visit);
  };
  visit(stage.world);
  return things;
}

// The things in one picture that have no match in the other.
export function differences(a, b, tolerance = .012) {
  const left = [...b], only = [];
  for (const x of a) {
    const i = left.findIndex(y => y.kind === x.kind && y.numbers.every((n, k) => Math.abs(n - x.numbers[k]) <= tolerance));
    if (i < 0) only.push(x); else left.splice(i, 1);
  }
  return [...only, ...left];
}
export const describe = things => things.map(t => `${t.kind} at ${(t.box ? ['x', 'y', 'z'].map(k => (t.box.min[k] + t.box.max[k]) / 2) : t.numbers.slice(0, 3)).map(n => n.toFixed(2)).join(' ')}`);
const kinds = things => things.map(t => t.kind).sort().join();
export const same = (a, b) => kinds(a) === kinds(b) && !differences(a, b).length;

// Lets everything that is still moving come to rest.
export const settle = async () => { await run(3, 50); for (let i = 0; i < 10 && Object.values(game.stage.S).some(s => Math.abs(s.x - s.t) + Math.abs(s.v) > .004); i++) await run(1, 50); };
