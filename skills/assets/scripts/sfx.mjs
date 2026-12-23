#!/usr/bin/env node
// Retro sound effects as WAV files. Needs `npm i -D jsfxr@1.4.1` in the project and ffmpeg on the PATH.
// node sfx.mjs <preset> <output prefix> [--count 3] [--seed 1] [--peak=-3]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const PRESETS = ['pickupCoin', 'laserShoot', 'explosion', 'powerUp', 'hitHurt', 'jump', 'blipSelect', 'synth', 'tone', 'click', 'random'];
const options = { count: { type: 'string', default: '3' }, seed: { type: 'string', default: '1' }, peak: { type: 'string', default: '-3' } };
let parsed;
try { parsed = parseArgs({ allowPositionals: true, options }); } catch (e) { console.error(e.message); }
const { values: v, positionals: [preset, prefix] } = parsed ?? { positionals: [] };
if (!PRESETS.includes(preset) || !prefix) {
  console.error(`Usage: node sfx.mjs <${PRESETS.join(' | ')}> <output prefix> [--count 3] [--seed 1] [--peak=-3]`);
  process.exit(2);
}
let sfxr;
try { ({ sfxr } = createRequire(join(process.cwd(), 'x.js'))('jsfxr')); } catch {
  console.error('jsfxr is not installed here. Run: npm i -D jsfxr@1.4.1');
  process.exit(2);
}
// jsfxr reads Math.random. Seeding it makes the same command give the same sounds.
let a = Number(v.seed) >>> 0;
Math.random = () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const ffmpeg = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' });
  if (r.error || r.status !== 0) { console.error(r.error?.message ?? r.stderr); process.exit(1); }
  return r.stderr;
};
const temp = mkdtempSync(join(tmpdir(), 'sfx-'));
mkdirSync(dirname(resolve(prefix)), { recursive: true });
try {
  const base = sfxr.generate(preset);
  base.sample_size = 16;
  for (let i = 1; i <= Number(v.count); i++) {
    const raw = join(temp, `${i}.wav`);
    writeFileSync(raw, Buffer.from(sfxr.toWave(base).dataURI.split(',')[1], 'base64'));
    const loudest = Number(/max_volume: (-?[\d.]+) dB/.exec(ffmpeg(['-i', raw, '-af', 'volumedetect', '-f', 'null', '-']))?.[1] ?? 0);
    const out = `${prefix}_${i}.wav`;
    // Same peak for every variant, and a 5 ms fade in and out so nothing clicks.
    ffmpeg(['-i', raw, '-af', `volume=${Number(v.peak) - loudest}dB,afade=t=in:d=0.005,areverse,afade=t=in:d=0.005,areverse`, '-ac', '1', '-ar', '44100', '-c:a', 'pcm_s16le', out]);
    console.log(out);
    base.mutate();
  }
} finally { rmSync(temp, { recursive: true }); }
