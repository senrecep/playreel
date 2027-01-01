#!/usr/bin/env node
// Do palms, knees and soles lie on the ground that is drawn? It measures the skin and not the joint: a wrist can be at the right height while the hand hangs 5 cm in the air. Run it in the folder of a three.js game with the hook.
// node touch.mjs --parts hand_l,hand_r,calf_l,foot_l [start,slope,turn ...] [--keys KeyW,KeyC] [--seconds 4] [--round 1] [--off 0.03] [--fps 30] [--url http://...] [--query off=grain]
// A part is a bone, and then the skin that hangs mostly on it counts, or a mesh of that name. Without --parts it prints the names there are.
// For each view, with the --keys held: `deepest` is how far the part sinks into the ground (more than 30 is not seen), and `highest` how far it stays above it in the worst --round of so many seconds: every round of a gait puts it down once. In centimetres.
// Ends with 1 when one of them is more than --off metres. Write a scenario() for each: standing, going, going fast, turning, a slope up, down and across, hard ground, the edge between two grounds. Then run it with --fps 30, 60 and 144.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { look } from './eye.mjs';

/** Runs in the page: the lowest distance of each part to the ground, for each picture. */
export async function follow({ parts, ms, count }) {
  const E = __eye, bones = new Map(), meshes = new Map(), world = E.world();
  world.traverse((o) => { if (o.isSkinnedMesh) o.skeleton.bones.forEach((b, i) => { bones.set(b.name, [...bones.get(b.name) ?? [], [o, i]]); }); else if (o.isMesh && o.name) meshes.set(o.name, o); });
  const unknown = parts.filter((p) => !bones.has(p) && !meshes.has(p));
  if (!parts.length || unknown.length) return { unknown, names: [...bones.keys(), ...meshes.keys()] };
  /** Mesh and numbers of the corners of each part, at most 400 of them. */
  const skin = parts.map((name) => (bones.get(name) ?? [[meshes.get(name), -1]]).map(([o, bone]) => {
    const { position, skinIndex: who, skinWeight: much } = o.geometry.attributes, own = [];
    for (let i = 0; i < position.count; i++) {
      if (bone < 0) { own.push(i); continue; }
      let best = 0;
      for (let k = 1; k < 4; k++) if (much.getComponent(i, k) > much.getComponent(i, best)) best = k;
      if (who.getComponent(i, best) === bone) own.push(i);
    }
    return [o, own.filter((_, i) => i % Math.ceil(own.length / 400) === 0)];
  }));
  const empty = parts.filter((_, n) => !skin[n].some(([, own]) => own.length));
  if (empty.length) return { unknown: empty.map((p) => `${p} (no skin hangs mostly on it)`), names: [...bones.keys()] };
  // The ground is what is no part of him: neither in the same group, nor moving.
  const top = (o) => { while (o.parent && o.parent !== world) o = o.parent; return o; }, his = new Set(skin.flat().map(([o]) => top(o))), rows = [];
  E.still();
  for (let n = 0; n < count; n++) {
    await __GAME__.advance(ms);
    if (n === 2) E.still();
    rows.push(skin.map((list) => {
      let least = Infinity;
      for (const [o, own] of list) {
        o.updateWorldMatrix(true, false);
        const points = own.map((i) => o.getVertexPosition(i, o.position.clone()).applyMatrix4(o.matrixWorld)), low = points.reduce((a, b) => (b.y < a.y ? b : a));
        const ground = E.near(low.x, low.y, low.z, 1, (m) => his.has(top(m)));
        for (const p of points) least = Math.min(least, p.y - E.floor(ground, p.x, p.y + 0.3, p.z));
      }
      return least;
    }));
  }
  return { rows };
}

/** From the distances of one part in metres, one for each picture: the deepest, and the highest of the lowest in each round. */
export function contact(list, round) {
  let highest = -Infinity;
  for (let i = 0; i + round <= list.length; i++) highest = Math.max(highest, Math.min(...list.slice(i, i + round)));
  return { deepest: Math.max(0, -Math.min(...list)), highest: Math.max(0, highest) };
}

async function main() {
  const text = { type: 'string' }, { values: o, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['parts', 'keys', 'seconds', 'round', 'off', 'fps', 'url', 'query'].map((k) => [k, text])) });
  const [seconds, round, off, fps] = [['seconds', 4], ['round', 1], ['off', 0.03], ['fps', 30]].map(([k, d]) => Number(o[k] ?? d)), parts = o.parts?.split(',') ?? [], keys = o.keys?.split(',') ?? [];
  if (!(seconds >= round && round > 0 && off > 0 && fps > 0)) throw new Error('--seconds, --round, --off and --fps are numbers above 0, and --seconds holds one --round at least');
  const { page, go, close } = await look(o), rows = [];
  try {
    for (const view of (positionals.join(',') || 'start').split(',')) {
      await go(view);
      for (const key of keys) await page.keyboard.down(key);
      const { rows: seen, unknown, names } = await page.evaluate(follow, { parts, ms: 1000 / fps, count: Math.round(seconds * fps) });
      for (const key of keys) await page.keyboard.up(key);
      if (names) throw new Error(`${unknown.length ? `Not there: ${unknown.join(', ')}.` : 'Give --parts.'} There are: ${names.join(', ') || 'no names at all'}`);
      parts.forEach((part, n) => {
        const { deepest, highest } = contact(seen.map((r) => r[n]), Math.round(round * fps));
        rows.push({ view, part, 'deepest cm': +(deepest * 100).toFixed(1), 'highest cm': Number.isFinite(highest) ? +(highest * 100).toFixed(1) : 'no ground under it', good: deepest <= off && highest <= off });
      });
    }
  } finally { await close(); }
  console.table(rows);
  return rows.every((r) => r.good) ? 0 : 1;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
