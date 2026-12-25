#!/usr/bin/env node
// Two pictures side by side in one, with the numbers of each. A photograph can be one of them. Limits judge the second picture.
// For two pictures of one size it also counts the pixels that changed: an effect that is switched on and changes none is not there.
// node compare.mjs <old> <new> [-o compare.png] [--height 1080] [--sky 0.2] [--max-white 5] [--max-dark 0.12] [--max-green 0.5]
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { run } from './sheet.mjs';

const round = (x, digits) => +x.toFixed(digits);

/** Brightness goes from 0 to 1, shares are percent. `sky` is the upper part of the picture where green is counted. */
export function numbers(file, sky = 0.2) {
  const [width, height] = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file]).stdout.trim().split('x').map(Number);
  const p = run('ffmpeg', ['-v', 'error', '-i', file, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], 'buffer').stdout;
  const all = width * height, top = Math.max(1, Math.floor(height * sky)) * width;
  if (!all || p.length !== all * 3) throw new Error(`${file} is not one picture that ffmpeg can read.`);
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
  return Object.defineProperty({ file, width, height, whitePercent: round((100 * white) / all, 2), darkest: round(dark / 255, 3), greenSkyPercent: round((100 * green) / top, 2), mean: round(sum / all / 255, 3) }, 'pixels', { value: p });
}

export function compare(before, after, { out = 'compare.png', height, sky, limits = {} } = {}) {
  const pictures = [before, after].map((f) => numbers(resolve(f), sky)), [a, b] = pictures;
  const tall = Math.round((height ?? Math.min(a.height, b.height, 1080)) / 2) * 2;
  const fit = (i, more = '') => `[${i}:v]scale=-2:${tall},setsar=1,format=rgb24${more}[p${i}]`;
  run('ffmpeg', ['-v', 'error', '-y', '-i', a.file, '-i', b.file, '-filter_complex', `${fit(0, ',pad=iw+8:ih:0:0:white')};${fit(1)};[p0][p1]hstack`, '-frames:v', '1', '-update', '1', out]);
  const sameSize = a.width === b.width && a.height === b.height, p = a.pixels, q = b.pixels;
  let moved = 0; // a channel moved by more than 10 of 255: less is grain, a JPEG or the smoothing of edges
  if (sameSize) for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i] - q[i]) > 10 || Math.abs(p[i + 1] - q[i + 1]) > 10 || Math.abs(p[i + 2] - q[i + 2]) > 10) moved++;
  const over = Object.entries(limits).filter(([key, most]) => b[key] > most).map(([key, most]) => `${key} is ${b[key]}, the limit is ${most}`);
  return { ok: !over.length, out, over, sameSize, changedPercent: sameSize ? round((300 * moved) / p.length, 2) : null, pictures };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const usage = () => {
    console.error('Usage: node compare.mjs <old> <new> [-o compare.png] [--height 1080] [--sky 0.2] [--max-white percent] [--max-dark 0..1] [--max-green percent]');
    process.exit(2);
  };
  const text = { type: 'string' };
  const { values: v, positionals } = parseArgs({ allowPositionals: true, options: { out: { ...text, short: 'o' }, height: text, sky: text, 'max-white': text, 'max-dark': text, 'max-green': text } });
  const number = (name) => (v[name] === undefined ? undefined : v[name].trim() && Number(v[name]) >= 0 ? Number(v[name]) : usage());
  if (positionals.length !== 2) usage();
  const limits = { whitePercent: number('max-white'), darkest: number('max-dark'), greenSkyPercent: number('max-green') };
  for (const key in limits) if (limits[key] === undefined) delete limits[key];
  try {
    const report = compare(...positionals, { out: v.out, height: number('height'), sky: number('sky'), limits });
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } catch (e) { console.error(e.message); process.exit(1); }
}
