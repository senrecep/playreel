// One against hundreds: a swarm that runs at the player, a weapon that fires by itself, and a grid, so that nobody asks everybody.
import { makeRng } from './rng.ts';

/** Pixels and seconds. Starting values: tests/swarm.ts plays them. */
export const SWARM = {
  size: 2400, goal: 180, // Stay alive this long. The field is more than twice as wide as `away`, so there is always a side to come from.
  player: { speed: 210, round: 14, hp: 100 },
  foe: { speed: 70, faster: 0.4, round: 11, hp: 10, tougher: 0.11, hurts: 14 }, // `faster`, `tougher`: added each second. `hurts`: a second of touching one.
  come: { first: 3, more: 0.15, away: 620, most: 1200 }, // So many a second, so many more each second, so far from him, never more at once.
  shot: { every: 0.55, reach: 330, blast: 62, damage: 11 },
  drop: { near: 46, each: 8, stronger: 1.1 }, // The next level costs `each` times the level. The weapon then fires faster and hits harder, each by `stronger`.
  apart: 0.8, // The share of an overlap that a step takes away.
};

interface Spot { x: number; y: number }
/** Plain data, so it goes into a save as it is. */
export interface Swarm {
  phase: 'playing' | 'won' | 'lost'; time: number; random: number; nextId: number; player: Spot & { hp: number };
  foes: (Spot & { id: number; hp: number })[]; drops: Spot[]; level: number; picked: number; wait: number; due: number;
}
export interface Grid { cell: number; across: number; first: Int32Array; next: Int32Array; bodies: Spot[] }
const clamp = (v: number, low: number, high: number) => (v < low ? low : v > high ? high : v);
const line = (v: number, { cell, across }: Grid) => clamp(Math.floor(v / cell), 0, across - 1);

/** Sorts bodies into the square cells of a square field. Make it anew in each step. Who stands outside counts to the cell at the edge. */
export function makeGrid(bodies: Spot[], size: number, cell: number): Grid {
  const across = Math.ceil(size / cell), grid = { cell, across, first: new Int32Array(across * across).fill(-1), next: new Int32Array(bodies.length), bodies };
  bodies.forEach((b, i) => { const at = line(b.y, grid) * across + line(b.x, grid); grid.next[i] = grid.first[at]; grid.first[at] = i; });
  return grid;
}
/** Calls `visit` for everybody nearer than `reach`, the one who asks too. Any reach is right. A cell as large as the usual reach is quickest. */
export function near(grid: Grid, x: number, y: number, reach: number, visit: (i: number, far: number) => void): void {
  const right = line(x + reach, grid), low = line(y + reach, grid);
  for (let r = line(y - reach, grid); r <= low; r++) for (let c = line(x - reach, grid); c <= right; c++) {
    for (let i = grid.first[r * grid.across + c]; i >= 0; i = grid.next[i]) {
      const dx = grid.bodies[i].x - x, dy = grid.bodies[i].y - y, far = Math.sqrt(dx * dx + dy * dy);
      if (far < reach) visit(i, far);
    }
  }
}
/** How far each one is pushed out of the others. All look at the same moment, so nobody has to be first. */
export function pushes(grid: Grid, space: number): Spot[] {
  return grid.bodies.map((a, i) => {
    const out = { x: 0, y: 0 };
    near(grid, a.x, a.y, space, (k, far) => {
      if (k === i) return;
      const give = (space - far) / 2; // Two on the same spot have no direction, so the earlier one goes left.
      out.x += far ? ((a.x - grid.bodies[k].x) / far) * give : i < k ? -give : give;
      out.y += far ? ((a.y - grid.bodies[k].y) / far) * give : 0;
    });
    return out;
  });
}

export const createSwarm = (seed: number): Swarm => ({
  phase: 'playing', time: 0, random: seed, nextId: 1, player: { x: SWARM.size / 2, y: SWARM.size / 2, hp: SWARM.player.hp }, foes: [], drops: [], level: 1, picked: 0, wait: 0, due: 0,
});

/** One step, with the stick at `x`, `y`. Returns where a shot struck, for the picture. All else can be read from the state. */
export function stepSwarm(s: Swarm, x: number, y: number, dt: number): Spot | undefined {
  if (s.phase !== 'playing') return;
  const { size, player, foe, come, shot, drop } = SWARM, me = s.player, random = makeRng(s.random), go = (player.speed * dt) / Math.max(1, Math.hypot(x, y));
  s.time += dt;
  me.x = clamp(me.x + x * go, player.round, size - player.round);
  me.y = clamp(me.y + y * go, player.round, size - player.round);

  for (s.due += (come.first + come.more * s.time) * dt; s.due >= 1; s.due--) {
    let at = { x: -1, y: -1 };
    while (Math.min(at.x, at.y) < 0 || Math.max(at.x, at.y) > size) { const turn = random() * Math.PI * 2; at = { x: me.x + Math.cos(turn) * come.away, y: me.y + Math.sin(turn) * come.away }; }
    if (s.foes.length < come.most) s.foes.push({ id: s.nextId++, ...at, hp: foe.hp + foe.tougher * s.time });
  }
  s.random = random.state();

  const away = pushes(makeGrid(s.foes, size, foe.round * 2), foe.round * 2), pace = (foe.speed + foe.faster * s.time) * dt;
  s.foes.forEach((f, i) => {
    const dx = me.x - f.x, dy = me.y - f.y, part = Math.min(1, pace / (Math.hypot(dx, dy) || 1));
    f.x += dx * part + away[i].x * SWARM.apart;
    f.y += dy * part + away[i].y * SWARM.apart;
  });

  const grid = makeGrid(s.foes, size, shot.blast), power = drop.stronger ** (s.level - 1);
  let struck: Spot | undefined, least = Infinity;
  near(grid, me.x, me.y, player.round + foe.round, () => { me.hp -= foe.hurts * dt; });
  if ((s.wait -= dt) <= 0) {
    near(grid, me.x, me.y, shot.reach, (i, far) => { if (far < least) { least = far; struck = { x: s.foes[i].x, y: s.foes[i].y }; } });
    if (struck) { near(grid, struck.x, struck.y, shot.blast, (i) => { s.foes[i].hp -= shot.damage * power; }); s.wait = shot.every / power; }
  }
  s.foes = s.foes.filter((f) => f.hp > 0 || !s.drops.push({ x: f.x, y: f.y }));
  s.drops = s.drops.filter((d) => {
    if (Math.hypot(d.x - me.x, d.y - me.y) >= drop.near) return true;
    if (++s.picked >= drop.each * s.level) { s.picked = 0; s.level++; }
    return false;
  });
  if (me.hp <= 0) s.phase = 'lost'; else if (s.time >= SWARM.goal) s.phase = 'won';
  return struck;
}
