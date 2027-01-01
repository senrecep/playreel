#!/usr/bin/env node
// Does what stops the player agree with what he sees? Walkers go about at random in the running game with real keys and look at the drawn triangles around them. Run it in the folder of a three.js game with the hook.
// node walls.mjs [start,scenario ...] [--keys KeyW,KeyA,KeyS,KeyD] [--hold ShiftLeft] [--legs 40] [--seconds 6] [--at player] [--seed 1] [--body 0.25] [--step 0.35] [--tall 1.6] [--url http://...] [--query off=grain]
// An INVISIBLE WALL: he stops with the key held, or is turned aside from one moment to the next, and that way nothing is drawn within a hand of his body and for 0.9 m between his step and his head, and the ground goes on.
// WALKS THROUGH: on his way something drawn went through the middle of his body.
// --at is the way to the place of the player in state(), with x and z in the metres of the picture. Every view has --legs walks of up to --seconds each. Ends with 1 when it found something.
// Nobody judges this for you: the edge of the world is an invisible wall too, and through a bush or a coin one may walk. Not seen: skinned and batched meshes, glass, what a shader moves, what has moved once (a door, a cart), ground steeper than 37 degrees.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { look } from './eye.mjs';

/** Runs in the page with the keys held: lets him walk until he stops or the time is over, and says what he met. */
export async function walk({ at, seconds, body, step, tall }) {
  const E = __eye, PART = 125, AHEAD = 0.9, STEEP = 0.75, found = [];
  let toward;
  const place = async (ms) => { const s = await __GAME__.advance(ms), p = at.split('.').reduce((o, k) => o?.[k], s); if (!Number.isFinite(p?.x) || !Number.isFinite(p?.z)) throw new Error(`state().${at} has no x and z: give the way to the place of the player with --at`); return { ...p, over: 'phase' in s && s.phase !== 'playing' }; };
  let was = await place(0), still = 0, before = null, turned = null;
  E.still();
  for (let t = 0; t < seconds * 1000 && !was.over; t += PART) {
    const now = await place(PART), dx = now.x - was.x, dz = now.z - was.z, far = Math.hypot(dx, dz);
    was = now;
    E.still(); // what moved is he, or something else that is no part of the place
    const near = E.near(now.x, now.y ?? 0, now.z, now.y === undefined ? 500 : 3), foot = E.floor(near, now.x, now.y === undefined ? Infinity : now.y + step + 0.15, now.z), band = { low: foot + step, high: foot + tall };
    if (!Number.isFinite(foot)) continue; // in the air, or the ground is not drawn
    /** Could he go on that way, for all that is drawn? */
    const free = (way) => {
      const ground = [foot]; // No step higher than his, and no steeper than STEEP all in all.
      for (const d of [0.3, 0.6, AHEAD]) ground.push(E.floor(near, now.x + way[0] * d, ground.at(-1) + step, now.z + way[1] * d));
      const rise = (ground[3] - foot) / AHEAD;
      return Math.abs(rise) < STEEP && ground.every((h, i) => !i || ground[i - 1] - h < step)
        && !E.inBox(near, now.x, now.z, ...way, { from: -body - 0.15, to: body + 0.15, half: body + 0.15, rise, ...band }) && !E.inBox(near, now.x, now.z, ...way, { from: 0, to: AHEAD, half: body, rise, ...band });
    };
    const wall = (way) => { if (free(way)) found.push({ what: 'INVISIBLE WALL', x: now.x, y: foot, z: now.z, toward: way, thing: '' }); };
    if (far > 0.05) {
      toward = [dx / far, dz / far]; still = 0;
      // More than 5 m at once is a new place and no way.
      const thing = far < 5 && E.inBox(near, now.x, now.z, ...toward, { from: -far, to: 0, half: 0.05, low: band.low + 0.1, high: band.high - 0.1 });
      if (thing) found.push({ what: 'WALKS THROUGH', x: now.x, y: foot, z: now.z, toward, thing: E.nameOf(thing) });
      // Along a wall he slides on, and what he lost of his way points into it. In the first half second he still turns to the new key.
      // It counts when he is still slower a moment later: a stumble is no wall.
      if (turned && far < 0.9 * turned.full) wall(turned.way);
      turned = null;
      if (before) { const lost = [before.dx - dx, before.dz - dz], much = Math.hypot(...lost), full = Math.hypot(before.dx, before.dz); if (much > 0.3 * full && far < 0.9 * full) turned = { full, way: lost.map((v) => v / much) }; }
      before = t >= 500 ? { dx, dz } : null;
      continue;
    }
    before = turned = null;
    if (far > 0.01 || ++still < 3 || !toward) continue;
    wall(toward);
    break;
  }
  return { found, over: was.over, x: was.x, z: was.z };
}

/** The same place is told once, with how often it was met. */
export function places(found) {
  const all = new Map();
  for (const f of found) {
    const key = `${f.what} ${Math.round(f.x)} ${Math.round(f.z)} ${f.thing}`, row = all.get(key);
    if (row) row.times++; else all.set(key, { what: f.what, x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2), toward: f.toward.map((v) => +v.toFixed(2)).join(' '), thing: f.thing, view: f.view, times: 1 });
  }
  return [...all.values()].sort((a, b) => a.what.localeCompare(b.what) || b.times - a.times);
}

async function main() {
  const text = { type: 'string' }, { values: o, positionals } = parseArgs({ allowPositionals: true, options: Object.fromEntries(['keys', 'hold', 'legs', 'seconds', 'at', 'seed', 'body', 'step', 'tall', 'url', 'query'].map((k) => [k, text])) });
  const keys = (o.keys ?? 'KeyW,KeyA,KeyS,KeyD').split(','), hold = o.hold?.split(',') ?? [], [legs, seconds, seed, body, step, tall] = [['legs', 40], ['seconds', 6], ['seed', 1], ['body', 0.25], ['step', 0.35], ['tall', 1.6]].map(([k, d]) => Number(o[k] ?? d));
  if (![legs, seconds, seed, body, step, tall].every((n) => n > 0)) throw new Error('--legs, --seconds, --seed, --body, --step and --tall are numbers above 0');
  let dice = seed; const random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  const { page, go, close } = await look(o), found = [];
  let metres = 0;
  try {
    for (const view of (positionals.join(',') || 'start').split(',')) {
      await go(view);
      let from;
      for (let leg = 0; leg < legs; leg++) {
        const first = Math.floor(random() * keys.length), held = [...hold, keys[first], ...(random() < 0.4 ? [keys[(first + 1) % keys.length]] : [])];
        for (const key of held) await page.keyboard.down(key);
        const met = await page.evaluate(walk, { at: o.at ?? 'player', seconds: 1 + random() * (seconds - 1), body, step, tall });
        for (const key of held) await page.keyboard.up(key);
        found.push(...met.found.map((f) => ({ ...f, view })));
        if (from) metres += Math.hypot(met.x - from.x, met.z - from.z);
        from = met;
        if (met.over) { await go(view); from = undefined; }
      }
    }
  } finally { await close(); }
  if (metres < legs) throw new Error(`The walkers came only ${metres.toFixed(1)} m far, so this proves nothing. Do --keys move him, and is the game running after the view?`);
  const rows = places(found);
  if (rows.length) console.table(rows);
  console.log(`${metres.toFixed(0)} m between the ends of the walks, ${rows.length} places to look at.`);
  return rows.length ? 1 : 0;
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
