#!/usr/bin/env node
// Can the hero be seen? Takes one frozen moment twice, the second time with the hero in one flat colour. The pixels that differ are the hero.
// height: the box around him, percent of the picture. ratio: contrast of his brightness to a ring around him, 1 is the same.
// colour: distance of the two mean colours in OKLab, 0 is the same, black to white is 1. There is no limit unless you give one.
// node seen.mjs <shot> <shot with flat hero> [--threshold 10] [--min-height percent] [--min-ratio 1..21] [--min-colour 0..1]
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { changes, pixels } from './compare.mjs';

const linear = Float64Array.from({ length: 256 }, (_, i) => (i <= 10 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** Every pixel with a marked one at most `by` pixels away, first along the rows and then along the columns. */
function grow(mask, width, height, by) {
  const sweep = (from, lines, long, next, step) => {
    const to = new Uint8Array(from.length);
    for (let line = 0; line < lines; line++) {
      for (const [first, way] of [[0, 1], [long - 1, -1]]) {
        let left = 0;
        for (let i = first; i >= 0 && i < long; i += way) {
          const at = line * next + i * step;
          if (from[at]) left = by + 1;
          if (left > 0) { to[at] = 1; left--; }
        }
      }
    }
    return to;
  };
  return sweep(sweep(mask, height, width, width, 1), width, height, 1, width);
}

export function seen(shot, flat, { threshold = 10 } = {}) {
  const a = pixels(shot), b = pixels(flat), { width, height } = a, changed = changes(a, b, threshold);
  if (!changed) throw new Error(`The pictures have different sizes: ${width}x${height} and ${b.width}x${b.height}.`);
  if (!changed.box) throw new Error('No pixel differs, so there is no hero to measure: is he in the picture, and in one flat colour in the second?');
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) mask[i] = [0, 1, 2].some((c) => Math.abs(a.p[i * 3 + c] - b.p[i * 3 + c]) > threshold);
  const near = grow(mask, width, height, Math.max(2, Math.round(changed.box.height / 8)));
  // shortcut: one mean colour each, so a hero of black and white stripes on grey reads as hidden. Measure in parts when a game has such a hero.
  const sum = [[0, 0, 0, 0], [0, 0, 0, 0]];
  for (let i = 0; i < mask.length; i++) {
    if (!near[i]) continue;
    const into = sum[mask[i]];
    for (let c = 0; c < 3; c++) into[c] += linear[a.p[i * 3 + c]];
    into[3]++;
  }
  if (!sum[0][3]) throw new Error('Every pixel differs: the two pictures are not of the same moment.');
  const [ring, hero] = sum.map(([r, g, bl, n]) => [r / n, g / n, bl / n]);
  const light = ([r, g, bl]) => 0.2126 * r + 0.7152 * g + 0.0722 * bl + 0.05, [l, m] = [light(hero), light(ring)];
  const to = oklab(ring), colour = Math.hypot(...oklab(hero).map((v, i) => v - to[i]));
  return { height: +((100 * changed.box.height) / height).toFixed(2), ratio: +(Math.max(l, m) / Math.min(l, m)).toFixed(2), colour: +colour.toFixed(3), pixels: changed.pixels, box: changed.box };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const usage = (why = '') => {
    console.error(`${why}Usage: node seen.mjs <shot> <shot with flat hero> [--threshold 0..255] [--min-height percent] [--min-ratio 1..21] [--min-colour 0..1]`);
    process.exit(2);
  };
  const text = { type: 'string' };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { threshold: text, 'min-height': text, 'min-ratio': text, 'min-colour': text } }); } catch (e) { usage(`${e.message}\n`); }
  const { values: v, positionals } = parsed;
  const number = (name) => (v[name] === undefined ? undefined : v[name].trim() && Number(v[name]) >= 0 ? Number(v[name]) : usage());
  if (positionals.length !== 2) usage();
  const limits = { height: number('min-height'), ratio: number('min-ratio'), colour: number('min-colour') }, threshold = number('threshold');
  try {
    const found = seen(...positionals, { threshold });
    const under = Object.entries(limits).filter(([key, least]) => found[key] < least).map(([key, least]) => `${key} is ${found[key]}, the limit is ${least}`);
    console.log(JSON.stringify({ ok: !under.length, under, ...found }, null, 2));
    process.exitCode = under.length ? 1 : 0;
  } catch (e) { console.error(e.message); process.exit(1); }
}
