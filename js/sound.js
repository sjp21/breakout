// Small synthesized sounds, so there are no audio files to load.
/** @type {AudioContext} */ let ctx;
/** @type {GainNode} */ let out;
/** @type {ReturnType<typeof n> | null} */ let hiss = null;
let on = true;
/** @param {boolean} enable */
export function audio(enable) { on = enable; if (on && !ctx) try { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = .5; out.connect(ctx.destination); } catch { on = false; } if (ctx) { on ? ctx.resume() : ctx.suspend(); } }
const noiseBuf = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
/** @param {BiquadFilterType} type @param {number} f0 @param {number} f1 @param {number} sec @param {number} vol */
function n(type, f0, f1, sec, vol, q = 1, loop = false) { const s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = loop; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, ctx.currentTime); f.frequency.exponentialRampToValueAtTime(f1, ctx.currentTime + sec); const g = ctx.createGain(); g.gain.setValueAtTime(vol, ctx.currentTime); if (!loop) g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + sec); s.connect(f).connect(g).connect(out); s.start(); if (!loop) s.stop(ctx.currentTime + sec); return { s, g }; }
/** @param {OscillatorType} type @param {number} f0 @param {number} f1 @param {number} sec @param {number} vol */
function t(type, f0, f1, sec, vol) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(f1, ctx.currentTime + sec); g.gain.setValueAtTime(vol, ctx.currentTime); g.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + sec); o.connect(g).connect(out); o.start(); o.stop(ctx.currentTime + sec); }
const S = {
  move: () => n('bandpass', 500, 1400, .22, .12), tie: () => { n('bandpass', 1800, 700, .14, .3, 3); t('triangle', 190, 140, .16, .2); }, squish: () => n('lowpass', 900, 200, .3, .5), pour: () => n('bandpass', 1500, 2600, 1, .28, 2),
  thud: () => { t('sine', 130, 48, .25, .7); n('lowpass', 500, 90, .16, .5); }, boom: () => { t('sine', 95, 26, 1.1, 1); n('lowpass', 700, 50, 1.2, .9); }, snap: () => { n('highpass', 2500, 900, .1, .9); t('square', 420, 70, .12, .25); },
  strain: () => { t('sawtooth', 62, 92, .9, .13); n('bandpass', 260, 420, .9, .4, 6); }, heal: () => { t('sine', 180, 330, 1.1, .12); n('lowpass', 400, 900, 1, .12); }, steam: () => n('highpass', 3000, 6000, 1.3, .16), cold: () => { t('sine', 900, 1700, 1.6, .07); n('highpass', 5000, 2500, 1.6, .13); }, ice: () => { n('highpass', 6000, 2500, .35, .5); t('triangle', 2300, 1100, .4, .12); }, drink: () => { for (let i = 0; i < 6; i++) setTimeout(() => t('sine', 150 + i * 28, 260 + i * 34, .15, .22), i * 210); }, whip: () => n('bandpass', 700, 4200, .22, .5, 2), wind: () => n('bandpass', 300, 900, 2.6, .4),
};
/** @param {keyof typeof S | 'torch' | 'torchOff'} k */
export function sound(k) { if (!on || !ctx) return; try { if (k === 'torch') { hiss?.s.stop(); hiss = n('bandpass', 1500, 1900, .3, .26, .7, true); } else if (k === 'torchOff') { hiss?.s.stop(); hiss = null; } else S[k]?.(); } catch {} }
// TODO: throwaway line, to see whether a failing check blocks a merge
