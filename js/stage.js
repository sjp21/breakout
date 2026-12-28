// Everything you see. sync(state) shows a situation; play(...) animates one move.
import * as THREE from 'three';
import { EffectComposer } from './../vendor/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from './../vendor/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './../vendor/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from './../vendor/jsm/postprocessing/ShaderPass.js';
import { fbm, noise, relief, tissue, Particles, mesh, rough, item, pebbles, threadMat, thumbnails } from './kit.js';
import { ROOTS, VEINS, pulling, taut } from './rules.js';
import { sound } from './sound.js';
/** @import { CellState, ClotPlace, ClotState, Fx, Item, Spot, Spring, State, Root, Triple, Vein } from './types.ts' */
/** @typedef {{ P: (r: number, z: number, off?: number) => THREE.Vector3, m: THREE.MeshStandardMaterial, e: THREE.MeshStandardMaterial, seed: number, halves: THREE.Mesh[], ends: THREE.Mesh[], paste: THREE.Mesh, mid: THREE.Vector3, key: string, x: { paste: number, cut: number, glow: number }, p?: number }} RootModel */
/** @typedef {{ o: THREE.Mesh, m: THREE.MeshPhysicalMaterial, c: THREE.CatmullRomCurve3, u: number, at: THREE.Vector3, flat: number }} VeinModel */
/** @typedef {{ what: Item, o: THREE.Object3D, grow: number, pop: number, big?: number }} Placed */
/** @typedef {(sec: number, f?: (t: number) => void) => Promise<void>} Animate */

/** @param {number} x @param {number} y @param {number} z */
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** @param {number} t */
const ease = t => t * t * (3 - 2 * t), clamp = THREE.MathUtils.clamp;
const BARK = '#7a6340', PASTE = '#79838a', VEIN = '#c8487f', HOT = new THREE.Color('#e0a050'), DEAD = new THREE.Color('#3a2a3a');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOOK = V(2.95, 1.75, 1.5), CLEAT = V(3.0, -2.2, 1.9), BENCH = V(-1.55, -1.72, 2.7);
const ANG = { top: 112, ur: 34, lr: -22, bot: -98, left: 196 };
const PASTEL = { cell: { fog: '#0a262b', wall: '#2b5f63', glow: '#38f0d0', key: '#ffd2a0' }, clot: { fog: '#1a1230', wall: '#4b3f78', glow: '#b06bff', key: '#ffc890' } };

// Takes something out of the scene and frees what it holds on the graphics card.
/** @param {THREE.Object3D} o */
const discard = o => { o.removeFromParent(); o.traverse(q => { if ('geometry' in q) /** @type {THREE.Mesh} */ (q).geometry?.dispose(); if ('isLight' in q || 'isInstancedMesh' in q) /** @type {THREE.Light | THREE.InstancedMesh} */ (q).dispose(); }); };

