// Engines, tyres, wind and rain, made from tones and noise. Placeholders: put recordings into the same channels.
import { use } from './settings.ts';
import type { GameEvent, State } from './sim.ts';

const context = new AudioContext();
const channel = (key: 'volume' | 'effects', to: AudioNode): GainNode => {
  const gain = context.createGain();
  gain.connect(to);
  use(key, (v) => { gain.gain.value = v * v; }); // The ear hears the square as an even slider.
  return gain;
};
/** Many sounds at once add up to more than a loudspeaker can play, and that crackles. This presses the loud moments together. A compressor makes everything louder by itself, here to 1.9 times, so the half behind it leaves quiet sounds as they are. */
export const limiter = (to: BaseAudioContext): AudioNode => {
  const press = new DynamicsCompressorNode(to, { threshold: -12, knee: 6, ratio: 20, attack: 0.002, release: 0.15 }), down = new GainNode(to, { gain: 0.5 });
  press.connect(down).connect(to.destination);
  return press;
};
const effects = channel('effects', channel('volume', limiter(context)));
// Browsers allow sound only after the first press, and with a finger only when it is lifted.
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { void context.resume(); }, true);

function tone(hertz: number, seconds: number, loud: number, type: OscillatorType = 'triangle'): void {
  if (context.state !== 'running') return; // Or they would all play at once later.
  const now = context.currentTime, wave = new OscillatorNode(context, { type, frequency: hertz }), fade = new GainNode(context);
  fade.gain.setValueAtTime(loud, now);
  fade.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  wave.connect(fade).connect(effects);
  wave.start();
  wave.stop(now + seconds);
}
const hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
{ let last = 0; const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) { last = last * 0.7 + (Math.random() - 0.5) * 0.6; d[i] = last; } }

/** One engine: three saws of one shaft behind a filter that opens with the gas. */
const engine = () => {
  const waves = [1, 0.5, 1.503].map((part) => ({ part, wave: new OscillatorNode(context, { type: 'sawtooth', frequency: 60 * part }) })), dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: 400, Q: 1 }), loud = new GainNode(context, { gain: 0 });
  for (const { wave } of waves) { wave.connect(dull); wave.start(); }
  dull.connect(loud).connect(effects);
  return (hertz: number, gas: number, much: number, soon: number) => {
    for (const { part, wave } of waves) wave.frequency.linearRampToValueAtTime(hertz * part, soon);
    dull.frequency.linearRampToValueAtTime(260 + gas * 900 + hertz * 3, soon); loud.gain.linearRampToValueAtTime(much, soon);
  };
};
const mine = engine(), other = engine();
const noise = (type: BiquadFilterType, frequency: number) => { const s = new AudioBufferSourceNode(context, { buffer: hiss, loop: true }), f = new BiquadFilterNode(context, { type, frequency, Q: 0.6 }), g = new GainNode(context, { gain: 0 }); s.connect(f).connect(g).connect(effects); s.start(); return g.gain; };
const wind = noise('bandpass', 700), tyres = noise('bandpass', 1900), wet = noise('highpass', 2600);

const GEARS = [15, 25, 35, 46, 60, 90];
const pitch = (u: number) => { const k = GEARS.findIndex((top) => u < top), low = k ? GEARS[k - 1] * 0.72 : 0; return 62 + (105 * (u - low)) / (GEARS[k] - low); };
/** Call each frame. `on` is false while the game waits, then all is quiet. `rain` from 0 to 1. */
export function playCars({ cars, phase }: State, rain: number, on: boolean): void {
  const me = cars[0], live = on && phase !== 'ready' ? 1 : 0, soon = context.currentTime + 0.06;
  const near = cars.slice(1).reduce((a, b) => (Math.hypot(a.x - me.x, a.z - me.z) < Math.hypot(b.x - me.x, b.z - me.z) ? a : b)), gap = Math.hypot(near.x - me.x, near.z - me.z);
  mine(pitch(me.u) + Math.max(0, me.go) * 6, Math.abs(me.go), live * (0.05 + Math.max(0, me.go) * 0.06), soon);
  // It comes nearer with a higher tone and leaves with a lower one.
  other(pitch(near.u) * (1 + ((me.u - near.u) * Math.sign(near.s - me.s)) / 340), 0.8, (live * 0.09) / (1 + (gap * gap) / 60), soon);
  wind.linearRampToValueAtTime(live * Math.min(0.3, (me.u * me.u) / 9000) * (1 - 0.6 * me.draft), soon);
  tyres.linearRampToValueAtTime(live * Math.min(0.3, me.slide * 0.3) * (1 - rain * 0.7), soon);
  wet.linearRampToValueAtTime(live * rain * (0.05 + me.u * 0.003), soon);
}

export function playEvent(event: GameEvent): void {
  if (event === 'lamp') tone(440, 0.15, 0.3);
  if (event === 'start') tone(880, 0.6, 0.35);
  if (event === 'pass') { tone(660, 0.12, 0.2); tone(990, 0.25, 0.14); }
  if (event === 'passed') tone(220, 0.25, 0.16);
  if (event === 'touch' || event === 'rail') tone(70, 0.25, 0.7, 'sine');
  if (event === 'win') for (const hertz of [523, 659, 784]) tone(hertz, 0.9, 0.2);
  if (event === 'lose') tone(150, 0.6, 0.3, 'sawtooth');
}
