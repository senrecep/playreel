#!/usr/bin/env node
// Two pictures side by side in one, with the numbers of each. A photograph can be one of them. Limits judge the second picture.
// `changed` says how many pixels differ and where: an effect that is switched on and changes none is not there.
// For the threshold, draw one frozen moment twice.
// node compare.mjs <old> <new> [-o compare.png] [--height 1080] [--sky 0.2] [--max-white 5] [--max-dark 0.12] [--max-green 0.5] [--threshold 0] [--max-changed 0]
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { run } from './sheet.mjs';

const round = (x, digits) => +x.toFixed(digits);
const NOISE = 10; // of 255. One edge that moves by a pixel gives far more, and a threshold as high as that hides an effect on the whole picture.

export function pixels(file) {
  // The size comes from the decoded picture: ffmpeg turns the photograph of a phone upright, and ffprobe names the sides from before.
  const ppm = run('ffmpeg', ['-v', 'error', '-i', file, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'ppm', '-pix_fmt', 'rgb24', '-'], 'buffer').stdout;
  const head = /^P6\s(\d+)\s(\d+)\s255\s/.exec(ppm.subarray(0, 40).toString('latin1')), [width, height] = head ? [+head[1], +head[2]] : [];
  const p = head && ppm.subarray(head[0].length);
  if (p?.length !== width * height * 3) throw new Error(`${file} is not one picture that ffmpeg can read.`);
  return { width, height, p };
}

/** Brightness goes from 0 to 1, shares are percent. `sky` is the upper part of the picture where green is counted. */
export function numbers(file, sky = 0.2, { width, height, p } = pixels(file)) {
  const all = width * height, top = Math.max(1, Math.floor(height * sky)) * width;
  const count = new Array(256).fill(0);
  let sum = 0, green = 0;
  for (let i = 0; i < all; i++) {
    const r = p[i * 3], g = p[i * 3 + 1], b = p[i * 3 + 2], light = r * 0.2126 + g * 0.7152 + b * 0.0722;
    count[Math.round(light)]++;
    sum += light;
    if (i < top && g > Math.max(r, b) + 2) green++; // 2 of 255: film grain is not a green sky
  }
  const white = count.slice(230).reduce((a, n) => a + n, 0); // above 0.9
  let dark = 0;
  for (let seen = count[0]; seen < all * 0.01; seen += count[dark]) dark++;
  return { file, width, height, whitePercent: round((100 * white) / all, 2), darkest: round(dark / 255, 3), greenSkyPercent: round((100 * green) / top, 2), mean: round(sum / all / 255, 3) };
}

/** Pixels where a colour channel differs by more than `threshold` of 255. `largest` of two pictures of one frozen moment is the threshold to use, as long as it is small: see NOISE. */
export function changes(a, b, threshold = 0) {
  if (a.width !== b.width || a.height !== b.height) return null;
  let count = 0, largest = 0, left = a.width, top = a.height, right = -1, bottom = -1;
  for (let i = 0, at = 0; i < a.p.length; i += 3, at++) {
    const by = Math.max(Math.abs(a.p[i] - b.p[i]), Math.abs(a.p[i + 1] - b.p[i + 1]), Math.abs(a.p[i + 2] - b.p[i + 2]));
    if (by > largest) largest = by;
    if (by <= threshold) continue;
    const x = at % a.width, y = Math.floor(at / a.width);
    count++;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y;
  }
  return { pixels: count, percent: round((100 * count) / (a.width * a.height), 3), box: count ? { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } : null, largest, threshold };
}

export function compare(before, after, { out = 'compare.png', height, sky, limits = {}, threshold, maxChanged } = {}) {
  const files = [before, after].map((f) => resolve(f)), raw = files.map(pixels);
  const pictures = files.map((f, i) => numbers(f, sky, raw[i])), [a, b] = pictures, changed = changes(...raw, threshold);
  const tall = Math.round((height ?? Math.min(a.height, b.height, 1080)) / 2) * 2;
  const fit = (i, more = '') => `[${i}:v]scale=-2:${tall},setsar=1,format=rgb24${more}[p${i}]`;
  run('ffmpeg', ['-v', 'error', '-y', '-i', a.file, '-i', b.file, '-filter_complex', `${fit(0, ',pad=iw+8:ih:0:0:white')};${fit(1)};[p0][p1]hstack`, '-frames:v', '1', '-update', '1', out]);
  const over = Object.entries(limits).filter(([key, most]) => b[key] > most).map(([key, most]) => `${key} is ${b[key]}, the limit is ${most}`);
  if (maxChanged !== undefined && !changed) over.push('the pictures have different sizes, so no pixel can be compared');
  // Pixels, not the rounded percent: one pixel of a large picture must not pass a limit of 0.
  else if (maxChanged !== undefined && (100 * changed.pixels) / (a.width * a.height) > maxChanged) over.push(`${changed.pixels} pixels (${changed.percent} %) changed by up to ${changed.largest} of 255, the limit is ${maxChanged} %`);
  const notes = threshold > NOISE ? [`A threshold of ${threshold} hides every change up to ${threshold} of 255, even one of the whole picture. Up to ${NOISE} is noise. Above that something still moves: find it.`] : [];
  return { ok: !over.length, out, over, notes, sameSize: !!changed, changed, pictures };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const usage = (why = '') => {
    console.error(`${why}Usage: node compare.mjs <old> <new> [-o compare.png] [--height 1080] [--sky 0.2] [--max-white percent] [--max-dark 0..1] [--max-green percent] [--threshold 0..255] [--max-changed percent]`);
    process.exit(2);
  };
  const text = { type: 'string' };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { out: { ...text, short: 'o' }, height: text, sky: text, 'max-white': text, 'max-dark': text, 'max-green': text, threshold: text, 'max-changed': text } }); } catch (e) { usage(`${e.message}\n`); }
  const { values: v, positionals } = parsed;
  const number = (name) => (v[name] === undefined ? undefined : v[name].trim() && Number(v[name]) >= 0 ? Number(v[name]) : usage());
  if (positionals.length !== 2) usage();
  const same = (a, b) => { try { return realpathSync.native(a) === realpathSync.native(b); } catch { return false; } }; // One of them is not there.
  if (positionals.some((file) => same(file, v.out ?? 'compare.png'))) usage('The output would replace one of the two pictures. Give another name with -o.\n');
  const limits = { whitePercent: number('max-white'), darkest: number('max-dark'), greenSkyPercent: number('max-green') };
  for (const key in limits) if (limits[key] === undefined) delete limits[key];
  try {
    const report = compare(...positionals, { out: v.out, height: number('height'), sky: number('sky'), limits, threshold: number('threshold'), maxChanged: number('max-changed') });
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } catch (e) { console.error(e.message); process.exit(1); }
}