export class Stage {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const es = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), box = (/** @type {string} */ c, /** @type {number} */ i, /** @type {Triple} */ p, /** @type {Triple} */ s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); es.add(m); };
    es.background = new THREE.Color('#0c2a30'); box('#ffcf9a', 7, [-6, 5, 4], [3, 2, .1]); box('#59f0dc', 3, [7, 1, -2], [.1, 5, 3]); box('#a879ff', 2.4, [0, 7, -4], [6, .1, 3]); box('#04100f', 1, [0, -6, 0], [20, .1, 20]);
    this.env = pm.fromScene(es, .04).texture;
    this.thumbs = thumbnails(r, this.env, ['thread', 'sack', 'paste', 'water', 'torch', 'wrench', 'lump', 'clay', 'moss']);
    this.sc = new THREE.Scene(); this.sc.environment = this.env; this.sc.environmentIntensity = .38;
    this.cam = new THREE.PerspectiveCamera(40, 1, .1, 60);
    this.comp = new EffectComposer(r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
    this.comp.addPass(new RenderPass(this.sc, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .5, .7, .82); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass());
    this.grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dark: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform sampler2D tDiffuse;uniform float t,dark;void main(){vec3 c=texture2D(tDiffuse,u).rgb;float l=dot(c,vec3(.3,.59,.11));c=mix(c+vec3(-.006,.008,.018)*(1.-l),c*vec3(1.05,1.,.93),smoothstep(.2,.9,l));c=mix(vec3(l),c,1.12);float d=length((u-.5)*vec2(1.05,.95));c*=1.-smoothstep(.36,.86,d)*.6;c+=(fract(sin(dot(u+t,vec2(12.9,78.2)))*43758.5)-.5)*.022;gl_FragColor=vec4(c*(1.-dark),1.);}' });
    this.comp.addPass(this.grade);
    this.fire = new Particles(900, true); this.dust = new Particles(700, false); this.time = 0; this.shake = 0; this.focus = V(0, 0, 0); this.focusAmt = 0; this.focusT = 0; this.dolly = 0; this.ratio = Math.min(devicePixelRatio, 1.75); this.slow = 0; this.frames = 0; this.pad = 0; this.tkey = ''; this.freeze = false; this.skip = false;
    /** @type {{ t: number, sec: number, f: (t: number) => void, done: (nothing: void) => void }[]} */
    this.tweens = [];
    /** @type {Record<string, Spring>} */
    this.S = {};
  }

  // ---------- helpers ----------
  /** @param {string} k @param {number} x */
  spring(k, x, stiff = 60, damp = 9) { this.S[k] = { x, v: 0, t: x, stiff, damp }; }
  /** @param {number} sec @param {(t: number) => void} f */
  tween(sec, f) { return new Promise(done => this.tweens.push({ t: 0, sec, f, done })); }
  /** @param {number} sec */
  wait(sec) { return this.tween(sec, () => {}); }
  /** @param {string} c @param {number} i @param {THREE.Vector3} p */
  light(c, i, p, d = 8, dec = 1.8) { const l = new THREE.PointLight(c, i, d, dec); l.position.copy(p); this.world.add(l); return l; }

  // ---------- building ----------
  /** @param {State} s */
  build(s) {
    if (this.world) discard(this.world);
    /** @type {State} */ this.st = s; this.pal = PASTEL[s.ch]; this.tweens.forEach(t => t.done()); this.tweens = []; this.S = {}; this.dolly = 0; this.grade.uniforms.dark.value = 0;
    const w = this.world = new THREE.Group(), c = this.pal; this.sc.add(w); this.sc.fog = new THREE.FogExp2(c.fog, .042); this.sc.background = new THREE.Color(c.fog);
    this.glowMat = new THREE.MeshStandardMaterial({ color: '#0b2a2a', emissive: c.glow, emissiveIntensity: 1.5, roughness: .4 }); this.thread = null;
    /** @type {Partial<Record<Spot, Placed>>} */
    this.placed = {};
    this.cave(c); this.person(s.ch === 'cell' ? -3.5 : 3.7);
    w.add(this.fire.obj, this.dust.obj); this.hand = new THREE.Group(); w.add(this.hand);
    this.torchLight = this.light('#ff9a4a', 0, V(0, 0, 0), 6); this.coldLight = this.light('#5cc4ff', 0, V(0, 0, 0), 8);
    s.ch === 'cell' ? this.buildCell() : this.buildClot(); this.sync(s, true);
  }
  /** @param {typeof PASTEL['cell']} c */
  cave(c) {
    const w = this.world, sd = this.st.ch === 'cell' ? 0 : 40, rock = new THREE.MeshStandardMaterial({ color: c.wall, side: THREE.BackSide, roughness: 1, ...relief(9, 7), normalScale: new THREE.Vector2(1.1, 1.1) });
    /** @param {number} rx @param {number} ry @param {number} z0 @param {number} z1 @param {number} seg @param {number} rows @param {number} amt */
    const tube = (rx, ry, z0, z1, seg, rows, amt) => { const g = new THREE.PlaneGeometry(1, 1, seg, rows), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = (p.getX(i) + .5) * -6.28318 - 1.5708, z = z0 + (p.getY(i) + .5) * (z1 - z0); let x = Math.cos(a), y = Math.sin(a); x = Math.sign(x) * Math.abs(x) ** .72 * rx; y = Math.sign(y) * Math.abs(y) ** .72 * ry;
        const n = fbm(x * .55 + sd, y * .55, z * .5, 4), rib = Math.abs(Math.sin(z * 1.25 + noise(x * .4, y * .4, sd) * 1.2)) ** 6, k = 1 + n * amt - rib * .055; x *= k; y *= k; if (y < -2.3) y = -2.3 - (-2.3 - y) * .22; p.setXYZ(i, x, y, z); } g.computeVertexNormals(); return g; };
    const shell = mesh(tube(6.1, 3.25, -1.6, 26, 180, 150, .2), rock); shell.castShadow = false; w.add(shell);
    const throat = mesh(tube(2.35, 2.25, -15, -1, 70, 60, .16), rock); throat.castShadow = false; w.add(throat);
    // back wall with a doorway
    const g = new THREE.RingGeometry(2.02, 9, 150, 60), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y), lip = Math.exp(-((r - 2.25) ** 2) * 9); p.setZ(i, -1 + fbm(x * .7 + sd, y * .7, 3, 4) * .8 * clamp(r - 2, 0, 1) + lip * .5 + Math.max(0, r - 4) * .22); } g.computeVertexNormals();
    const wall = mesh(g, Object.assign(rock.clone(), { side: THREE.DoubleSide, ...relief(5, 5) })); wall.position.y = -.1; w.add(wall);
    const rim = tissue({ color: this.st.ch === 'cell' ? '#4a5a55' : '#6d4a86', rim: c.glow, rimAmt: this.st.ch === 'cell' ? .12 : .35, ...relief(8, 1) });
    for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(2.12 + i * .17, .15 - i * .025, 18, 140), q = t.attributes.position; for (let j = 0; j < q.count; j++) { const x = q.getX(j), y = q.getY(j), k = 1 + noise(x * 1.3 + i * 5, y * 1.3, sd) * .045; q.setXYZ(j, x * k, y * k, q.getZ(j) + noise(x, y, i * 3 + sd) * .12 - .55 + i * .03); } t.computeVertexNormals(); const m = mesh(t, rim); m.position.y = -.1; w.add(m); }
    // glowing roots and pods, grown not built
    /** @type {THREE.Vector3[]} */
    this.pods = []; for (let i = 0; i < 15; i++) { let a = i / 15 * 6.283 + .2, r = 2.5; const pts = []; for (let k = 0; k < 9; k++) { const x = Math.cos(a) * r, y = Math.sin(a) * r; if (Math.abs(x) > 5.5 || y > 3 || y < -2.2) break; pts.push(V(x, y - .1, -.86 + fbm(x * .7 + sd, y * .7, 3, 4) * .8 * clamp(r - 2, 0, 1) + Math.max(0, r - 4) * .22 + Math.exp(-((r - 2.25) ** 2) * 9) * .5)); a += noise(i * 3.3, k * .8, sd) * .3; r += .36; } if (pts.length < 3) continue; w.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .024, 6), this.glowMat, false)); this.pods.push(pts.at(-1)); }
    const podG = rough(new THREE.SphereGeometry(.11, 14, 10), .4, 6); for (const q of this.pods) for (let k = 0; k < 3; k++) { const o = mesh(podG, this.glowMat, false); o.position.set(q.x + (k - 1) * .13, q.y + Math.sin(k * 2.4) * .12, q.z + .06); o.scale.setScalar(.6 + (k * 7 % 3) * .25); w.add(o); }
    for (let i = 0; i < 26; i++) { const x = noise(i * 1.7, 3, sd) * 9, z = i * .33 - .5, l = .4 + Math.abs(noise(i, 9, sd)) * 1.5, o = mesh(rough(new THREE.ConeGeometry(.15 + l * .08, l, 9, 5), .3, 3, i), Object.assign(rock.clone(), { side: THREE.FrontSide })); o.rotation.x = Math.PI; o.position.set(x, 2.95 - l * .3, z); if (Math.abs(x) > 1.2 && Math.abs(x - HOOK.x) > .7) w.add(o); }
    // light
    const k = this.key = new THREE.SpotLight(c.key, 60, 22, .42, .7, 1.7); k.castShadow = true; k.shadow.mapSize.set(1536, 1536); k.shadow.bias = -.0006; k.shadow.normalBias = .03; k.shadow.radius = 5; k.shadow.camera.near = 1; w.add(k, k.target);
    this.teal = this.light(c.glow, 16, V(4.6, 1.6, 1.4), 11); this.light(c.glow, 11, V(-4.9, 1.9, .6), 9); this.light('#7a5cff', 14, V(.5, 2.9, 5), 11); this.back = this.light(c.glow, 14, V(0, .2, -4), 9); this.light('#ffe3c4', 9, V(this.st.ch === 'cell' ? -2.2 : 2.4, 1.6, 6.2), 5.5); this.light(c.glow, 7, V(this.st.ch === 'cell' ? -4.8 : 5, .6, 2), 3.5);
    this.cone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 7.5, 40, 1, true).translate(0, -3.75, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c.key) } }, vertexShader: 'varying float d;varying vec3 n,v;void main(){d=position.z/7.5;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}', fragmentShader: 'varying float d;varying vec3 n,v;uniform vec3 c;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.6);gl_FragColor=vec4(c,(1.-d)*(1.-d)*(1.-d)*smoothstep(0.,1.,e)*.07);}' })); w.add(this.cone);
  }
  /** @param {number} x */
  person(x) {
    const g = this.guy = new THREE.Group(), suit = new THREE.MeshStandardMaterial({ color: '#f0661c', roughness: .62, ...relief(3, 3), normalScale: new THREE.Vector2(.35, .35) }), grey = new THREE.MeshStandardMaterial({ color: '#c9ccc4', roughness: .5 }), dark = new THREE.MeshStandardMaterial({ color: '#23292d', roughness: .6 }), add = (/** @type {THREE.BufferGeometry} */ geo, /** @type {THREE.Material} */ m, /** @type {Triple} */ p, /** @type {Triple} */ r = [0, 0, 0], /** @type {Triple} */ s = [1, 1, 1], to = g) => { const o = mesh(geo, m); o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); to.add(o); return o; };
    /** @param {number} r @param {number} l */
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 8, 20);
    for (const s of [-1, 1]) { add(cap(.15, .34), suit, [s * .17, .72, 0], [0, 0, s * .04]); add(cap(.135, .28), suit, [s * .19, .3, .02]); add(cap(.13, .16), dark, [s * .2, .09, -.05], [1.571, 0, 0], [1, 1.1, .8]); add(new THREE.TorusGeometry(.145, .025, 8, 24), grey, [s * .18, .5, .01], [1.571, 0, 0]); }
    add(cap(.29, .34), suit, [0, 1.2, 0], [0, 0, 0], [1, 1, .82]); add(new THREE.TorusGeometry(.27, .035, 8, 32), dark, [0, .94, 0], [1.571, 0, 0], [1, .82, 1]);
    add(new THREE.BoxGeometry(.44, .56, .2, 2, 2, 2), grey, [0, 1.27, .3]); add(cap(.075, .36), dark, [-.13, 1.27, .43]); add(cap(.075, .36), dark, [.13, 1.27, .43]); add(new THREE.BoxGeometry(.1, .07, .02), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#59ffd8', emissiveIntensity: 2.5 }), [0, 1.5, .41]);
    const head = this.head = new THREE.Group(); head.position.set(0, 1.78, 0); g.add(head); add(new THREE.SphereGeometry(.25, 32, 24), grey, [0, 0, 0], [0, 0, 0], [1, 1, 1], head); add(new THREE.SphereGeometry(.235, 32, 24, 0, 6.3, 0, 1.15), new THREE.MeshPhysicalMaterial({ color: '#1c2430', roughness: .06, metalness: .6, clearcoat: 1 }), [0, 0, -.045], [-1.5, 0, 0], [1, 1, 1], head); add(new THREE.BoxGeometry(.09, .32, .05), suit, [0, .1, .2], [-.5, 0, 0], [1, 1, 1], head);
    add(new THREE.CylinderGeometry(.05, .06, .1, 16), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe0b0', emissiveIntensity: 1.6 }), [.2, .16, -.1], [1.571, 0, 0], [1, 1, 1], head); add(new THREE.TorusGeometry(.2, .045, 10, 28), dark, [0, 1.58, 0], [1.571, 0, 0]);
    this.arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .34, 1.42, 0); g.add(a); add(cap(.105, .24), suit, [s * .04, -.18, 0], [0, 0, s * .12], [1, 1, 1], a); const f = new THREE.Group(); f.position.set(s * .07, -.38, 0); a.add(f); add(cap(.095, .22), suit, [0, -.14, 0], [0, 0, 0], [1, 1, 1], f); add(new THREE.SphereGeometry(.105, 16, 12), dark, [0, -.34, 0], [0, 0, 0], [1, 1, 1], f); a.userData.f = f; return a; });
    g.position.set(x, -2.42, 3.1); g.rotation.y = x < 0 ? -.55 : .55; g.scale.setScalar(1.08); this.world.add(g); this.reach = 0;
  }
  plinth(y = -2.0) { const o = mesh(rough(new THREE.CylinderGeometry(.42, .62, .55, 26, 6), .28, 2.4, 4), new THREE.MeshStandardMaterial({ color: this.pal.wall, roughness: 1, ...relief(2, 1) })); o.position.set(BENCH.x, y - .15, BENCH.z); this.world.add(o); }

  buildCell() {
    const w = this.world, pg = this.plug = new THREE.Group(); pg.position.set(0, -.1, -.75); w.add(pg);
    // the door: a flat slab with an uneven outline
    const cor = [[-1.55, 1.45], [-.5, 1.93], [.95, 1.78], [1.78, 1.0], [1.98, -.35], [1.35, -1.5], [.1, -1.95], [-1.2, -1.62], [-1.95, -.55], [-1.93, .6]];
    const stone = new THREE.MeshStandardMaterial({ color: '#4b5b61', roughness: .95, ...relief(2, 2) }), edge = new THREE.ExtrudeGeometry(new THREE.Shape(cor.map(q => new THREE.Vector2(...q))), { depth: .65, bevelSize: .1, bevelThickness: .1, bevelSegments: 1 }); edge.translate(0, 0, -.4); pg.add(mesh(edge, stone));
    /** @param {number} x @param {number} y */
    const inset = (x, y) => Math.min(...cor.map((a, i) => { const b = cor[(i + 1) % cor.length], ex = b[0] - a[0], ey = b[1] - a[1]; return ((x - a[0]) * ey - (y - a[1]) * ex) / Math.hypot(ex, ey); }));
    const g = new THREE.PlaneGeometry(4.2, 4.2, 150, 150), p = g.attributes.position, col = [], c = new THREE.Color(), light = new THREE.Color('#74868a'), ore = new THREE.Color('#8f7a4c'), idx = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), u = x * .35 + y * .94 + noise(x * .8, y * .8, 2) * .3; p.setZ(i, .48 + Math.sin(u * 7) * .025 + fbm(x * 2, y * 2, 4, 3) * .07); c.set('#46565c').lerp(light, .5 + .5 * noise(x * 1.5, y * 3, 1)).lerp(ore, .6 * clamp(Math.sin(u * 7) * 6 - 5, 0, 1)); col.push(c.r, c.g, c.b); }
    for (let i = 0, q = g.index.array; i < q.length; i += 3) if ([0, 1, 2].every(k => inset(p.getX(q[i + k]), p.getY(q[i + k])) > 0)) idx.push(q[i], q[i + 1], q[i + 2]); g.setIndex(idx); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); pg.add(mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, ...relief(2, 2) })));
    // the handle: a straight iron bar on two brackets
    const steel = new THREE.MeshStandardMaterial({ color: '#aebfc0', metalness: .6, roughness: .4 }), ring = this.ring = new THREE.Group(); ring.position.set(-.05, .3, .98); ring.rotation.z = -.1; pg.add(ring); const rod = mesh(new THREE.CylinderGeometry(.065, .065, 1.2, 16), steel); rod.rotation.z = 1.571; ring.add(rod); for (const x of [-.4, .4]) { const q = mesh(new THREE.BoxGeometry(.15, .22, .5), steel); q.position.set(x, 0, -.24); ring.add(q); }
    // five roots, from sockets in the wall, over the frame and into the slab. Each is two halves, so it can be cut.
    /** @type {Partial<Record<Spot, RootModel>>} */
    this.sp = {}; const N = 40, M = 12; ROOTS.forEach((k, i) => {
      const a = ANG[k] * Math.PI / 180, P = (/** @type {number} */ r, /** @type {number} */ z, off = 0) => V(Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off - .1, z), m = new THREE.MeshStandardMaterial({ color: BARK, roughness: .85, emissive: '#ff7a1c', emissiveIntensity: 0, side: THREE.DoubleSide, ...relief(1, 5) });
      const half = () => { const t = new THREE.PlaneGeometry(1, 1, M, N), o = mesh(t, m); o.frustumCulled = false; w.add(o); return o; }, e = new THREE.MeshStandardMaterial({ color: '#2a1030', roughness: .8, emissive: '#ff6a1c', emissiveIntensity: 0 }), end = () => { const o = mesh(new THREE.SphereGeometry(.13, 16, 12), e); w.add(o); return o; };
      const nut = mesh(rough(new THREE.CylinderGeometry(.24, .32, .2, 7), .12, 4, i), stone); nut.rotation.x = 1.571; nut.position.copy(P(1.22, .56)).add(V(0, .1, 0)); pg.add(nut); const socket = mesh(rough(new THREE.TorusGeometry(.24, .11, 10, 24), .4, 4, i), stone); socket.position.copy(P(3, -.35)); w.add(socket);
      const paste = mesh(rough(new THREE.SphereGeometry(.24, 24, 16), .3, 6, i), new THREE.MeshStandardMaterial({ color: PASTE, roughness: .95, ...relief(2, 2) })); w.add(paste);
      this.sp[k] = { P, m, e, seed: i, halves: [half(), half()], ends: [end(), end()], paste, mid: P(1.9, .3), key: '', x: { paste: 0, cut: 0, glow: 0 } }; this.spring('tight' + k, 0, 90, 11); });
    const iron = new THREE.MeshStandardMaterial({ color: '#9fb4b2', metalness: .55, roughness: .4 }), hk = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(/** @type {Triple[]} */ ([[0, 1.9, 0], [0, .4, 0], [-.02, .1, 0], [.12, -.08, 0], [.3, .02, 0], [.31, .2, 0]]).map(p => V(...p))), 40, .055, 10), iron); hk.position.copy(HOOK).add(V(-.12, .06, 0)); w.add(hk);
    const cl = new THREE.Group(); cl.position.copy(CLEAT); const bar = mesh(new THREE.CapsuleGeometry(.06, .62, 6, 14), iron); bar.rotation.z = 1.571; bar.position.y = .2; cl.add(bar); for (const x of [-.14, .14]) { const o = mesh(new THREE.CylinderGeometry(.06, .08, .3, 12), iron); o.position.set(x, .06, 0); cl.add(o); } const base = mesh(new THREE.CylinderGeometry(.34, .4, .1, 24), iron); base.position.y = -.09; cl.add(base); w.add(cl);
    this.sack = pebbles(.95); w.add(this.sack); this.spring('plug', 0, 90, 8); this.spring('sackY', .7, 70, 7); this.spring('sag', 1, 80, 10); this.spring('wet', 0, 12, 8); this.spring('drop', 0, 60, 9); this.spring('swing', 0, 30, 2);
    // the loose chip, on a small plinth
    const bark = new THREE.MeshStandardMaterial({ color: BARK, roughness: .85, ...relief(1, 3) }); this.plinth(); const ch = this.chip = new THREE.Group(); ch.position.copy(BENCH); w.add(ch); this.half = [-1, 1].map(sd => { const q = new THREE.SphereGeometry(.34, 30, 22), p = q.attributes.position; for (let i = 0; i < p.count; i++) { let x = Math.sign(p.getX(i)) * Math.abs(p.getX(i) / .34) ** .6 * .52, y = p.getY(i) * .74, z = p.getZ(i) * .74; const k = 1 + fbm(x * 3, y * 3, z * 3, 3) * .28; if (x * sd < 0) x = 0; p.setXYZ(i, x * k, y * k, z * k); } q.computeVertexNormals(); const o = mesh(q, bark); ch.add(o); return o; });
    this.chipCut = this.slot(.24); this.chipCut.position.set(0, .1, .3); this.chipCut.rotation.set(-.35, 0, .3); ch.add(this.chipCut); this.chipPaste = mesh(new THREE.SphereGeometry(.24, 28, 12), new THREE.MeshStandardMaterial({ color: PASTE, roughness: .95 })); this.chipPaste.scale.set(1.1, .7, .3); this.chipPaste.position.set(0, .1, .22); this.chipPaste.rotation.x = -.35; ch.add(this.chipPaste);
    this.chipLoop = mesh(new THREE.TorusGeometry(.33, .022, 8, 50), threadMat); this.chipLoop.rotation.y = 1.571; this.chipLoop.scale.set(1, .85, 1); ch.add(this.chipLoop); this.chipPeb = mesh(rough(new THREE.IcosahedronGeometry(.13, 2), .5, 9), new THREE.MeshStandardMaterial({ color: '#efeadd', roughness: .95 })); this.chipPeb.position.y = .35; ch.add(this.chipPeb); this.spring('chipSplit', 0, 90, 9);
  }
  /** @param {number} l */
  slot(l) { const g = new THREE.Group(), e = new THREE.MeshStandardMaterial({ color: '#2a1030', emissive: '#ff6a1c', emissiveIntensity: 0 }), a = mesh(new THREE.SphereGeometry(1, 24, 12), e, false), b = mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: '#07030a' }), false); a.scale.set(l * 1.06, .09, .05); b.scale.set(l, .062, .062); g.add(a, b); g.userData.e = e; return g; }

  buildClot() {
    const w = this.world; const geo = new THREE.SphereGeometry(1.92, 110, 80), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + fbm(x * .8 + 4, y * .8, z * .8, 4) * .16; p.setXYZ(i, x * k * 1.06, y * k, z * k * .82); } geo.computeVertexNormals();
    this.clotMat = tissue({ color: '#e0567f', rim: '#ff4fd8', core: '#7a2408', rimPow: 2, rimAmt: .55, roughness: .28, clearcoat: 1, clearcoatRoughness: .15, ...relief(4, 3), normalScale: new THREE.Vector2(.45, .45) }); this.clot = new THREE.Group(); this.clot.position.set(0, -.1, -.35); this.clotMesh = mesh(geo, this.clotMat); this.clot.add(this.clotMesh); w.add(this.clot);
    this.inner = this.light('#ff7a3a', 9, V(0, 0, 1.9), 5);
    /** @type {Record<Vein, Triple[]>} */
    const paths = { vc: [[.5, 4.6, -.1], [.2, 3.0, .1], [.5, 2.2, .1], [.15, 1.1, .1]], vl: [[-9, -1.0, .6], [-5, -1.75, .9], [-3, -1.7, .7], [-1.1, -.8, .3]], vr: [[9, 1.6, .3], [4.9, .7, .5], [3.1, 1.05, .4], [1.1, .4, .3]] };
    /** @type {Partial<Record<Spot, VeinModel>>} */
    this.vein = {}; for (const v of VEINS) { const c = new THREE.CatmullRomCurve3(paths[v].map(q => V(...q))), m = tissue({ color: VEIN, rim: '#ff6fe0', core: '#4a0d1a', rimAmt: .5, roughness: .35, ...relief(6, 1) }), o = mesh(new THREE.TubeGeometry(c, 90, .2, 20), m); w.add(o); const u = v === 'vc' ? .66 : .77; this.vein[v] = { o, m, c, u, at: c.getPointAt(u), flat: 0 }; this.spring('flat' + v, 0, 20, 8); this.spring('fr' + v, 0, 14, 7); }
    this.spring('frost', 0, 10, 6); this.spring('size', 1, 26, 8); this.spring('beat', 1, 10, 6); this.spring('ripple', 0, 40, 5);
    this.plinth(); const b = this.scrap = new THREE.Group(); b.position.copy(BENCH); w.add(b); this.scrapMat = tissue({ color: '#e0567f', rim: '#ff4fd8', core: '#7a2408', rimAmt: .55, roughness: .28, clearcoat: 1 }); this.scrapMesh = mesh(rough(new THREE.SphereGeometry(.36, 40, 28), .35, 2.4, 5), this.scrapMat); this.scrapMesh.scale.y = .75; b.add(this.scrapMesh); this.spring('scrapFrost', 0, 12, 6); this.spring('scrapSize', 1, 40, 6);
    this.crack = new THREE.Group(); const cm = new THREE.MeshBasicMaterial({ color: '#eafaff' }); for (let i = 0; i < 6; i++) { let a = i * 1.05 + .3, x = -.15, y = .2; const pts = []; for (let k = 0; k < 6; k++) { const r2 = (x / 2.05) ** 2 + (y / 1.92) ** 2; pts.push(V(x, y, Math.sqrt(Math.max(.02, 1 - r2)) * 1.62)); a += noise(i * 2, k, 7) * 1.4; x += Math.cos(a) * .24; y += Math.sin(a) * .24; } this.crack.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .014, 5), cm)); } this.clot.add(this.crack); this.scrapCrack = this.crack.clone(); this.scrapCrack.scale.set(.17, .14, .22); this.scrap.add(this.scrapCrack);
  }

  // ---------- state to picture ----------
  /** @param {State} s */
  sync(s, now = false) {
    this.st = s; const set = (/** @type {string} */ k, /** @type {number} */ t) => { const q = this.S[k]; if (!q) return; q.t = t; if (now) { q.x = t; q.v = 0; } };
    if (s.ch === 'cell') {
      const pull = pulling(s), hot = s.hot; set('plug', s.done ? this.S.plug.t : hot ? .6 : pull ? .4 : s.loose ? .16 : 0); set('sackY', s.sack === 'floor' ? -1.33 : s.wet ? (hot ? .4 : -.8) : .7); set('wet', s.wet ? 1 : 0); set('sag', hot || pull ? 0 : s.ring && s.cleat ? .45 : 1); set('drop', s.loose ? 1 : 0); this.sack.visible = s.sack !== 'tray';
      for (const k of ROOTS) { set('tight' + k, taut(s) && s.root === k ? 1 : 0); const q = this.sp[k]; q.x.paste = s.sp[k] ? 1 : 0; q.x.cut = s.sp[k] === 'cut' ? 1 : 0; }
      const c = s.chip; this.chipPaste.visible = c === 'paste' || c === 'cutopen'; this.chipLoop.visible = c === 'thread'; this.chipPeb.visible = c === 'pebble'; this.chipOpen = c === 'cutopen' ? 1 : 0; set('chipSplit', c === 'crushed' ? 1 : 0); if (c !== 'crushed') this.S.chipSplit.x = this.S.chipSplit.x > .5 ? 0 : this.S.chipSplit.x;
    } else {
      set('frost', s.frozen ? 1 : 0); set('beat', s.starved || s.frozen ? 0 : 1); this.crack.visible = !!s.cracked;
      for (const v of VEINS) { set('flat' + v, s.on[v] === 'moss' && s.starved ? 1 : 0); set('fr' + v, s.frozenVein === v ? 1 : 0); }
      for (const k of /** @type {ClotPlace[]} */ (['clot', ...VEINS])) this.place(k, s.on[k], now); this.place('scrap', /** @type {Partial<Record<typeof s.scrap, Item>>} */ ({ lump: 'lump', clay: 'clay', drunk: 'moss' })[s.scrap], now); this.scrapCrack.visible = s.scrap === 'cracked'; set('scrapFrost', s.scrap === 'frozen' || s.scrap === 'cracked' ? 1 : 0); set('scrapSize', s.scrap === 'drunk' ? .45 : 1);
    }
  }
  /** @param {Spot} k @param {Item} [what] @param {boolean} [now] */
  place(k, what, now) {
    const cur = this.placed[k]; if ((cur && cur.what) === what) return; if (cur) { discard(cur.o); delete this.placed[k]; } if (!what) return;
    const o = item(what), small = k === 'scrap'; o.position.copy(this.at(k)); if (small) o.position.y += .12; o.userData.k = small ? .5 : 1.15; this.world.add(o); this.placed[k] = { what, o, grow: now && what === 'moss' ? 1 : 0, pop: now ? 1 : 0 };
  }
  /** @param {Spot} k */
  at(k) { // where a spot is in the world
    if (k === 'chip' || k === 'scrap') return BENCH.clone().add(V(0, .12, .3)); if (k === 'hook') return HOOK.clone().add(V(0, 0, .08)); if (k === 'cleat') return CLEAT.clone().add(V(0, .2, .1));
    if (k === 'clot') return V(-.15, .15, this.st.done ? 0 : 1.3); if (VEINS.includes(k)) return this.vein[k].at.clone().add(V(0, 0, .2));
    if (k === 'end') return V(HOOK.x, .2, HOOK.z); if (k === 'sack') return this.sack.position.clone().add(V(0, -.5, .4)); if (k === 'thread') { const a = this.ringPos(), b = /** @type {CellState} */ (this.st).hook ? HOOK : CLEAT.clone().add(V(0, .2, 0)); return a.lerp(b, .77).add(V(0, -.05 - this.S.sag.x * .35, 0)); }
    this.plug.updateMatrixWorld(); if (k === 'ring') return this.ring.getWorldPosition(V(0, 0, 0)).add(V(-.1, 0, .08)); return this.sp[k].mid.clone().add(V(0, 0, .12));
  }
  ringPos() { this.plug.updateMatrixWorld(); return this.ring.getWorldPosition(V(0, 0, 0)).add(V(.5, -.06, .02)); }
  // Reshape each root to match the door: curved when slack, straight when it carries the load, parted when cut.
  drawRoots() {
    for (const k of ROOTS) { const q = this.sp[k], tight = clamp(this.S['tight' + k].x, 0, 1.1), z = this.S.plug.x, y = this.S.drop.x * -.12, cut = q.x.cut, torn = this.torn || 0; q.m.emissiveIntensity = clamp(tight, 0, 1) * .75; q.m.color.set(BARK).lerp(HOT, clamp(tight, 0, 1) * .7);
      const key = [z, y, tight, cut, torn, q.x.paste].map(v => v.toFixed(3)).join(); if (key === q.key) continue; q.key = key; const P = q.P, D = V(0, y, 0), slack = [P(3.05, -.5, .05), P(2.65, .12, .2), P(2.2, .3 + z * .4, -.16), P(1.6, .26 + z * .9, .16).add(D), P(1.22, -.15 + z).add(D)], tense = [P(3.05, -.5), P(2.6, .06), P(2.15, .2 + z * .3), P(1.6, .22 + z * .8), P(1.22, -.15 + z)];
      const cv = new THREE.CatmullRomCurve3(slack.map((v, i) => v.lerp(tense[i], tight))), gap = .08 * cut + torn * .16, R = .125 - .035 * tight; q.mid.copy(cv.getPoint(.5));
      q.halves.forEach((o, h) => { if (h && torn) return; const p = o.geometry.attributes.position, u0 = h ? .5 + gap : 0, u1 = h ? 1 : .5 - gap, W = 13, L = p.count / W; for (let j = 0; j < L; j++) { const u = u0 + (u1 - u0) * j / (L - 1), c = cv.getPoint(u), t = cv.getTangent(u), n = V(0, 0, 1).cross(t).normalize(), b = t.clone().cross(n), ridge = 1 + .16 * Math.max(0, Math.sin(u * 62)) ** 6; for (let i = 0; i < W; i++) { const a = -i / (W - 1) * 6.28318, r = R * ridge * (1 + noise(u * 9, Math.cos(a) * 1.5, q.seed * 5 + Math.sin(a) * 1.5) * .18); p.setXYZ(j * W + i, c.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * r, c.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * r, c.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * r); } } p.needsUpdate = true; o.geometry.computeVertexNormals(); });
      q.ends.forEach((o, h) => { o.visible = cut > .02 || torn > 0; if (h && torn) return; const u = h ? .5 + gap : .5 - gap, k2 = (q.x.paste ? 1.25 : .98) * Math.min(1, cut * 3 + torn); o.position.copy(cv.getPoint(u)); o.quaternion.setFromUnitVectors(V(0, 0, 1), cv.getTangent(u)); o.scale.set(k2, k2, k2 * .35); }); q.e.color.set(q.x.paste ? PASTE : '#2a1030'); if (!torn) q.paste.position.copy(q.mid); }
  }
  drawThread() {
    const s = /** @type {CellState} */ (this.st), S = this.S; if (!this.thread) { this.thread = new THREE.Group(); this.world.add(this.thread); this.tkey = ''; }
    const taut = S.sag.x < .2 ? Math.sin(this.time * 70) * .006 * (calm ? 0 : 1) : 0, key = [s.ring, s.hook, s.cleat, s.sack, this.whip | 0, this.plug.position.z.toFixed(3), this.plug.position.x.toFixed(2), this.sack.position.y.toFixed(3), S.sag.x.toFixed(3), S.swing.x.toFixed(3), taut.toFixed(3)].join(); if (key === this.tkey) return; this.tkey = key;
    this.thread.children.forEach(o => /** @type {THREE.Mesh} */ (o).geometry.dispose()); this.thread.clear(); if (s.done) return;
    /** @param {THREE.Vector3} a @param {THREE.Vector3} b @param {number} sag */
    const line = (a, b, sag) => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, p = a.clone().lerp(b, t); p.y -= Math.sin(Math.PI * t) * (sag * a.distanceTo(b) * .2 - (i % 2 ? taut : -taut)); pts.push(p); } this.thread.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 42, .026, 7), threadMat)); };
    const knot = (/** @type {THREE.Vector3} */ p) => { const o = mesh(new THREE.TorusKnotGeometry(.055, .022, 40, 6), threadMat); o.position.copy(p); this.thread.add(o); }, pile = (/** @type {THREE.Vector3} */ p) => { for (let i = 0; i < 4; i++) { const o = mesh(new THREE.TorusGeometry(.2 + i * .03, .024, 7, 36), threadMat); o.rotation.x = 1.571; o.rotation.y = .1 * Math.sin(i * 2); o.position.copy(p).add(V(0, i * .035, 0)); this.thread.add(o); } };
    const R = this.ringPos(), C = CLEAT.clone().add(V(0, .24, .06)), H = HOOK, end = V(HOOK.x + S.swing.x * .5, .15 + (this.whip ? 1.4 : 0), HOOK.z);
    if (s.ring) knot(R); if (s.cleat) knot(C);
    if (s.ring && s.hook) line(R, H, S.sag.x); else if (s.ring && s.cleat) line(R, C, S.sag.x); else if (s.ring && !s.hook) { const f = V(R.x + .15, -2.28, R.z + .5); line(R, f, 0); pile(f); }
    if (s.hook) { if (s.sack === 'hung') line(H, this.sack.position.clone(), 0); else if (s.cleat) line(H, C, S.sag.x * .4); else { line(H, end, 0); knot(end); } if (!s.ring) { const f = V(H.x - .5, -2.28, H.z + .2); line(H, f, .1); pile(f); } }
    else if (s.cleat && !s.ring) pile(CLEAT.clone().add(V(-.6, -.08, .3)));
  }

  // ---------- one move ----------
  /** @param {Fx} fx @param {Item} it @param {Spot} spot @param {State} next */
  async play(fx, it, spot, next) {
    const to = this.at(spot), S = this.S; this.focus.copy(to); this.focusT = 1; this.reachT = 1; this.lookTo = to;
    const o = this.held = item(it), from = this.guy.position.clone().add(V(this.guy.position.x < 0 ? .75 : -.75, 1.35, -.5)); this.hand.add(o); o.scale.setScalar(.75); sound('move');
    const tilt = it === 'torch' ? V(.1, this.guy.position.x < 0 ? -.5 : .5, 0) : V(.2, -.3, it === 'wrench' ? .5 : 0); const arc = V(0, .5, .9), off = it === 'torch' ? V(0, 0, .16) : it === 'wrench' ? V(.12, .1, .3) : it === 'water' ? V(-.25, .7, .05) : V(0, 0, .12);
    /** @param {THREE.Vector3} a @param {THREE.Vector3} b @param {number} sec */
    const go = (a, b, sec) => this.tween(sec, t => { const k = ease(t); o.position.lerpVectors(a, b, k).addScaledVector(arc, Math.sin(Math.PI * k) * .5); o.rotation.set(tilt.x, tilt.y, tilt.z + (1 - k) * .4); });
    const hit = spot === 'sack' ? this.sack.position.clone().add(V(0, -.05, .14)) : spot === 'chip' ? BENCH.clone().add(V(0, .24, .12)) : to; // where water lands
    const dest = (it === 'water' ? hit : to).clone().add(off); await go(from, dest, .5);
    const leave = async () => { await go(dest, from, .35); }, gone = () => { o.visible = false; };
    /** @param {boolean} on @param {boolean} [cold] */
    const flame = (on, cold) => { this.jet = on ? { p: () => o.localToWorld(V(0, 0, 0)), to, cold } : null; sound(on ? 'torch' : 'torchOff'); };
    const pour = async () => { // the flask turns around its mouth, which stays right above the target
      sound('pour'); const mouth = V(0, .38, 0), lip = hit.clone().add(V(0, .5, .03)), fall = .5;
      await this.tween(1.25, t => {
        const tip = Math.min(1, t * 5) * Math.min(1, (1 - t) * 6); o.position.copy(dest); o.rotation.z = tilt.z - tip * 2.1; const m = o.localToWorld(mouth.clone()); o.position.addScaledVector(lip.clone().sub(m), tip); if (tip < .75) return;
        for (let i = 0; i < 4; i++) this.dust.emit({ p: [lip.x + (Math.random() - .5) * .05, lip.y, lip.z + (Math.random() - .5) * .05], v: [0, -1 - Math.random() * .2, 0], g: 7, drag: 0, life: .26, s0: .085, s1: .06, c: [.45, .8, 1], a: .85 });
        if (t > .35) for (let i = 0; i < 2; i++) this.dust.emit({ p: [hit.x + (Math.random() - .5) * .12, lip.y - fall + .03, hit.z + .05], v: [(Math.random() - .5) * 1.3, .5 + Math.random() * .7, Math.random() * .7], g: 6, life: .7, s0: .05, s1: .03, c: [.6, .88, 1], a: .8 });
      }); };
    // Warm fluid running through a vein: out of the clot to the spot, or from the rock to the spot.
    /** @param {Spot} v @param {boolean} out @param {number} sec */
    const flow = (v, out, sec) => this.tween(sec, t => { const { c, u: at } = this.vein[v]; for (let i = 0; i < 4; i++) { const u = clamp(out ? 1 - (1 - at + .12) * Math.min(1, t * 1.3) * Math.random() : at * (.35 + .65 * Math.random()), 0, 1), p = c.getPointAt(u), d = c.getTangentAt(u).multiplyScalar(out ? -1.1 : 1.1); this.fire.emit({ p: [p.x + (Math.random() - .5) * .2, p.y + (Math.random() - .5) * .2, p.z + .24], v: [d.x, d.y, d.z], life: .45, drag: 0, s0: .2, s1: .1, c: [1, .5, .16], a: .6 }); } });
    /** @type {Animate} */
    const torchAt = async (sec, f) => { flame(true); await this.tween(sec, t => { f?.(t); }); flame(false); };
    const puff = (/** @type {THREE.Vector3} */ p, n = 14, /** @type {Triple} */ c = [.75, .7, .8], v = 1) => this.dust.burst(n, p, r => ({ v: [r() * v, r() * v * .6 + .3, r() * v + .4], life: .9 + Math.random() * .6, s0: .1, s1: .5, a: .32, c, drag: 2 }));
    const edge = (n = 40) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 1.95 + Math.random() * .15; this.grit(V(Math.cos(a) * r, Math.sin(a) * r - .1, .05), .5); } };
    /** @param {THREE.Vector3} p @param {number} sec @param {(t: number) => void} f */
    const cold = async (p, sec, f) => { sound('cold'); this.coldLight.position.copy(p).add(V(0, .1, .5)); await this.tween(sec, t => { this.coldLight.intensity = 12 * Math.sin(Math.PI * Math.min(1, t * 1.1)); f?.(t); for (let i = 0; i < 3; i++) this.fire.emit({ p: [p.x + (Math.random() - .5) * .3, p.y + (Math.random() - .3) * .25, p.z + .1], v: [(Math.random() - .5) * .3, .9 + Math.random() * .7, .1], life: .6, s0: .3, s1: .03, c: [.2, .6, 1], a: .55 }); if (Math.random() < .6) this.dust.emit({ p: [p.x, p.y, p.z + .2], v: [(Math.random() - .5) * 1.6, (Math.random() - .5) * 1.6, .5], life: 1.2, s0: .15, s1: .6, a: .14, c: [.8, .95, 1], drag: 1.5 }); }); this.coldLight.intensity = 0; };
    const small = spot === 'chip' || spot === 'scrap', sp = this.sp?.[spot], vein = VEINS.includes(spot), bang = (/** @type {number} */ k) => { this.shake = k; sound(k > .25 ? 'boom' : 'thud'); };

    if (fx === 'tie' || fx === 'hang') { sound('tie'); await this.wait(.15); gone(); this.sync(next); if (S.swing) S.swing.v += 1.6; await this.wait(.5); }
    else if (fx === 'paste') { sound('squish'); await this.tween(.5, t => { o.position.x = dest.x + Math.sin(t * 14) * .14; o.position.y = dest.y + Math.cos(t * 11) * .1; }); this.sync(next); await leave(); }
    else if (fx === 'pour') { await pour(); await leave(); }
    else if (fx === 'soak') { await pour(); this.sync(next); await this.wait(.3); const pull = pulling(/** @type {CellState} */ (next)); bang(pull ? .22 : .08); if (pull) { edge(); S.plug.v += 5; sound('strain'); } gone(); await this.wait(1); }
    else if (fx === 'drop') { if (it === 'water') await pour(); gone(); this.sync(next); await this.wait(.35); bang(.3); puff(V(HOOK.x, -2.2, 1.6), 26); await this.wait(.6); }
    else if (fx === 'dry') { sound('steam'); await torchAt(1.4, () => { if (Math.random() < .7) puff(to, 1, [.9, .95, 1], .8); }); this.sync(next); await leave(); }
    else if (fx.startsWith('cut')) {
      await torchAt(1.1, t => { sp.x.cut = Math.max(sp.x.cut, t); sp.x.glow = 1; o.position.x = dest.x + (t - .5) * .5; o.position.y = dest.y + (t - .5) * .28; }); 
      if (fx === 'cutTwitch') { S.plug.v += 4; sound('strain'); edge(16); this.shake = .1; } if (fx === 'cutLoose') { sound('snap'); bang(.25); edge(50); this.sync(next); }
      const back = leave(); if (fx === 'cutHeal' || fx === 'cutTwitch') { await this.wait(.5); sound('heal'); await this.tween(1.5, t => { sp.x.cut = 1 - ease(t); sp.x.glow = 1 - t; }); } await back; this.sync(next); }
    else if (fx === 'shrink' || fx === 'shrinkFree') {
      const path = (/** @type {number} */ t) => { const a = this.ringPos(), b = /** @type {CellState} */ (this.st).hook ? HOOK : CLEAT; return a.lerp(b, .2 + t * .6).add(V(0, 0, .3)); }; if (/** @type {CellState} */ (this.st).ring) { flame(true); await this.tween(.9, t => { o.position.copy(path(t)); }); flame(false); }
      this.sync(next); if (fx === 'shrink') { sound('strain'); edge(60); this.shake = .2; S.plug.v += 6; } else { this.whip = 1; S.swing.v += 6; sound('whip'); await this.wait(.5); this.whip = 0; } gone(); await this.wait(.9); }
    else if (fx === 'tug') { // the pull test: one root takes the load, the other four stay slack
      const q = S['tight' + /** @type {CellState} */ (this.st).root], held = q.t, rest = S.plug.t; sound('strain'); q.t = 1; S.plug.t = rest + .16; await this.tween(1.7, t => { o.rotation.z = tilt.z + Math.min(1, t * 4) * .5 + Math.sin(t * 40) * .02; this.shed(/** @type {CellState} */ (this.st).root, 2); }); q.t = held; S.plug.t = rest; await leave(); this.sync(next); }
    else if (fx === 'strain') { sound('strain'); await this.tween(.7, t => { o.rotation.z = tilt.z + Math.sin(t * Math.PI) * .7; if (S.plug) S.plug.x += Math.sin(t * Math.PI) * .004; }); if (this.plug) edge(8); await leave(); }
    else if (fx === 'win') await this.escape(it, o, spot, torchAt, pour, gone, edge);
    // cell tests
    else if (fx === 'chipPut') { sound('squish'); gone(); this.sync(next); puff(to, 4); await this.wait(.4); }
    else if (fx === 'chipHeal' || fx === 'chipCutOpen') { await torchAt(.9, t => { this.chipOpen = t; this.chipGlow = 1; }); if (fx === 'chipHeal') { this.sync({ .../** @type {CellState} */ (next), chip: '' }); this.chipOpen = 1; const b = leave(); await this.wait(.5); sound('heal'); await this.tween(1.4, t => { this.chipOpen = 1 - ease(t); this.chipGlow = 1 - t; }); await b; } else { const b = leave(); await this.tween(1.4, t => { this.chipGlow = 1 - t; }); await b; } this.sync(next); }
    else if (fx === 'chipCrush') { if (it === 'water') await pour(); else await torchAt(.9, t => this.chipLoop.scale.set(1 - t * .35, .85 - t * .25, 1)); sound('snap'); bang(.12); puff(to, 18); gone(); this.sync(next); await this.wait(.7); this.chipLoop.scale.set(1, .85, 1); }
    else if (fx === 'chipSplash') { await pour(); this.sync(next); await leave(); }
    // clot
    else if (fx === 'put' || fx === 'scrapPut') { sound('squish'); gone(); this.sync(next); if (it === 'lump') puff(to, 8, [.8, .95, 1], .6); await this.wait(.45); }
    else if (fx.startsWith('freeze') || fx === 'scrapFreeze') {
      flame(true); await this.wait(.5); flame(false); const b = leave(), k = small ? 'scrapFrost' : spot === 'clot' ? 'frost' : 'fr' + spot; await cold(this.at(spot), 1.7, t => { S[k].t = 1; if (t > .3) S[k].x = Math.max(S[k].x, (t - .3) / .7); }); await b; const thaw = fx === 'freezeThaw' || fx === 'freezeVein' || fx === 'freezeDry'; if (thaw) { await this.wait(.5); if (fx !== 'freezeDry') sound('heal'); } if (fx === 'freezeSupply') await flow(spot, false, 1); if (fx === 'freezeVein') await flow(spot, true, .7); if (thaw) S[k].stiff = 5; this.sync(next); if (!thaw) sound('ice'); if (fx === 'freezeVein') await flow(spot, true, 1.2); else await this.wait(thaw ? 1.3 : .6); S[k].stiff = 12; }
    else if (fx.startsWith('drink') || fx === 'scrapDrink') { sound('drink'); gone(); if (fx === 'drinkClot') { this.place('clot', 'moss'); S.size.t = .84; await this.wait(1.4); S.size.t = 1; sound('heal'); await this.wait(1); this.placed.clot && discard(this.placed.clot.o); delete this.placed.clot; this.sync(next); } else if (small) { this.sync(next); await this.wait(1.6); } else { this.sync(next); const q = S['flat' + spot]; q.t = 1; await this.wait(1.3); if (fx === 'drinkVein') { sound('heal'); await flow(spot, true, .7); q.t = 0; await flow(spot, true, 1); } else if (fx === 'drinkSupply') await flow(spot, false, 1.2); else await this.wait(.4); this.sync(next); } }
    else if (fx === 'shrivel') { sound('drink'); gone(); this.place('clot', 'moss'); this.placed.clot.big = 1.4; await this.tween(2.2, t => { S.size.t = 1 - ease(t) * .72; }); sound('wind'); this.wind = 1; await this.wait(.5); await this.walkOut(); }
    else if (fx === 'shatter' || fx === 'boom' || fx === 'scrapPop') { await this.knock(o, dest); const b = leave(); await this.tween(1.5, t => { const c = this.placed[spot]; if (c) c.o.position.x = this.at(spot).x + Math.sin(t * 90) * .05 * t; }); await b; const c = this.placed[spot]; if (c) { discard(c.o); delete this.placed[spot]; } bang(small ? .15 : .45); this.fire.burst(small ? 14 : 50, to, r => ({ v: [r() * 4, r() * 4, 2 + r() * 2], life: .5, s0: .16, s1: .02, c: [1, .55, .25] })); puff(to, 20, [.8, .45, .35], 2.4); if (fx === 'shatter') await this.shatter(); else { if (spot === 'clot') { S.ripple.x = .16; S.size.v += 2; } else if (small) S.scrapSize.v -= 9; this.sync(next); await this.wait(1); } }
    else if (fx === 'crack' || fx === 'scrapCrack') { await this.knock(o, dest); sound('ice'); this.dust.burst(24, to, r => ({ v: [r() * 2, r() * 2, 1.5], g: 6, life: .8, s0: .07, s1: .04, c: [.85, .97, 1], a: .9 })); this.sync(next); await leave(); }
    else if (fx === 'take') { o.visible = false; sound('tie'); this.sync(next); o.visible = true; await leave(); }
    else if (fx === 'thaw' || fx === 'thawVein') { sound('steam'); await torchAt(1.3, () => { if (Math.random() < .6) puff(to, 1, [.85, .95, 1], .8); if (fx === 'thaw' || !/** @type {ClotState} */ (next).frozen) S.frost.t = 0; if (vein) S['fr' + spot].t = 0; }); this.sync(next); await leave(); }
    // small, honest reactions to everything else
    else if (['scrape', 'hit', 'thud', 'chipHit', 'scrapHit'].includes(fx)) { await this.knock(o, dest); if (fx === 'thud') S.ripple.x = .05; if (fx === 'scrapHit') S.scrapSize.v -= 4; if (fx === 'scrape') this.fire.burst(16, to, r => ({ v: [r() * 2, r() * 2, 1.4], life: .3, s0: .05, s1: .01, c: [1, .8, .5] })); this.sync(next); await leave(); }
    else if (['scorch', 'scorchClot', 'scrapScorch'].includes(fx)) { await torchAt(.8); if (fx !== 'scorch') { sound('steam'); puff(to, 8, [.9, .7, .75], .8); if (S.ripple) S.ripple.x = .03; } this.sync(next); await leave(); }
    else if (fx === 'touch') { await this.wait(.3); await leave(); this.sync(next); }
    else throw Error('no animation for ' + fx);
    discard(o); this.held = null; this.focusT = 0; this.reachT = 0; this.lookTo = null;
  }
  // Bits of stone that crack off and drop: small, dark and quick, so they never read as bubbles.
  /** @param {THREE.Vector3} p */
  grit(p, push = .2) { const k = .5 + Math.random() * .4; this.dust.emit({ p: [p.x, p.y, p.z], v: [(Math.random() - .5) * push, -.2 - Math.random() * push, Math.random() * push], g: 6, drag: .1, life: .7 + Math.random() * .5, s0: .03 + Math.random() * .025, s1: .025, a: .9, c: [.62 * k, .56 * k, .46 * k] }); }
  /** @param {Root} k @param {number} n */
  shed(k, n) { const c = this.sp[k], a = c.P(1.35, .3), b = c.P(2.5, .2); for (let i = 0; i < n; i++) this.grit(a.clone().lerp(b, Math.random()).add(V(0, -.08, .1))); }
  /** @param {THREE.Object3D} o @param {THREE.Vector3} d */
  async knock(o, d) { const z = o.rotation.z; await this.tween(.32, t => { o.rotation.z = z + (t < .55 ? t * 1.6 : (1 - t) * 1.9 - .4); o.position.z = d.z + (t < .55 ? t * .7 : (1 - t) * .8 - .16); }); sound('thud'); this.shake = Math.max(this.shake, .06); }
  /** @param {Item} it @param {THREE.Object3D} o @param {Spot} spot @param {Animate} torchAt @param {() => Promise<void>} pour @param {() => void} gone @param {(n?: number) => void} edge */
  async escape(it, o, spot, torchAt, pour, gone, edge) {
    if (it === 'water') await pour(); else await torchAt(.9, t => { const sp = this.sp[spot]; if (sp) { sp.x.cut = t; sp.x.glow = 1; } });
    gone(); sound('snap'); await this.tween(.18, t => { this.torn = t; }); for (const q of Object.values(this.sp)) this.plug.attach(q.halves[1]), this.plug.attach(q.ends[1]), q.x.paste && this.plug.attach(q.paste); this.shake = .6; sound('boom'); edge(120); this.S.plug.stiff = 0; this.S.plug.v = 0; this.st = { .../** @type {CellState} */ (this.st), done: 'plug' }; const a = this.plug.position.clone(), sy = this.sack.position.y; this.back.intensity = 60; this.wind = 1;
    await this.tween(1.15, t => { const k = t * t; this.plugFree = true; this.plug.position.set(a.x + k * .5, a.y - 1.45 * k * k, a.z + 2.5 * ease(t)); this.plug.rotation.x = -1.25 * k; this.sack.position.y = THREE.MathUtils.lerp(sy, -1.33, Math.min(1, k * 2)); });
    this.shake = .7; sound('boom'); this.dust.burst(70, V(.4, -2, 2.2), r => ({ v: [r() * 3, .5 + r() * .5, r() * 2], life: 1.8, s0: .3, s1: 1.2, a: .28, c: [.75, .68, .82], drag: 1.8 })); await this.wait(.9); await this.walkOut();
  }
  async shatter() {
    this.st = { .../** @type {ClotState} */ (this.st), done: 'shatter' }; this.clot.visible = false; this.inner.intensity = 0; sound('ice'); sound('boom'); this.shake = .9; this.wind = 1; const n = 300, g = rough(new THREE.IcosahedronGeometry(.17, 0), 1.1, 5, 2), m = new THREE.MeshPhysicalMaterial({ color: '#8fd4ff', roughness: .06, clearcoat: 1, emissive: '#1b5f92', emissiveIntensity: .55, flatShading: true, transparent: true, opacity: .82 }), im = new THREE.InstancedMesh(g, m, n), q = new THREE.Object3D(), /** @type {{ p: THREE.Vector3, v: THREE.Vector3, r: THREE.Vector3, w: number, s: THREE.Vector3 }[]} */ b = []; im.castShadow = true; im.frustumCulled = false;
    for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.4, r = Math.sqrt(1 - y * y), k = .5 + Math.random() * .5, p = V(Math.cos(a) * r * 1.9 * k, y * 1.8 * k - .1, Math.sin(a) * r * 1.4 * k - .3); b.push({ p, v: p.clone().multiplyScalar(1.5 + Math.random() * 1.6).add(V(0, 1.2, 2 + Math.random() * 2)), r: V(Math.random() * 6, Math.random() * 6, 0), w: (Math.random() - .5) * 14, s: V(.35 + Math.random() * 1.5, .3 + Math.random() * 1.1, .15 + Math.random() * .5) }); }
    this.world.add(im); this.dust.burst(90, V(0, 0, 1), r => ({ v: [r() * 4, r() * 4, 2 + r() * 2], life: 1.8, s0: .5, s1: 1.8, a: .09, c: [.7, .9, 1], drag: 1.6 })); this.back.intensity = 50; let last = 0;
    await this.tween(2, t => { const dt = Math.min(.05, (t - last) * 2); last = t; b.forEach((e, i) => { e.v.y -= 9 * dt; e.p.addScaledVector(e.v, dt); if (e.p.y < -2.25) { e.p.y = -2.25; e.v.multiplyScalar(.4); e.v.y *= -.5; e.w *= .5; } e.r.x += e.w * dt; q.position.copy(e.p); q.rotation.set(e.r.x, e.r.y, 0); q.scale.copy(e.s); q.updateMatrix(); im.setMatrixAt(i, q.matrix); }); im.instanceMatrix.needsUpdate = true; }); await this.walkOut();
  }
  async walkOut() { this.focusT = 0; await this.tween(2.4, t => { this.dolly = calm ? 0 : ease(t); this.grade.uniforms.dark.value = Math.max(0, t * 1.6 - .6); }); }

  // ---------- every frame ----------
  /** @param {number} w @param {number} h @param {number} pad */
  resize(w, h, pad, top = 0) { // pad and top are the strips that the page covers at the bottom and top
    this.w = w; this.h = h; this.pad = pad; this.top = top; this.r.setPixelRatio(this.ratio); this.r.setSize(w, h, false); this.comp.setPixelRatio(this.ratio); this.comp.setSize(w, h); const c = this.cam; c.aspect = w / h; const view = h - pad - top, need = Math.max(3.1 / Math.tan(c.fov * Math.PI / 360) * h / view, (c.aspect > 1 ? 5.4 : 4.3) / (Math.tan(c.fov * Math.PI / 360) * c.aspect)); this.dist = clamp(need, 8.6, 21); c.setViewOffset(w, h, 0, (pad - top) * .5, w, h); c.updateProjectionMatrix(); this.fire.mat.uniforms.k.value = this.dust.mat.uniforms.k.value = h * this.ratio / (2 * Math.tan(c.fov * Math.PI / 360));
  }
  /** @param {Spot} k */
  screen(k) { const v = this.at(k).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h]; }
  /** @param {number} raw */
  frame(raw) {
    const dt = this.freeze ? 0 : Math.min(raw, .05); this.time += dt; // freeze and skip are for tools/look.js
    const T = this.time, S = this.S, s = this.st; if (!s) return;
    this.frames++; if (raw < .2 && !this.freeze) this.slow += raw > .026 ? 1 : 0; if (this.frames >= 90) { if (this.slow > 60 && this.ratio > .7) { this.ratio = Math.max(.7, this.ratio * .78); if (this.ratio < .95) this.key.shadow.radius = 2; this.resize(this.w, this.h, this.pad, this.top); } this.frames = this.slow = 0; }
    for (const q of Object.values(S)) { const n = 2; for (let i = 0; i < n; i++) { q.v += (q.stiff * (q.t - q.x) - q.damp * q.v) * dt / n; q.x += q.v * dt / n; } }
    for (const t of [...this.tweens]) { t.t += dt; const k = Math.min(1, t.t / t.sec); t.f(k); if (k >= 1) { this.tweens.splice(this.tweens.indexOf(t), 1); t.done(); } }
    const br = Math.sin(T * 1.25); this.glowMat.emissiveIntensity = .8 + br * .25;
    if (s.ch === 'cell') {
      if (!this.plugFree) { this.plug.position.set(0, -.1 - S.drop.x * .12, -.75 + S.plug.x + br * .012); this.plug.scale.setScalar(1 + br * .004); if (!s.done) { this.sack.position.set(HOOK.x + S.swing.x * .12, S.sackY.x, HOOK.z); this.sack.rotation.z = S.swing.x * .1; } }
      const wc = clamp(S.wet.x, 0, 1); this.sack.userData.mat.color.set('#efeadd').lerp(new THREE.Color('#2f3a40'), wc); this.sack.userData.mat.roughness = .95 - wc * .72;
      for (const q of Object.values(this.sp)) { const c = q.x; q.p = (q.p ?? c.paste) + (c.paste - (q.p ?? c.paste)) * Math.min(1, dt * 7); q.paste.visible = q.p > .02 && c.cut < .5; q.paste.scale.setScalar(q.p); if (c.glow > 0 && c.cut === 1 && !this.jet) c.glow = Math.max(0, c.glow - dt * .5); q.e.emissiveIntensity = c.glow * 3; }
      this.drawRoots(); if (taut(s) && !s.done && Math.random() < .35) this.shed(s.root, 1);
      const ch = S.chipSplit.x; this.half[0].position.set(-ch * .16, -ch * .05, 0); this.half[0].rotation.z = ch * .5; this.half[1].position.set(ch * .16, -ch * .05, 0); this.half[1].rotation.z = -ch * .5; this.chipCut.visible = this.chipOpen > .02; this.chipCut.scale.set(this.chipOpen || .01, this.chipOpen || .01, 1); this.chipCut.userData.e.emissiveIntensity = (this.chipGlow || 0) * 5; this.drawThread();
    } else {
      const beat = Math.sin(T * Math.PI / 2) * S.beat.x, sz = S.size.x; this.clot.scale.set(sz * (1 + beat * .05) * (sz < .8 ? 1 + (1 - sz) * .4 : 1), sz * (1 + beat * .06), sz * (1 + beat * .05)); this.clot.position.y = -.1 - (1 - sz) * 1.9; const u = this.clotMat.userData.u; u.uTime.value = T; u.uWave.value = S.ripple.x; u.uFrost.value = clamp(S.frost.x, 0, 1); this.clotMat.clearcoatRoughness = .15; if (!s.done) this.inner.intensity = (3.6 + beat * 2.2) * (1 - u.uFrost.value) * (s.starved ? .5 : 1);
      for (const v of VEINS) { this.vein[v].m.color.set(VEIN).lerp(DEAD, clamp(S['flat' + v].x, 0, 1) * .75); const q = this.vein[v], uu = q.m.userData.u, role = s.role[v], fr = clamp(S['fr' + v].x, 0, 1); uu.uTime.value = T; uu.uFrost.value = fr; uu.uWave.value = 0; const flow = S.beat.x * (1 - fr); uu.uSwell.value = -S['flat' + v].x * .13 + (role === 'drain' ? beat * .075 * (1 - S['flat' + v].x) : role === 'supply' ? -beat * .085 * (1 - S['flat' + v].x) : Math.sin(T * 11) * .028 * (.4 + .6 * flow)); }
      this.scrapMat.userData.u.uFrost.value = clamp(S.scrapFrost.x, 0, 1); this.scrapMesh.scale.set(S.scrapSize.x, .75 * S.scrapSize.x, S.scrapSize.x);
      for (const q of Object.values(this.placed)) { q.pop = Math.min(1, q.pop + dt * 5); if (q.what === 'moss') q.grow = Math.min(1, q.grow + dt * .7); const b = q.o.userData.k * ease(q.pop) * (1 + (q.big || .6) * ease(q.grow)); q.o.scale.setScalar(Math.max(.01, b)); if (q.what === 'moss') { const m = q.o.children[0].userData.mat; m.color.set('#b9a86a').lerp(new THREE.Color('#4fae4a'), q.grow); } if (q.what === 'clay' && Math.random() < .5) q.o.rotation.z = Math.sin(T * 45) * .03; }
    }
    // traveler
    this.reach += ((this.reachT || 0) - this.reach) * Math.min(1, dt * 7); const side = this.guy.position.x < 0 ? 1 : 0; this.arms.forEach((a, i) => { const act = i === side ? this.reach : this.reach * .25; a.rotation.x = .06 + Math.sin(T * 1.6 + i) * .02 + act * 1.45; a.userData.f.rotation.x = .25 + act * .25; }); this.guy.children[0] && (this.head.position.y = 1.78 + Math.sin(T * 1.6) * .008);
    const aim = this.lookTo || V(Math.sin(T * .27) * .35, .1 + Math.sin(T * .19) * .15, 0); this.gaze = (this.gaze || aim.clone()).lerp(aim, Math.min(1, dt * 4)); const local = this.guy.worldToLocal(this.gaze.clone()).sub(this.head.position); this.head.rotation.set(clamp(Math.atan2(local.y, Math.hypot(local.x, local.z)), -.6, .6), clamp(Math.atan2(-local.x, -local.z), -1, 1), 0, 'YXZ'); this.head.updateWorldMatrix(true, false); const lamp = this.head.localToWorld(V(.2, .16, -.16)); this.key.position.copy(lamp).add(V(this.guy.position.x < 0 ? -.4 : .4, 1.0, 1.6)); this.key.target.position.copy(this.gaze).multiplyScalar(.45); this.cone.position.copy(lamp); this.cone.lookAt(this.gaze);
    // flames and air
    if (this.jet) { const a = this.jet.p(), b = this.jet.to, d = b.clone().sub(a).normalize(); this.torchLight.position.copy(a).lerp(b, .5).add(V(0, 0, .7)); this.torchLight.intensity = 5 + Math.random() * 3; for (let i = 0; i < 5; i++) { const w = .35, v = 2.2 + Math.random(); this.fire.emit({ p: [a.x, a.y, a.z], v: [d.x * v + (Math.random() - .5) * w, d.y * v + (Math.random() - .5) * w, d.z * v], life: .13 + Math.random() * .1, s0: .2, s1: .05, c: i ? [1, .42, .1] : [.4, .65, 1], a: .7 }); } if (Math.random() < .8) this.fire.emit({ p: [a.x, a.y, a.z - .15], v: [(Math.random() - .5) * 3.5, Math.random() * 2.4, 1 + Math.random() * 2], g: 7, life: .7, s0: .055, s1: .02, c: [1, .75, .3], a: 1, drag: .2 }); } else this.torchLight.intensity *= Math.exp(-dt * 9);
    if (Math.random() < dt * 14) this.dust.emit({ p: [(Math.random() - .5) * 9, (Math.random() - .5) * 5, Math.random() * 6], v: [(Math.random() - .5) * .15, .04, .08], life: 6, s0: .022, s1: .022, a: .55, c: [1, .9, .75], drag: 0 });
    if (this.wind) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, r = Math.random() * 1.9; this.dust.emit({ p: [Math.cos(a) * r, Math.sin(a) * r - .1, -.5], v: [Math.cos(a) * .5, Math.sin(a) * .5, 3 + Math.random() * 2], life: 1.1, s0: .02, s1: .03, a: .4, c: [.6, .7, .66], drag: .6 }); }
    this.fire.update(dt); this.dust.update(dt);
    this.focusAmt += (this.focusT - this.focusAmt) * Math.min(1, dt * 2.6); this.shake *= Math.exp(-dt * 5); const f = calm ? 0 : this.focusAmt, q = calm ? 0 : this.shake, c = this.cam, look = V(0, 0, 0).lerp(this.focus, f * .3); c.position.set(Math.sin(T * .21) * (calm ? 0 : .12) + look.x * .55 + (Math.random() - .5) * q * .12, .35 + Math.sin(T * .17) * (calm ? 0 : .07) + look.y * .4 + (Math.random() - .5) * q * .12 - this.dolly * .3, this.dist - f * 1.5 - this.dolly * (this.dist - 1)); c.lookAt(look.x, look.y, -this.dolly * 6);
    this.grade.uniforms.t.value = T % 1; if (!this.skip) this.comp.render(dt);
  }
  /** @param {State} s */
  reset(s) { this.plugFree = false; this.torn = 0; this.wind = 0; this.whip = 0; this.jet = null; this.chipOpen = 0; this.chipGlow = 0; this.gaze = null; this.lookTo = null; this.reachT = 0; this.focusT = 0; this.build(s); }
}
