// How the picture is lit and drawn: exposure, reflections, fog, the helmet lamp with its beam, and the finish on top.
import * as THREE from 'three';
import { EffectComposer } from '../vendor/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from '../vendor/jsm/postprocessing/OutputPass.js';
import { RenderPass } from '../vendor/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from '../vendor/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from '../vendor/jsm/postprocessing/UnrealBloomPass.js';
import { discard, vec } from './shape.js';
/** @import { Prop } from './props.js' */
/** @import { Triple } from './shape.js' */
/** @import { Traveler } from './traveler.js' */

const FINISH_VERTEX =
	'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FINISH_FRAGMENT = `varying vec2 u;uniform sampler2D tDiffuse;uniform float t,dark;
void main(){
  vec3 c=texture2D(tDiffuse,u).rgb;float l=dot(c,vec3(.3,.59,.11));
  c=mix(c+vec3(-.006,.008,.018)*(1.-l),c*vec3(1.05,1.,.93),smoothstep(.2,.9,l));
  c=mix(vec3(l),c,1.12);
  float d=length((u-.5)*vec2(1.05,.95));c*=1.-smoothstep(.36,.86,d)*.6;
  c+=(fract(sin(dot(u+t,vec2(12.9,78.2)))*43758.5)-.5)*.022;
  gl_FragColor=vec4(c*(1.-dark),1.);
}`;
const BEAM_VERTEX = `varying float d;varying vec3 n,v;
void main(){d=position.z/7.5;n=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);v=normalize(-m.xyz);gl_Position=projectionMatrix*m;}`;
const BEAM_FRAGMENT = `varying float d;varying vec3 n,v;uniform vec3 c;
void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.6);gl_FragColor=vec4(c,(1.-d)*(1.-d)*(1.-d)*smoothstep(0.,1.,e)*.07);}`;

/** What shiny things reflect. @param {THREE.WebGLRenderer} renderer */
function reflections(renderer) {
	const scene = new THREE.Scene();
	scene.background = new THREE.Color('#0c2a30');
	/** @param {string} color @param {number} strength @param {Triple} position @param {Triple} size */
	const panel = (color, strength, position, size) => {
		const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) });
		const o = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
		o.position.set(...position);
		scene.add(o);
	};
	panel('#ffcf9a', 7, [-6, 5, 4], [3, 2, 0.1]);
	panel('#59f0dc', 3, [7, 1, -2], [0.1, 5, 3]);
	panel('#a879ff', 2.4, [0, 7, -4], [6, 0.1, 3]);
	panel('#04100f', 1, [0, -6, 0], [20, 0.1, 20]);
	return new THREE.PMREMGenerator(renderer).fromScene(scene, 0.04).texture;
}

/** The light on the traveler's helmet, and its beam. */
export class HelmetLamp {
	/** @param {string} color */
	constructor(color) {
		this.lamp = new THREE.SpotLight(color, 60, 22, 0.42, 0.7, 1.7);
		this.lamp.name = 'lamp';
		this.lamp.castShadow = true;
		this.lamp.shadow.mapSize.set(1536, 1536);
		this.lamp.shadow.bias = -0.0006;
		this.lamp.shadow.normalBias = 0.03;
		this.lamp.shadow.camera.near = 1;
		const shape = new THREE.ConeGeometry(1.75, 7.5, 40, 1, true).translate(0, -3.75, 0).rotateX(-Math.PI / 2);
		const material = new THREE.ShaderMaterial({
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
			blending: THREE.AdditiveBlending,
			uniforms: { c: { value: new THREE.Color(color) } },
			vertexShader: BEAM_VERTEX,
			fragmentShader: BEAM_FRAGMENT,
		});
		this.beam = new THREE.Mesh(shape, material);
		this.beam.name = 'beam';
	}

	/** @param {THREE.Group} world */
	addTo(world) {
		world.add(this.lamp, this.lamp.target, this.beam);
	}

	/** Shines where the traveler looks. @param {Traveler} traveler */
	follow({ lampAt, gaze, side }) {
		this.lamp.position.copy(lampAt).add(vec(side === 'left' ? -0.4 : 0.4, 1.0, 1.6));
		this.lamp.target.position.copy(gaze).multiplyScalar(0.45);
		this.beam.position.copy(lampAt);
		this.beam.lookAt(gaze);
	}
}

/** @param {string} color @param {number} strength @param {THREE.Vector3} at @param {number} reach */
export function glow(color, strength, at, reach) {
	const light = new THREE.PointLight(color, strength, reach, 1.8);
	light.position.copy(at);
	return light;
}

export class Light {
	/** @type {Map<Prop, string>} */
	#photos = new Map();

	/** @param {HTMLCanvasElement} canvas @param {THREE.Camera} camera */
	constructor(canvas, camera) {
		this.renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: false,
			alpha: true,
			powerPreference: 'high-performance',
		});
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
		this.renderer.toneMappingExposure = 1.15;
		this.renderer.shadowMap.enabled = true;
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
		this.scene = new THREE.Scene();
		this.scene.environment = reflections(this.renderer);
		this.scene.environmentIntensity = 0.38;
		const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
		this.composer = new EffectComposer(this.renderer, target);
		this.finish = new ShaderPass({
			uniforms: { tDiffuse: { value: null }, t: { value: 0 }, dark: { value: 0 } },
			vertexShader: FINISH_VERTEX,
			fragmentShader: FINISH_FRAGMENT,
		});
		this.composer.addPass(new RenderPass(this.scene, camera));
		this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.7, 0.82));
		this.composer.addPass(new OutputPass());
		this.composer.addPass(this.finish);
	}

	/** @param {THREE.Group} world @param {string} fog */
	enter(world, fog) {
		this.scene.add(world);
		this.scene.fog = new THREE.FogExp2(fog, 0.042);
		this.scene.background = new THREE.Color(fog);
		this.darken(0);
	}

	/** @param {number} width @param {number} height @param {number} ratio pixels drawn for each pixel of the page */
	resize(width, height, ratio) {
		this.renderer.setPixelRatio(ratio);
		this.renderer.setSize(width, height, false);
		this.composer.setPixelRatio(ratio);
		this.composer.setSize(width, height);
	}

	/** @param {number} amount 1 is black */
	darken(amount) {
		this.finish.uniforms.dark.value = amount;
	}

	/** @param {number} seconds @param {number} time */
	draw(seconds, time) {
		this.finish.uniforms.t.value = time % 1;
		this.composer.render(seconds);
	}

	/** A picture of the real model, for the tray. @param {Prop} prop */
	photograph(prop) {
		const picture = this.#photos.get(prop) ?? this.#takePhoto(prop);
		this.#photos.set(prop, picture);
		return picture;
	}

	/** @param {Prop} prop */
	#takePhoto({ model, photo }) {
		const size = 176;
		const scene = new THREE.Scene();
		scene.environment = this.scene.environment;
		scene.environmentIntensity = 0.9;
		const front = new THREE.DirectionalLight('#fff1dd', 3.2);
		front.position.set(-2, 3, 4);
		const back = new THREE.DirectionalLight('#8fd8ff', 2.4);
		back.position.set(3, 1, -3);
		const o = model();
		o.rotation.set(...photo);
		scene.add(front, back, o);
		const box = new THREE.Box3().setFromObject(o);
		const extent = box.getSize(vec(0, 0, 0));
		o.position.sub(box.getCenter(vec(0, 0, 0)));
		const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
		camera.position.set(0, 0, Math.max(extent.x, extent.y) * 2.25);
		const { renderer } = this;
		const [ratio, before] = [renderer.getPixelRatio(), renderer.getSize(new THREE.Vector2())];
		renderer.setPixelRatio(1);
		renderer.setSize(size, size, false);
		renderer.render(scene, camera);
		const picture = renderer.domElement.toDataURL();
		renderer.setPixelRatio(ratio);
		renderer.setSize(before.x, before.y, false);
		discard(o);
		return picture;
	}
}
