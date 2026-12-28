// Engine, tyres and splashes, made from tones and noise. Placeholders: put recordings into the same channels.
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
{ let last = 0; const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) { last = last * 0.82 + (Math.random() - 0.5) * 0.36; d[i] = last; } }

const motor = [1, 0.5, 1.51].map((part) => ({ part, wave: new OscillatorNode(context, { type: 'sawtooth', frequency: 40 * part }) }));
const dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: 300, Q: 0.8 }), loud = new GainNode(context, { gain: 0 });
for (const { wave } of motor) { wave.connect(dull); wave.start(); }
dull.connect(loud).connect(effects);
const mud = new AudioBufferSourceNode(context, { buffer: hiss, loop: true }), wetness = new BiquadFilterNode(context, { type: 'bandpass', frequency: 500, Q: 0.5 }), much = new GainNode(context, { gain: 0 });
mud.connect(wetness).connect(much).connect(effects); mud.start();

/** Call each frame. `on` is false while the game waits, then all is quiet. */
export function playCar({ car, phase }: State, on: boolean): void {
  const pace = Math.hypot(...car.speed), turning = car.wheels.reduce((n, w) => n + Math.abs(w.spin), 0) / 4, slide = car.wheels.reduce((n, w) => n + w.slide * (w.load ? 1 : 0), 0) / 4, live = on && phase !== 'ready' ? 1 : 0;
  // Three gears: the pitch climbs, falls back and climbs again.
  const gear = turning < 16 ? 0 : turning < 32 ? 1 : 2, hertz = 32 + (turning / [16, 32, 60][gear]) * 62 + Math.max(0, car.gas) * 10, soon = context.currentTime + 0.06;
  for (const { part, wave } of motor) wave.frequency.linearRampToValueAtTime(hertz * part, soon);
  dull.frequency.linearRampToValueAtTime(180 + Math.abs(car.gas) * 520 + hertz * 3, soon);
  loud.gain.linearRampToValueAtTime(live * (0.05 + Math.abs(car.gas) * 0.07), soon);
  much.gain.linearRampToValueAtTime(live * Math.min(0.5, pace * 0.012 + slide * 0.05), soon);
  wetness.frequency.linearRampToValueAtTime(300 + pace * 45, soon);
}

export function playEvent(event: GameEvent): void {
  if (event === 'start') tone(440, 0.2, 0.3);
  if (event === 'gate') { tone(660, 0.12, 0.25); tone(990, 0.3, 0.15); }
  if (event === 'bump') tone(58, 0.25, 0.7, 'sine');
  if (event === 'back' || event === 'late') tone(150, 0.4, 0.3, 'sawtooth');
  if (event === 'win') for (const hertz of [523, 659, 784]) tone(hertz, 0.9, 0.2);
  if (event === 'splash' && context.state === 'running') {
    const now = context.currentTime, s = new AudioBufferSourceNode(context, { buffer: hiss }), high = new BiquadFilterNode(context, { type: 'highpass', frequency: 700 }), fade = new GainNode(context);
    fade.gain.setValueAtTime(0.8, now); fade.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    s.connect(high).connect(fade).connect(effects); s.start(now, 0.3, 0.6);
  }
}
