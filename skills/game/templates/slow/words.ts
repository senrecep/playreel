// The twelve words, in the order in which they are added. Every one is a switch in the address:
// ?words=7 the first seven, ?on=cull,batch only these, ?off=levels all but this one. Nothing at all means all twelve.
export const WORDS = [
  'cull',     // 1 frustum culling: what is behind you
  'hide',     // 2 occlusion culling: what is behind walls
  'batch',    // 3 draw call batching
  'levels',   // 4 level of detail
  'cards',    // 5 billboard impostors
  'bake',     // 6 light baking
  'pool',     // 7 object pooling
  'quantize', // 8 mesh quantization: only for files, so it says nothing once `seed` is on
  'trim',     // 9 one trim sheet instead of a picture for each surface
  'shake',    // 10 tree shaking: a switch of the build, VITE_SLOW=1 npm run release leaves it out
  'synth',    // 11 sound made from maths
  'seed',     // 12 the town made from one number
] as const;
export type Word = (typeof WORDS)[number];

const query = new URLSearchParams(location.search);
const list = (key: string) => query.get(key)?.split(',').filter(Boolean);
const asked = Number(query.get('words') ?? WORDS.length), many = Number.isInteger(asked) && asked >= 0 && asked <= WORDS.length ? asked : WORDS.length; // what is no step means all, as in race/src/words.ts
const wanted = new Set<string>(list('on') ?? WORDS.slice(0, many));
for (const word of list('off') ?? []) wanted.delete(word);
export const has = (word: Word) => wanted.has(word);

/** Other switches: extras such as ?scale=0.7, ?frozen, ?cap=30 and ?cold, and ?fail=card, which shows how a technique goes wrong. */
export const flag = (name: string) => query.has(name);
export const number = (name: string, otherwise: number) => (query.has(name) ? Number(query.get(name)) : otherwise);
const failing = new Set(list('fail'));
export const fails = (name: string) => failing.has(name);
export const webgl = wanted.has('webgl') || list('off')?.includes('webgpu') === true;
