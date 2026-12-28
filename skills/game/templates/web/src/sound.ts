// Sound with one volume for each channel. The tones are placeholders: put recordings into the same channels.
import { use } from './settings.ts';
import type { GameEvent } from './sim.ts';

export const context = new AudioContext();
const channel = (key: 'volume' | 'effects' | 'music', to: AudioNode): GainNode => {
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
const master = channel('volume', limiter(context));
export const effects = channel('effects', master), music = channel('music', master);
// Browsers allow sound only after the first press, and with a finger only when it is lifted.
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { void context.resume(); }, true);

function tone(to: GainNode, hertz: number, seconds: number, loud: number, type: OscillatorType = 'triangle'): void {
  if (context.state !== 'running') return; // Or they would all play at once later.
  const now = context.currentTime, wave = new OscillatorNode(context, { type, frequency: hertz }), fade = new GainNode(context);
  fade.gain.setValueAtTime(loud, now);
  fade.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  wave.connect(fade).connect(to);
  wave.start();
  wave.stop(now + seconds);
}

export function playEvent(event: GameEvent): void {
  if (event === 'start') tone(effects, 440, 0.2, 0.3);
  if (event === 'coin') tone(effects, 880, 0.15, 0.3);
  if (event === 'hit') tone(effects, 90, 0.4, 0.5, 'sawtooth');
  if (event === 'win') for (const hertz of [523, 659, 784]) tone(effects, hertz, 0.9, 0.2);
}

const NOTES = [220, 262, 330, 262, 196, 247, 294, 247];
let beat = 0;
/** Call each frame with the clock of the harness, so the music stops with the game. */
export function playMusic(clock: number): void {
  if (beat === (beat = Math.floor(clock * 2))) return;
  tone(music, NOTES[beat % NOTES.length], 0.6, 0.12, 'sine');
}
