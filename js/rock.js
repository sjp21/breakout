// What things in the caves are made of: stone, and living tissue.
import * as THREE from 'three';
import { BENCH } from './places.js';
import { fbm, mesh, rough } from './shape.js';

const SIZE = 256;

/** @param {Uint8Array<ArrayBuffer>} pixels */
function repeating(pixels) {
	const t = new THREE.DataTexture(pixels, SIZE, SIZE);
	t.wrapS = t.wrapT = THREE.RepeatWrapping;
	t.magFilter = THREE.LinearFilter;
	t.minFilter = THREE.LinearMipmapLinearFilter;
	t.generateMipmaps = true;
	t.anisotropy = 4;
	t.needsUpdate = true;
	return t;
}

/** Fine bumps and shine, made from noise that repeats without a seam. */
function grain() {
	const height = new Float32Array(SIZE * SIZE);
	const bumps = new Uint8Array(SIZE * SIZE * 4);
	const shine = new Uint8Array(SIZE * SIZE * 4);
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const a = (x / SIZE) * 6.2832;
			const b = (y / SIZE) * 6.2832;
			const around = Math.sin(a) * 2.2 + Math.cos(b) * 2.2;
			height[y * SIZE + x] = fbm(Math.cos(a) * 2.2 + 9, around, Math.sin(b) * 2.2, 5);
		}
	}
	for (let y = 0; y < SIZE; y++) {
		for (let x = 0; x < SIZE; x++) {
			const i = (y * SIZE + x) * 4;
			const h = height[y * SIZE + x];
			const right = height[y * SIZE + ((x + 1) % SIZE)] - h;
			const down = height[((y + 1) % SIZE) * SIZE + x] - h;
			const rough = Math.max(0, Math.min(255, 165 + h * 260));
			bumps.set([128 - right * 900, 128 - down * 900, 255, 255], i);
			shine.set([rough, rough, rough, 255], i);
		}
	}
	return { bumps: repeating(bumps), shine: repeating(shine) };
}
const { bumps, shine } = grain();

/** The surface maps of a material, repeated to fit its shape. @param {number} across @param {number} along */
export function relief(across, along) {
	/** @param {THREE.Texture} texture */
	const repeated = (texture) => {
		const t = texture.clone();
		t.repeat.set(across, along);
		t.needsUpdate = true;
		return t;
	};
	return { normalMap: repeated(bumps), roughnessMap: repeated(shine) };
}

/** Stone that hangs from the ceiling. @param {number} length @param {THREE.Material} stone */
export function dripstone(length, stone, seed = 0) {
	const o = mesh(rough(new THREE.ConeGeometry(0.15 + length * 0.08, length, 9, 5), 0.3, 3, seed), stone);
	o.rotation.x = Math.PI;
	return o;
}

/** The stone that test pieces lie on. @param {string} color */
export function plinth(color) {
	const stone = new THREE.MeshStandardMaterial({ color, roughness: 1, ...relief(2, 1) });
	const o = mesh(rough(new THREE.CylinderGeometry(0.42, 0.62, 0.55, 26, 6), 0.28, 2.4, 4), stone);
	o.position.set(BENCH.x, -2.15, BENCH.z);
	return o;
}

const TISSUE_VERTEX = `uniform float uSwell,uTime,uWave;varying vec3 vObj;
`;
const TISSUE_MOVE = `#include <begin_vertex>
vObj=position;
transformed+=normal*(uSwell+uWave*sin(position.x*7.+position.y*7.-uTime*16.));`;
const TISSUE_FRAGMENT = `uniform vec3 uRim,uCore;uniform float uPow,uAmt,uFrost;varying vec3 vObj;
float hsh(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5);}
float cell(vec3 p){
  vec3 i=floor(p),f=fract(p);float a=9.,b=9.;
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){
    vec3 o=vec3(x,y,z),c=o+vec3(hsh(i+o),hsh(i+o+3.1),hsh(i+o+7.7))-f;
    float d=dot(c,c);if(d<a){b=a;a=d;}else if(d<b)b=d;
  }
  return sqrt(b)-sqrt(a);
}
`;
const TISSUE_COLOR = `#include <color_fragment>
float crk=uFrost>.01?1.-smoothstep(0.,.07,cell(vObj*2.6)):0.;
diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.13,.36,.6),vec3(.8,.94,1.),crk),uFrost);`;
const TISSUE_ROUGHNESS = `#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor,.12+crk*.6,uFrost);`;
const TISSUE_GLOW = `#include <emissivemap_fragment>
float fr=clamp(1.-abs(dot(normalize(vViewPosition),normal)),.0001,.9999);
totalEmissiveRadiance+=mix(uRim*pow(fr,uPow)*uAmt+uCore*pow(1.-fr,2.),vec3(.12,.32,.5)*pow(fr,1.6),uFrost);`;

/** @typedef {{ time: number, frost?: number, swell?: number, wave?: number }} Condition */

/** Living tissue: light seems to glow through its thin edges. It can swell, ripple and freeze. */
export class Tissue extends THREE.MeshPhysicalMaterial {
	/** @param {{ rim: string, core?: string, rimPower?: number, rimAmount?: number } & THREE.MeshPhysicalMaterialParameters} look */
	constructor({ rim, core = '#000000', rimPower = 2.4, rimAmount = 0.5, ...rest }) {
		super({ roughness: 0.6, clearcoat: 0.35, clearcoatRoughness: 0.4, ...rest });
		this.living = {
			uRim: { value: new THREE.Color(rim) },
			uCore: { value: new THREE.Color(core) },
			uPow: { value: rimPower },
			uAmt: { value: rimAmount },
			uFrost: { value: 0 },
			uSwell: { value: 0 },
			uTime: { value: 0 },
			uWave: { value: 0 },
		};
	}

	/** @param {Condition} condition */
	live({ time, frost = 0, swell = 0, wave = 0 }) {
		this.living.uTime.value = time;
		this.living.uFrost.value = frost;
		this.living.uSwell.value = swell;
		this.living.uWave.value = wave;
	}

	/** @override @param {THREE.WebGLProgramParametersWithUniforms} shader */
	onBeforeCompile(shader) {
		Object.assign(shader.uniforms, this.living);
		shader.vertexShader = TISSUE_VERTEX + shader.vertexShader.replace('#include <begin_vertex>', TISSUE_MOVE);
		shader.fragmentShader =
			TISSUE_FRAGMENT +
			shader.fragmentShader
				.replace('#include <color_fragment>', TISSUE_COLOR)
				.replace('#include <roughnessmap_fragment>', TISSUE_ROUGHNESS)
				.replace('#include <emissivemap_fragment>', TISSUE_GLOW);
	}
}
