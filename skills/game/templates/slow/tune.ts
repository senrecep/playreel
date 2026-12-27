// The music of the drive from maths: 32 bars at 112 beats a minute, worked out once in the background and then looped. The same function writes the WAV for the slow way.
// Each bar is a small piece of its own. In one piece all 2000 notes were worked out along the whole minute: that took 16 s in place of 6, and a page that was closed meanwhile waited for it.
import { createEngine } from './engine.ts';

const BEAT = 60 / 112, BARS = 32, ROOTS = [57, 53, 48, 55]; // A minor, F, C, G as notes of a keyboard
const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

const RATE = 44100, TAIL = 4; // seconds in which the last note and its echo die away

export async function renderTune(bars = BARS): Promise<AudioBuffer> {
  const long = Math.round(bars * 4 * BEAT * RATE), ctx = new OfflineAudioContext(2, long, RATE), all = ctx.createBuffer(2, long, RATE);
  for (let bar = 0; bar < bars; bar++) {
    const piece = await renderBar(bar), from = Math.round(bar * 4 * BEAT * RATE);
    // What still sounds at the end goes to the beginning, so the loop has no seam.
    for (const c of [0, 1]) { const to = all.getChannelData(c), add = piece.getChannelData(c); for (let i = 0; i < add.length; i++) to[(from + i) % long] += add[i]; }
  }
  const press = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4 }), source = new AudioBufferSourceNode(ctx, { buffer: all });
  source.connect(press).connect(new GainNode(ctx, { gain: 0.8 })).connect(ctx.destination); source.start();
  return ctx.startRendering();
}
function renderBar(bar: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.round((4 * BEAT + TAIL) * RATE), RATE), out = ctx.destination;
  const echo = new DelayNode(ctx, { delayTime: BEAT * 0.75, maxDelayTime: 1 }), back = new GainNode(ctx, { gain: 0.38 });
  echo.connect(back).connect(echo); echo.connect(new GainNode(ctx, { gain: 0.5 })).connect(out);
  const voice = (at: number, long: number, note: number, loud: number, type: OscillatorType, cut: number, to: AudioNode = out, pan = 0) => {
    const wave = new OscillatorNode(ctx, { type, frequency: hertz(note), detune: pan * 9 }), fade = new GainNode(ctx, { gain: 0 }), low = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut, Q: 3 });
    fade.gain.setValueAtTime(0, at); fade.gain.linearRampToValueAtTime(loud, at + Math.min(0.01, long / 4)); fade.gain.setTargetAtTime(0, at + long * 0.6, long * 0.2);
    wave.connect(low).connect(fade).connect(new StereoPannerNode(ctx, { pan })).connect(to); wave.start(at); wave.stop(at + long * 1.9);
  };
  const noise = ctx.createBuffer(1, RATE, RATE), data = noise.getChannelData(0);
  for (let i = 0, a = 7; i < data.length; i++) { a = (Math.imul(a, 1103515245) + 12345) >>> 0; data[i] = a / 2 ** 31 - 1; }
  const hit = (at: number, long: number, loud: number, from: number) => {
    const s = new AudioBufferSourceNode(ctx, { buffer: noise }), g = new GainNode(ctx, { gain: loud }), f = new BiquadFilterNode(ctx, { type: 'highpass', frequency: from });
    g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0008, at + long); s.connect(f).connect(g).connect(out); s.start(at, 0, long);
  };
  const t = 0, root = ROOTS[bar % 4], minor = bar % 4 === 0;
  for (let k = 0; k < 8; k++) voice(t + k * BEAT / 2, BEAT * 0.4, root - 24 + (k % 4 === 3 ? 12 : 0), 0.34, 'sawtooth', 240 + 160 * ((bar % 8) / 8) + (k % 2) * 120);
  if (bar % 16 >= 2) for (const [i, step] of [0, minor ? 3 : 4, 7, 12].entries()) for (const pan of [-0.7, 0.7]) voice(t, BEAT * 3.4, root + step, 0.034, 'sawtooth', 900 + i * 200, out, pan);
  if (bar % 16 >= 4) for (let k = 0; k < 16; k++) if ([0, 3, 6, 8, 11, 14].includes(k)) voice(t + k * BEAT / 4, 0.16, root + 12 + [0, 7, 12, minor ? 15 : 16, 12, 7][k % 6], 0.06, 'square', 2200, echo, k % 2 ? 0.4 : -0.4);
  if (bar % 16 >= 1) for (let k = 0; k < 4; k++) {
    const at = t + k * BEAT, kick = new OscillatorNode(ctx, { frequency: 150 }), g = new GainNode(ctx, { gain: 0.8 });
    kick.frequency.setValueAtTime(150, at); kick.frequency.exponentialRampToValueAtTime(42, at + 0.11); g.gain.setValueAtTime(0.8, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
    kick.connect(g).connect(out); kick.start(at); kick.stop(at + 0.32);
    hit(at + BEAT / 2, 0.06, 0.16, 7000); if (k % 2) hit(at, 0.19, 0.36, 1500);
  }
  return ctx.startRendering();
}
/** The slow way has the engine as a recording: `seconds` at one speed, played faster and slower. */
export async function renderEngine(seconds: number): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, seconds * 44100, 44100);
  createEngine(ctx, ctx.destination).set(3600, 0.6);
  return ctx.startRendering();
}
export function toWav(sound: AudioBuffer): Blob {
  const n = sound.numberOfChannels, size = sound.length * n * 2, view = new DataView(new ArrayBuffer(44 + size)), text = (at: number, t: string) => [...t].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + size, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, n, true);
  view.setUint32(24, sound.sampleRate, true); view.setUint32(28, sound.sampleRate * n * 2, true); view.setUint16(32, n * 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, size, true);
  const lanes = Array.from({ length: n }, (_, c) => sound.getChannelData(c));
  for (let i = 0; i < sound.length; i++) for (let c = 0; c < n; c++) view.setInt16(44 + (i * n + c) * 2, Math.max(-1, Math.min(1, lanes[c][i])) * 32767, true);
  return new Blob([view.buffer], { type: 'audio/wav' });
}
