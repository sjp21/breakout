// Shared building blocks: noise, textures, materials, particles and the item models.
import * as THREE from 'three';
/** @import { Item, LiveParticle, Particle, Triple } from './types.ts' */

const P = new Uint8Array(512); { let s = 7; const a = [...Array(256).keys()]; for (let i = 255; i; i--) { s = (s * 16807) % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
/** @param {number} t */
const fade = t => t * t * (3 - 2 * t);
/** @param {number} a @param {number} b @param {number} t */
const mix = (a, b, t) => a + (b - a) * t;
/** @param {number} x @param {number} y @param {number} z */
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
  /** @param {number} i @param {number} j @param {number} k */
  const h = (i, j, k) => P[P[P[(X + i) & 255] + ((Y + j) & 255)] + ((Z + k) & 255)] / 127.5 - 1;
  return mix(mix(mix(h(0,0,0), h(1,0,0), u), mix(h(0,1,0), h(1,1,0), u), v), mix(mix(h(0,0,1), h(1,0,1), u), mix(h(0,1,1), h(1,1,1), u), v), w);
}
/** @param {number} x @param {number} y @param {number} z */
export const fbm = (x, y, z, o = 4) => { let a = .5, s = 0; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= .5; } return s; };

// Fine relief and shine, generated from noise.
function reliefTextures() {
  const n = 256, H = new Float32Array(n * n), nd = new Uint8Array(n * n * 4), rd = new Uint8Array(n * n * 4);
  /** @param {number} x @param {number} y */
  const tile = (x, y) => { const a = x / n * 6.2832, b = y / n * 6.2832; return fbm(Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2 + Math.cos(b) * 2.2, Math.sin(b) * 2.2, 5); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = tile(x, y);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4, h = H[y * n + x], dx = H[y * n + (x + 1) % n] - h, dy = H[((y + 1) % n) * n + x] - h;
    nd[i] = 128 - dx * 900; nd[i + 1] = 128 - dy * 900; nd[i + 2] = 255; nd[i + 3] = 255;
    rd[i] = rd[i + 1] = rd[i + 2] = Math.max(0, Math.min(255, 165 + h * 260)); rd[i + 3] = 255;
  }
  return [nd, rd].map(d => { const t = new THREE.DataTexture(new Uint8Array(d), n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; });
}
const [reliefN, reliefR] = reliefTextures();
/** @param {number} rx @param {number} ry */
export const relief = (rx, ry) => { const f = (/** @type {THREE.Texture} */ t) => { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }; return { normalMap: f(reliefN), roughnessMap: f(reliefR) }; };

// Living tissue: light seems to glow through thin edges (a cheap subsurface-scattering look).
/** @param {{ color: string, rim: string, core?: string, rimPow?: number, rimAmt?: number } & THREE.MeshPhysicalMaterialParameters} look */
export function tissue({ color, rim, core = '#000000', rimPow = 2.4, rimAmt = .5, ...rest }) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .6, clearcoat: .35, clearcoatRoughness: .4, ...rest });
  const u = m.userData.u = { uRim: { value: new THREE.Color(rim) }, uCore: { value: new THREE.Color(core) }, uPow: { value: rimPow }, uAmt: { value: rimAmt }, uFrost: { value: 0 }, uSwell: { value: 0 }, uTime: { value: 0 }, uWave: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'uniform float uSwell,uTime,uWave;varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj=position;transformed+=normal*(uSwell+uWave*sin(position.x*7.+position.y*7.-uTime*16.));');
    s.fragmentShader = 'uniform vec3 uRim,uCore;uniform float uPow,uAmt,uFrost;varying vec3 vObj;float hsh(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}float cell(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 o=vec3(x,y,z),c=o+vec3(hsh(i+o),hsh(i+o+3.1),hsh(i+o+7.7))-f;float d=dot(c,c);if(d<a){b=a;a=d;}else if(d<b)b=d;}return sqrt(b)-sqrt(a);}\n' +
      s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat crk=uFrost>.01?1.-smoothstep(0.,.07,cell(vObj*2.6)):0.;diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.13,.36,.6),vec3(.8,.94,1.),crk),uFrost);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12+crk*.6,uFrost);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr=clamp(1.-abs(dot(normalize(vViewPosition),normal)),.0001,.9999);totalEmissiveRadiance+=mix(uRim*pow(fr,uPow)*uAmt+uCore*pow(1.-fr,2.),vec3(.12,.32,.5)*pow(fr,1.6),uFrost);');
  };
  return m;
}

