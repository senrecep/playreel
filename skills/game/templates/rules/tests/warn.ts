// Checks that a warned area hurts exactly where it is drawn. Run: node tests/warn.ts
import assert from 'node:assert/strict';
import type { Spot } from '../src/melee.ts';
import { makeRng } from '../src/rng.ts';
import { depth, inside, outline, stepDangers, type Area, type Danger } from '../src/warn.ts';

/** Is it in the drawn shape? Counts the edges to its right. */
const drawn = (loops: Spot[][], p: Spot) => loops.flatMap((loop) => loop.filter((a, i) => { const b = loop[(i + 1) % loop.length]; return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x; })).length % 2 === 1;
const random = makeRng(1), AREAS: Area[] = [{ shape: 'circle', r: 2.5 }, { shape: 'cone', r: 4, half: 60 }, { shape: 'cone', r: 3, half: 130 }, { shape: 'ring', r: 6, inner: 2.5 }];
for (const area of AREAS) {
  const at = { area, x: random() * 9, y: random() * 9, facing: random() * 6.28 }, loops = outline(at, 256), around = (p: Spot, r: number) => Array.from({ length: 48 }, (_, k) => inside(at, { x: p.x + r * Math.cos(k * 0.131), y: p.y + r * Math.sin(k * 0.131) }));
  let hit = 0, deepest = 0;
  for (let i = 0; i < 10000; i++) {
    const p = { x: at.x + random() * 14 - 7, y: at.y + random() * 14 - 7 }, hurts = inside(at, p);
    assert(hurts === drawn(loops, p) || around(p, 0.01).includes(!hurts), `${area.shape}: drawn and harm differ`);
    if (hurts && hit++ < 1500) while (around(p, deepest + 0.02).every(Boolean)) deepest += 0.02;
  }
  assert(hit > 500 && Math.abs(deepest - depth(area)) < 0.15, area.shape);
}
const landed: number[] = [];
let all: Danger[] = [{ area: AREAS[0], x: 0, y: 0, facing: 0, left: 0.9, warn: 0.9, hurts: 1 }];
for (let i = 1; i < 200; i++) all = stepDangers(all, () => landed.push(i));
assert(landed.length === 1 && Math.abs(landed[0] - 54) <= 1, 'it lands once, at its second');
