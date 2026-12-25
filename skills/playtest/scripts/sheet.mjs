#!/usr/bin/env node
// One picture from many frames, so motion can be judged at a glance.
// node sheet.mjs <video | folder of images> [-o sheet.png] [--match burst_] [--count 12] [--cols 4] [--width 320] [--from 2.0] [--to 3.0]
import { spawnSync } from 'node:child_process';
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export function run(command, args, encoding = 'utf8') {
  const r = spawnSync(command, args, { encoding, maxBuffer: 1 << 28 });
  if (r.error) throw new Error(`Cannot run ${command}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${command} failed:\n${String(r.stderr).trim().split('\n').slice(-8).join('\n')}`);
  return r;
}

export function sheet(input, { out = 'sheet.png', match = '', count = 12, cols = 4, width = 320, from, to } = {}) {
  const source = resolve(input);
  const grid = (n) => `tile=${Math.min(cols, n)}x${Math.ceil(n / Math.min(cols, n))}:padding=4:color=white`;
  if (!statSync(source).isDirectory()) {
    const length = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', source]).stdout);
    const start = from ?? 0;
    const span = (to ?? length) - start;
    if (!(span > 0)) throw new Error(`Nothing between ${start} s and ${to ?? length} s: the video is ${length} s long.`);
    run('ffmpeg', ['-v', 'error', '-y', '-ss', String(start), '-t', String(span), '-i', source,
      '-vf', `fps=${count / span}:round=down,scale=${width}:-2,${grid(count)}`, '-frames:v', '1', '-update', '1', out]);
    return { out, frames: count, everySeconds: +(span / count).toFixed(3) };
  }
  const all = readdirSync(source).filter((f) => /\.(png|jpe?g|webp)$/i.test(f) && f.startsWith(match)).sort();
  if (!all.length) throw new Error(`No images starting with "${match}" in ${source}`);
  const n = Math.min(count, all.length);
  const picked = Array.from({ length: n }, (_, i) => all[n === 1 ? 0 : Math.round((i * (all.length - 1)) / (n - 1))]);
  // The first picture gives the shape of a tile. Others get a border, so pictures of different sizes work together.
  const [w, h] = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', join(source, picked[0])]).stdout.trim().split('x').map(Number);
  const size = `${width}:${Math.round((width * h) / w / 2) * 2}`;
  const fit = picked.map((_, i) => `[${i}:v]scale=${size}:force_original_aspect_ratio=decrease,pad=${size}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=rgb24[p${i}]`);
  run('ffmpeg', ['-v', 'error', '-y', ...picked.flatMap((f) => ['-i', join(source, f)]),
    '-filter_complex', `${fit.join(';')};${picked.map((_, i) => `[p${i}]`).join('')}concat=n=${n}:v=1,${grid(n)}`, '-frames:v', '1', '-update', '1', out]);
  return { out, frames: n, first: picked[0], last: picked.at(-1) };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = { type: 'string' }, usage = (why = '') => {
    console.error(`${why}Usage: node sheet.mjs <video | folder> [-o sheet.png] [--match prefix] [--count 12] [--cols 4] [--width 320] [--from s] [--to s]`);
    process.exit(2);
  };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { out: { ...text, short: 'o' }, match: text, count: text, cols: text, width: text, from: text, to: text } }); } catch (e) { usage(`${e.message}\n`); }
  const { values: v, positionals } = parsed;
  if (positionals.length !== 1) usage();
  const number = (x) => (x === undefined ? undefined : Number(x));
  try {
    console.log(JSON.stringify(sheet(positionals[0], {
      out: v.out, match: v.match, count: number(v.count), cols: number(v.cols), width: number(v.width), from: number(v.from), to: number(v.to),
    })));
  } catch (e) { console.error(e.message); process.exit(1); }
}
