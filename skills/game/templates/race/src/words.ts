// Ten words, one after the other, on one race. `?words=4` stops after the fourth, `?on=pbr,bloom` takes only these,
// `?off=clouds,bloom` all but these. N and B step through them. The same three as in slow/words.ts.
import { uniform } from 'three/tsl';

/** What a person says, in the order of the picture. The first entry is what stands there before the first word. */
export const WORDS = ['boxes', 'blender', 'pbr', 'normal', 'instancing', 'clouds', 'shadow', 'gi', 'ssr', 'particles', 'bloom'] as const;
export type Word = (typeof WORDS)[number];
export const SAID: Record<Word, string> = {
  boxes: 'Plain boxes', blender: 'Blender', pbr: 'PBR', normal: 'Normal map', instancing: 'Instancing', clouds: 'Volumetric clouds', shadow: 'Shadow map',
  gi: 'Global illumination', ssr: 'Rain, and screen space reflections', particles: 'Particle system', bloom: 'Bloom',
};
const ask = new URLSearchParams(location.search);
export const off = new Set((ask.get('off') ?? '').split(','));
const only = ask.get('on')?.split(',').filter(Boolean);
const last = WORDS.length - 1, asked = Number(ask.get('words') ?? last);
/** The highest step of this page. What lies above it is not built at all, so its time can be measured. */
export const TOP = Number.isInteger(asked) && asked >= 0 && asked <= last ? asked : last;
/** Is this word part of the page? */
export const built = (word: Word) => (only ? word === 'boxes' || only.includes(word) : WORDS.indexOf(word) <= TOP) && !off.has(word);

export let step = TOP;
export const shows = (word: Word) => built(word) && WORDS.indexOf(word) <= step;
export const go = (to: number) => { step = Math.min(TOP, Math.max(0, to)); };

const levels = Object.fromEntries(WORDS.map((w) => [w, uniform(shows(w) ? 1 : 0)])) as unknown as Record<Word, { value: number }>;
/** 0 to 1 for the shaders. A word comes in softly, and no shader is compiled for it while the race runs. */
export const level = (word: Word) => levels[word] as any;
/** Call each frame. `now` jumps to the end, for pictures that must repeat. */
export function fade(dt: number, now = false): void {
  for (const w of WORDS) {
    const to = shows(w) ? 1 : 0, slow = w === 'ssr' ? 1.4 : 0.45; // rain takes a moment
    levels[w].value = now ? to : levels[w].value + Math.sign(to - levels[w].value) * Math.min(Math.abs(to - levels[w].value), dt / slow);
  }
}
