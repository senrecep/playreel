#!/usr/bin/env node
// Finds bad motion in positions per frame. ../references/motion.md describes the file and what to do about each problem.
// node motion.mjs walk.json [--jump 0.25] [--slide 0.01] [--ratio 0.1]
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const sub = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const long = (a) => Math.hypot(...a);
const round = (x) => +x.toFixed(3);
const isPoint = (p, n) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);

function read({ fps, height, points: tracks, planted = {}, expected = [], body, speed, loop = false }) {
  const need = (yes, text) => { if (!yes) throw new Error(text); };
  need(fps > 0, 'fps is missing: pictures in a second.');
  need(height > 0, 'height is missing: that of the hero, in the unit of the positions.');
  need(tracks && Object.keys(tracks).length, 'points is empty.');
  const frames = Object.values(tracks)[0].length, wide = Object.values(tracks)[0][0]?.length;
  need(frames >= 5 && wide >= 2, 'A point needs five frames or more, each [x, y] or [x, y, z].');
  for (const [name, points] of Object.entries(tracks)) {
    need(points.length === frames, `${name} has ${points.length} frames, the first point has ${frames}.`);
    const bad = points.findIndex((p) => !isPoint(p, wide));
    need(bad < 0, `${name} has no usable position in frame ${bad}.`);
  }
  need(body === undefined || tracks[body], `body names ${body}, which is not in points.`);
  need(speed === undefined || (speed > 0 && body === undefined), 'speed is a number above 0, for a clip that walks on the spot. Then leave body out.');
  need(Array.isArray(expected) && expected.every(Number.isFinite), 'expected is a list of seconds.');
  const spans = Object.entries(planted).flatMap(([name, list]) => {
    need(tracks[name], `planted names ${name}, which is not in points.`);
    return list.map(([from, to]) => {
      const first = Math.ceil(from * fps - 1e-6), last = Math.floor(to * fps + 1e-6);
      need(first >= 0 && last < frames && last > first, `${name} cannot stand from ${from} to ${to} s: that does not fit the ${round((frames - 1) / fps)} s of the file.`);
      return { name, from, to, first, last };
    });
  });
  return { fps, height, tracks, expected, body, speed, loop, frames, spans };
}

export function motion(data, { jump = 0.25, slide = 0.01, ratio = 0.1 } = {}) {
  const { fps, height, tracks, expected, body, speed, loop, frames, spans } = read(data);
  const problems = [], report = {};
  for (const [name, points] of Object.entries(tracks)) {
    const v = points.slice(1).map((p, i) => sub(p, points[i])), n = v.length;   // way in one frame
    const top = Math.max(...v.map(long));
    report[name] = { topSpeed: round(top * fps) };
    // Nobody sees a small change: motion capture has many of them. Half the height of the hero per second is the least that counts.
    const least = Math.max(jump, (height * 0.5) / fps / top);
    if (top * fps < height * 0.02) { report[name].still = true; if (!loop) continue; }   // a tremble of nothing would be 100 percent
    // Change of way at frame i. In a loop frame 0 comes after the last one.
    const change = (i) => (loop ? sub(v[((i % n) + n) % n], v[(((i - 1) % n) + n) % n]) : sub(v[i], v[i - 1]));
    // A smooth curve changes by about as much in the frames beside it, also when it is fast. A corner, a skip or a shake does not.
    const rough = (i) => { const c = change(i), a = change(i - 1), b = change(i + 1); return top && long(c.map((x, k) => x - (a[k] + b[k]) / 2)) / top; };
    const landings = spans.filter((s) => s.name === name).flatMap((s) => [s.first, s.last]);
    const wanted = (i) => expected.some((t) => Math.abs(i - t * fps) <= 2) || landings.some((f) => Math.abs(i - f) <= 2);
    let worst;
    const close = () => { if (worst) problems.push(`${name}: speed jumps at ${round(worst.i / fps)} s (frame ${worst.i}) by ${Math.round(worst.r * 100)}% of its top speed`); worst = undefined; };
    for (let i = 2; i < n - 1; i++) {
      const r = rough(i);
      if (r > least && !wanted(i)) { if (!(worst?.r >= r)) worst = { i, r }; } else close();
    }
    close();
    if (loop) {
      const gap = long(sub(points.at(-1), points[0])), hitch = report[name].still ? 0 : Math.max(rough(-1), rough(0), rough(1));
      report[name].seam = { gap: round(gap), speedJump: round(hitch) };
      if (gap > slide * height) problems.push(`${name}: the loop ends ${round(gap)} away from its start`);
      if (hitch > least) problems.push(`${name}: speed jumps by ${Math.round(hitch * 100)}% of its top speed where the loop starts again`);
    }
  }
  if (Object.values(report).every((t) => t.still)) problems.push('Nothing moves. Does the recording advance the game?');

  const stands = spans.map(({ name, from, to, first, last }) => {
    const points = tracks[name].slice(first, last + 1), way = sub(points.at(-1), points[0]), found = { name, from, to };
    if (!speed) {
      found.slide = round(Math.max(...points.map((p) => long(sub(p, points[0])))));
      if (found.slide > slide * height) problems.push(`${name}: slides ${found.slide} between ${from} and ${to} s, the limit is ${round(slide * height)}`);
    }
    // How fast the planted foot goes back under the body, against how fast the body goes on. 1 is right.
    const ahead = body && body !== name && sub(tracks[body][last], tracks[body][first]);
    if (speed) found.ratio = round((long(way) * fps) / (last - first) / speed);
    else if (ahead && long(ahead) * fps > height * 0.1 * (last - first)) found.ratio = round(dot(sub(ahead, way), ahead) / dot(ahead, ahead));
    if (Math.abs(found.ratio - 1) > ratio) problems.push(`${name}: from ${from} to ${to} s the planted foot moves at ${found.ratio} of the speed of the body`);
    return found;
  });
  return { ok: !problems.length, problems, seconds: round((frames - 1) / fps), points: report, planted: stands };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = { type: 'string' }, usage = (why = '') => { console.error(`${why}Usage: node motion.mjs walk.json [--jump 0.25] [--slide 0.01] [--ratio 0.1]`); process.exit(2); };
  let parsed;
  try { parsed = parseArgs({ allowPositionals: true, options: { jump: text, slide: text, ratio: text } }); } catch (e) { usage(`${e.message}\n`); }
  const { values: v, positionals } = parsed;
  const limits = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)]));
  if (positionals.length !== 1 || !Object.values(limits).every((x) => x > 0)) usage();
  try {
    const report = motion(JSON.parse(readFileSync(positionals[0], 'utf8')), limits);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.ok ? 0 : 1;
  } catch (e) { console.error(e.message); process.exit(1); }
}
