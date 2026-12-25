#!/usr/bin/env node
// Finds places that flicker while the camera moves. For each block of the picture: the change over two frames, divided by the change over one.
// Steady motion goes twice as far in two frames, so it gives about 2. Noise and shimmer give about 1.
// Only for a slow, steady camera without film grain: a fast pan over fine detail also falls towards 1. Leave cuts out with --from and --to.
// A frame that repeats the one before it is left out: a game with 30 frames in a film of 60 would double every change and look steady.
// Not found: light that stays on or off for two or more different frames, because over two frames it changes twice as much, as motion does.
// A strongly compressed film smears its repeats, and then they are not seen: record in good quality.
// node flicker.mjs <video> [--from 2] [--to 5] [--below 1.35] [--least 0.5]
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/** Every frame of a video as small grey bytes, one after the other, so a long film does not fill the memory. */
export async function* frames(file, { width = 96, height = 54, from, to } = {}) {
  const cut = [...(from ? ['-ss', String(from)] : []), ...(to === undefined ? [] : ['-t', String(to - (from ?? 0))])];
  const child = spawn('ffmpeg', ['-nostdin', '-v', 'error', ...cut, '-i', file, '-an', '-vf', `scale=${width}:${height}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '', rest = Buffer.alloc(0);
  child.stderr.on('data', (text) => { said = (said + text).slice(-2000); });
  const end = once(child, 'close');
  end.catch(() => {}); // a missing ffmpeg is reported below
  const size = width * height;
  try {
    for await (const chunk of child.stdout) {
      rest = Buffer.concat([rest, chunk]);
      let at = 0;
      for (; at + size <= rest.length; at += size) yield Buffer.from(rest.subarray(at, at + size)); // a copy, so the caller may keep it
      rest = rest.subarray(at);
    }
    const [code] = await end;
    if (code !== 0) throw new Error(`ffmpeg failed: ${said.trim()}`);
  } finally { child.kill(); }
}

/** For each block of a small picture the mean difference between two frames, 0 to 255. */
export function difference(a, b, { width = 96, cols = 6, rows = 3 } = {}) {
  const sum = new Array(cols * rows).fill(0), wide = width / cols, high = a.length / width / rows;
  for (let i = 0; i < a.length; i++) sum[Math.floor(Math.floor(i / width) / high) * cols + Math.floor((i % width) / wide)] += Math.abs(a[i] - b[i]);
  return sum.map((s) => s / (wide * high));
}

/** `least` is the mean change per frame below which a block counts as still: the noise of the video format is not motion. */
export async function flicker(file, { from, to, below = 1.35, least = 0.5 } = {}) {
  const size = { width: 384, height: 216, cols: 16, rows: 9 }, blocks = size.cols * size.rows; // finer than for a stray frame, because shrinking hides shimmer
  const one = new Array(blocks).fill(0), two = new Array(blocks).fill(0);
  let before, last, count = 0, kept = 0, usual = 0;
  for await (const now of frames(file, { ...size, from, to })) {
    count++;
    const b = last && difference(last, now, size), most = b && Math.max(...b), mean = b && b.reduce((sum, d) => sum + d, 0) / blocks;
    // A repeat, compared with the last frame kept, so a very slow move still adds up. The video format repairs the picture a little while it stands.
    if (b && (most <= least || (most <= 2 * least && mean < usual / 4))) continue;
    if (b) usual = mean;
    if (before) {
      const a = difference(before, last, size), far = difference(before, now, size);
      for (let k = 0; k < blocks; k++) { one[k] += (a[k] + b[k]) / 2; two[k] += far[k]; }
    }
    before = last; last = now; kept++;
  }
  if (count < 10) throw new Error(`${count} frames are too few. Take a second or more of a slow camera move.`);
  if (kept > 1 && kept < 15) throw new Error(`Only ${kept} of ${count} frames differ from the one before. That is too few to judge: take a longer part.`);
  const moving = one.map((change, k) => ({ x: (k % size.cols) / size.cols, y: Math.floor(k / size.cols) / size.rows, change: change / (kept - 2), ratio: two[k] / change })).filter((b) => b.change > least);
  const low = moving.filter((b) => b.ratio < below).sort((a, b) => a.ratio - b.ratio), sum = (list) => list.reduce((a, b) => a + b, 0);
  const notes = moving.length ? [] : ['Nothing moves here, so nothing was judged.'];
  if (moving.length && kept < count) notes.push(`${count - kept} of ${count} frames repeat the one before and were left out.`);
  if (low.length > moving.length / 2) notes.push('Most of the moving picture is low. Film grain or a camera that is too fast does that too: turn grain off and move more slowly before you search for a fault.');
  return {
    ok: !low.length, notes, file, frames: count, repeats: count - kept, whole: moving.length ? +(sum(two) / sum(one)).toFixed(2) : null, moving: moving.length, blocks, low: low.length,
    look: low.slice(0, 8).map((b) => ({ ratio: +b.ratio.toFixed(2), change: +b.change.toFixed(1), leftPercent: Math.round(b.x * 100), topPercent: Math.round(b.y * 100) })), blockPercent: [100 / size.cols, +(100 / size.rows).toFixed(1)],
  };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = { type: 'string' }, usage = (why = '') => { console.error(`${why}Usage: node flicker.mjs <video> [--from s] [--to s] [--below 1.35] [--least 0.5]`); process.exit(2); };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { from: text, to: text, below: text, least: text } }); } catch (e) { usage(`${e.message}\n`); }
  const { values: v, positionals } = parsed;
  const options = Object.fromEntries(Object.entries(v).map(([key, value]) => [key, Number(value || NaN)]));
  if (positionals.length !== 1 || !Object.values(options).every((n) => n >= 0) || options.to <= (options.from ?? 0)) usage();
  try {
    const report = await flicker(positionals[0], options);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