// Particles: one pool for sparks and glows, one for dust, water and steam.
export class Particles {
  /** @param {number} n @param {boolean} additive */
  constructor(n, additive) {
    this.n = n; this.i = 0;
    /** @type {LiveParticle[]} */ this.live = []; for (let k = 0; k < n; k++) this.live.push(/** @type {LiveParticle} */ ({ t: 1, life: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('size', new THREE.BufferAttribute(this.s, 1));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { k: { value: 600 } },
      vertexShader: 'attribute vec4 col;attribute float size;varying vec4 v;uniform float k;void main(){v=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=size*k/-m.z;}',
      fragmentShader: 'varying vec4 v;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(v.rgb,v.a*a*a);}' });
    this.obj = new THREE.Points(g, this.mat); this.obj.frustumCulled = false;
  }
  /** @param {Particle} o */
  emit(o) { const q = this.live[this.i]; this.i = (this.i + 1) % this.n; Object.assign(q, { t: 0, life: 1, g: 0, drag: .5, s0: .06, s1: .02, a: 1, c: [1, 1, 1], v: [0, 0, 0] }, o); q.p = [...o.p]; q.v = [...(o.v || [0, 0, 0])]; }
  /** @param {number} n @param {THREE.Vector3} p @param {(r: () => number, i: number) => Omit<Particle, 'p'>} f */
  burst(n, p, f) { for (let i = 0; i < n; i++) { const r = () => Math.random() * 2 - 1; this.emit({ p: [p.x + r() * .08, p.y + r() * .08, p.z + r() * .08], ...f(r, i) }); } }
  /** @param {number} dt */
  update(dt) {
    for (let i = 0; i < this.n; i++) { const q = this.live[i];
      if (q.t >= q.life) { this.s[i] = 0; continue; }
      q.t += dt; const k = Math.min(1, q.t / q.life), d = Math.exp(-q.drag * dt);
      for (let j = 0; j < 3; j++) { q.v[j] *= d; q.p[j] += q.v[j] * dt; this.p[i * 3 + j] = q.p[j]; this.c[i * 4 + j] = q.c[j]; }
      q.v[1] -= q.g * dt; if (q.p[1] < -2.35 && q.g > 0) { q.p[1] = -2.35; q.v[1] *= -.2; q.v[0] *= .5; q.v[2] *= .5; }
      this.c[i * 4 + 3] = q.a * Math.sin(Math.PI * Math.min(1, k * .85 + .15)); this.s[i] = q.s0 + (q.s1 - q.s0) * k; }
    for (const a of ['position', 'col', 'size']) this.g.attributes[a].needsUpdate = true;
  }
}

/** @param {THREE.MeshStandardMaterialParameters} o */
const std = o => new THREE.MeshStandardMaterial(o);
/** @template {THREE.BufferGeometry} G @template {THREE.Material} M @param {G} g @param {M} m */
export const mesh = (g, m, sh = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sh; o.receiveShadow = sh; return o; };
/** @template {THREE.BufferGeometry} G @param {G} geo @param {number} amt @param {number} f @returns {G} */
export function rough(geo, amt, f, seed = 0) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + fbm(x * f + seed, y * f, z * f, 3) * amt; p.setXYZ(i, x * k, y * k, z * k); } geo.computeVertexNormals(); return geo; }
const steel = std({ color: '#aeb9bd', metalness: .9, roughness: .32 }), orange = std({ color: '#ff6a1f', metalness: .1, roughness: .45 }), black = std({ color: '#1a1e22', roughness: .7 });
export const threadMat = std({ color: '#f3e3c2', roughness: .5, emissive: '#5a4326', emissiveIntensity: .35 });

