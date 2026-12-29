// Small synthesized sounds, so there are no audio files to load.

/** @type {{ context: AudioContext, out: GainNode } | null} */
let speaker = null;
let muted = false;

function openSpeaker() {
	try {
		const context = new AudioContext();
		const out = context.createGain();
		out.gain.value = 0.5;
		out.connect(context.destination);
		return { context, out };
	} catch {
		return null;
	}
}

/** Browsers allow sound only after the player has touched the page. */
export function wakeSound() {
	if (muted) return;
	speaker ??= openSpeaker();
	void speaker?.context.resume();
}

/** Switches the sound off or on again, and says whether it's off now. */
export function toggleSound() {
	muted = !muted;
	if (muted) void speaker?.context.suspend();
	else wakeSound();
	return muted;
}

/** Volume that dies away over the length of the sound. @param {AudioContext} context @param {number} volume @param {number} seconds */
function fading(context, volume, seconds) {
	const gain = context.createGain();
	gain.gain.setValueAtTime(volume, context.currentTime);
	gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + seconds);
	return gain;
}

/** @param {AudioParam} pitch @param {number} from @param {number} to @param {AudioContext} context @param {number} seconds */
function slide(pitch, from, to, context, seconds) {
	pitch.setValueAtTime(from, context.currentTime);
	pitch.exponentialRampToValueAtTime(to, context.currentTime + seconds);
}

/** Two seconds of noise. @param {AudioContext} context */
function hissing(context) {
	const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
	const data = buffer.getChannelData(0);
	for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
	const source = context.createBufferSource();
	source.buffer = buffer;
	return source;
}

/** @typedef {[from: number, to: number]} Slide */

/** Filtered noise, for air, water and rubble. @param {BiquadFilterType} type @param {Slide} pitch @param {number} seconds @param {number} volume */
function rush(type, [from, to], seconds, volume, sharpness = 1) {
	if (!speaker) return;
	const { context, out } = speaker;
	const source = hissing(context);
	const filter = context.createBiquadFilter();
	filter.type = type;
	filter.Q.value = sharpness;
	slide(filter.frequency, from, to, context, seconds);
	source
		.connect(filter)
		.connect(fading(context, volume, seconds))
		.connect(out);
	source.start();
	source.stop(context.currentTime + seconds);
}

/** @param {OscillatorType} type @param {Slide} pitch @param {number} seconds @param {number} volume */
function tone(type, [from, to], seconds, volume) {
	if (!speaker) return;
	const { context, out } = speaker;
	const source = context.createOscillator();
	source.type = type;
	slide(source.frequency, from, to, context, seconds);
	source.connect(fading(context, volume, seconds)).connect(out);
	source.start();
	source.stop(context.currentTime + seconds);
}

/** @type {AudioBufferSourceNode | null} */
let torch = null;
function torchOff() {
	torch?.stop();
	torch = null;
}
/** The torch hisses until it's switched off. */
function torchOn() {
	torchOff();
	if (!speaker) return;
	const { context, out } = speaker;
	torch = hissing(context);
	torch.loop = true;
	const filter = context.createBiquadFilter();
	filter.type = 'bandpass';
	filter.Q.value = 0.7;
	slide(filter.frequency, 1500, 1900, context, 0.3);
	const gain = context.createGain();
	gain.gain.value = 0.26;
	torch.connect(filter).connect(gain).connect(out);
	torch.start();
}

const SOUNDS = {
	move: () => rush('bandpass', [500, 1400], 0.22, 0.12),
	tie: () => {
		rush('bandpass', [1800, 700], 0.14, 0.3, 3);
		tone('triangle', [190, 140], 0.16, 0.2);
	},
	squish: () => rush('lowpass', [900, 200], 0.3, 0.5),
	pour: () => rush('bandpass', [1500, 2600], 1, 0.28, 2),
	thud: () => {
		tone('sine', [130, 48], 0.25, 0.7);
		rush('lowpass', [500, 90], 0.16, 0.5);
	},
	boom: () => {
		tone('sine', [95, 26], 1.1, 1);
		rush('lowpass', [700, 50], 1.2, 0.9);
	},
	snap: () => {
		rush('highpass', [2500, 900], 0.1, 0.9);
		tone('square', [420, 70], 0.12, 0.25);
	},
	strain: () => {
		tone('sawtooth', [62, 92], 0.9, 0.13);
		rush('bandpass', [260, 420], 0.9, 0.4, 6);
	},
	heal: () => {
		tone('sine', [180, 330], 1.1, 0.12);
		rush('lowpass', [400, 900], 1, 0.12);
	},
	steam: () => rush('highpass', [3000, 6000], 1.3, 0.16),
	cold: () => {
		tone('sine', [900, 1700], 1.6, 0.07);
		rush('highpass', [5000, 2500], 1.6, 0.13);
	},
	ice: () => {
		rush('highpass', [6000, 2500], 0.35, 0.5);
		tone('triangle', [2300, 1100], 0.4, 0.12);
	},
	drink: () => {
		for (let i = 0; i < 6; i++) {
			setTimeout(() => tone('sine', [150 + i * 28, 260 + i * 34], 0.15, 0.22), i * 210);
		}
	},
	whip: () => rush('bandpass', [700, 4200], 0.22, 0.5, 2),
	wind: () => rush('bandpass', [300, 900], 2.6, 0.4),
	torch: torchOn,
	torchOff,
};

/** @param {keyof typeof SOUNDS} name */
export function sound(name) {
	if (!muted) SOUNDS[name]();
}