export function pebbles(scale = 1) {
  const g = new THREE.Group(), m = std({ color: '#efeadd', roughness: .95 }), geo = rough(new THREE.IcosahedronGeometry(.13, 2), .5, 9), n = 95, im = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y), rr = .4 * (y > 0 ? 1 - y * .45 : 1); o.position.set(Math.cos(a) * r * rr, y * .48 - .5, Math.sin(a) * r * rr); o.rotation.set(i, i * 2, i * 3); o.scale.setScalar(.85 + (i * 37 % 10) / 22); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
  im.castShadow = im.receiveShadow = true; g.add(im);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, pts = [[0, .05], [.2, -.12], [.44, -.5], [.36, -.85], [0, -1.05]].map(([r, y]) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)); g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .014, 6), threadMat)); }
  for (const [r, y] of [[.4, -.3], [.46, -.55], [.37, -.8]]) { const t = mesh(new THREE.TorusGeometry(r, .013, 6, 40), threadMat); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  g.scale.setScalar(scale); g.userData.mat = m; return g;
}
export function moss() {
  const g = new THREE.Group(), n = 420, geo = new THREE.ConeGeometry(.022, .2, 5); geo.translate(0, .1, 0);
  const m = std({ color: '#b9a86a', roughness: .9, emissive: '#2c3a10', emissiveIntensity: .4 }), im = new THREE.InstancedMesh(geo, m, n), o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996, r = Math.sqrt(1 - y * y); d.set(Math.cos(a) * r, y, Math.sin(a) * r); o.position.copy(d).multiplyScalar(.17 + .05 * noise(d.x * 3, d.y * 3, d.z * 3)); d.x += Math.sin(i) * .4; d.y += Math.cos(i * 1.7) * .4; o.quaternion.setFromUnitVectors(up, d.normalize()); o.scale.setScalar(.7 + (i * 13 % 10) / 12); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
  im.castShadow = true; g.add(im, mesh(new THREE.SphereGeometry(.2, 16, 12), m)); g.userData.mat = m; return g;
}
/** @param {Item} name */
export function item(name) {
  const g = new THREE.Group(); let o;
  if (name === 'torch') {
    o = mesh(new THREE.CylinderGeometry(.13, .13, .62, 24), orange); o.position.set(0, -.52, .5); g.add(o);
    const cap = mesh(new THREE.SphereGeometry(.13, 24, 12, 0, 6.3, 0, 1.57), orange); cap.position.set(0, -.21, .5); g.add(cap);
    for (const y of [-.36, -.7]) { const b = mesh(new THREE.TorusGeometry(.131, .013, 8, 32), black); b.rotation.x = 1.571; b.position.set(0, y, .5); g.add(b); }
    o = mesh(new THREE.CylinderGeometry(.05, .06, .16, 16), steel); o.position.set(0, -.06, .5); g.add(o);
    o = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, .5], [0, .1, .42], [0, .07, .22], [0, 0, .04]].map(p => new THREE.Vector3(...p))), 24, .03, 10), steel); g.add(o);
    o = mesh(new THREE.CylinderGeometry(.062, .042, .13, 18), black); o.rotation.x = 1.25; o.position.set(0, .012, .06); g.add(o);
  } else if (name === 'wrench') {
    const s = new THREE.Shape(); s.moveTo(-.07, -.95); s.absarc(0, -.95, .07, Math.PI, 0); s.lineTo(.06, -.2); s.quadraticCurveTo(.2, -.14, .2, .04); s.lineTo(.1, .16); s.lineTo(.07, -.02); s.lineTo(-.07, -.02); s.lineTo(-.1, .16); s.lineTo(-.2, .04); s.quadraticCurveTo(-.2, -.14, -.06, -.2); s.closePath();
    o = mesh(new THREE.ExtrudeGeometry(s, { depth: .06, bevelSize: .015, bevelThickness: .015, bevelSegments: 2 }), steel); o.position.z = -.03; g.add(o);
    const grip = mesh(new THREE.CapsuleGeometry(.085, .36, 6, 14), orange); grip.position.y = -.72; grip.scale.z = .6; g.add(grip);
  } else if (name === 'water') {
    const glass = new THREE.MeshPhysicalMaterial({ color: '#bfe9ff', roughness: .08, transparent: true, opacity: .35, clearcoat: 1 }), pr = [[0, -.4], [.22, -.4], [.25, -.3], [.25, .02], [.1, .2], [.09, .34]].map(p => new THREE.Vector2(...p));
    const w = mesh(new THREE.CylinderGeometry(.22, .22, .34, 24), std({ color: '#2f9fe0', roughness: .1, emissive: '#0b4f7a', emissiveIntensity: .6 })); w.position.y = -.2; g.add(w, mesh(new THREE.LatheGeometry(pr, 28), glass, false)); o = mesh(new THREE.CylinderGeometry(.1, .1, .1, 18), orange); o.position.y = .38; g.add(o);
  } else if (name === 'paste') {
    o = mesh(new THREE.CylinderGeometry(.28, .26, .2, 32), steel); g.add(o); o = mesh(rough(new THREE.SphereGeometry(.24, 24, 16), .35, 5), std({ color: '#7d8588', roughness: .85 })); o.scale.y = .5; o.position.y = .11; g.add(o);
  } else if (name === 'thread') {
    for (let i = 0; i < 9; i++) { o = mesh(new THREE.TorusGeometry(.27 + Math.sin(i * 2.1) * .03, .022, 8, 48), threadMat); o.rotation.set(1.5 + Math.sin(i * 1.7) * .12, Math.cos(i * 2.3) * .12, 0); o.position.y = (i - 4) * .03; g.add(o); }
  } else if (name === 'sack') { o = pebbles(.8); o.position.y = .42; g.add(o);
  } else if (name === 'lump') {
    g.add(mesh(rough(new THREE.IcosahedronGeometry(.24, 1), .7, 4, 3), std({ color: '#14161c', roughness: .35, metalness: .3, flatShading: true })));
    const f = new THREE.InstancedMesh(new THREE.OctahedronGeometry(.018), std({ color: '#dff6ff', emissive: '#6fd0ff', emissiveIntensity: .8 }), 46), q = new THREE.Object3D(); for (let i = 0; i < 46; i++) { const y = 1 - 2 * (i + .5) / 46, a = i * 2.4, r = Math.sqrt(1 - y * y); q.position.set(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(.235); q.updateMatrix(); f.setMatrixAt(i, q.matrix); } g.add(f);
  } else if (name === 'clay') { g.add(mesh(rough(new THREE.SphereGeometry(.24, 32, 24), .5, 3.2, 8), std({ color: '#b5432a', roughness: .7 })));
  } else if (name === 'moss') g.add(moss());
  return g;
}

// The tray pictures are photographs of the real models.
/** @param {THREE.WebGLRenderer} renderer @param {THREE.Texture} env @param {Item[]} names */
export function thumbnails(renderer, env, names) {
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 20), out = /** @type {Record<Item, string>} */ ({}), px = 176; sc.environment = env; sc.environmentIntensity = .9;
  const k = new THREE.DirectionalLight('#fff1dd', 3.2); k.position.set(-2, 3, 4); const r = new THREE.DirectionalLight('#8fd8ff', 2.4); r.position.set(3, 1, -3); sc.add(k, r); cam.position.set(0, 0, 5);
  renderer.setPixelRatio(1); renderer.setSize(px, px, false); renderer.setClearColor(0, 0);
  for (const n of names) {
    const o = item(n); o.rotation.set(n === 'thread' ? -.7 : .28, n === 'torch' ? -.9 : -.45, n === 'wrench' ? -.6 : 0); sc.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()); o.position.sub(c); cam.position.z = Math.max(z.x, z.y) * 2.25; cam.updateProjectionMatrix();
    renderer.render(sc, cam); const cv = document.createElement('canvas'); cv.width = cv.height = px; /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d')).drawImage(renderer.domElement, 0, 0); out[n] = cv.toDataURL(); sc.remove(o);
  }
  return out;
}
