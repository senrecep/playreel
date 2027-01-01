// One big foe, one hero. Its legs are fighters of melee.ts, its attacks are areas of warn.ts.
import { judge, makeFighter, move, stepMelee, suffer, type Fighter, type MeleeEvent, type Wish } from './melee.ts';
import { makeRng } from './rng.ts';
import { STEP } from './sim.ts';
import { inside, stepDangers, type Area, type Danger } from './warn.ts';

export const BOSS = {
  arena: 11, walk: 3.6,             // Its radius, and the speed of the hero.
  health: 300, leg: 42, goes: 1.5, turns: 1.3,
  legs: 4, legAt: 1.5, legsDown: 3, kneels: 5, // With so many legs gone it kneels for so long, and only then its body can be hurt.
};
/** Used when the hero is `from` to `to` metres away. `there`: where he stands. After it the foe stands still for `rest`. */
export interface Attack { area: Area; warn: number; rest: number; hurts: number; from: number; to: number; there?: true }
export const ATTACKS: Record<string, Attack> = {
  sweep: { area: { shape: 'cone', r: 4.2, half: 70 }, warn: 1.1, rest: 0.8, hurts: 22, from: 0, to: 4.5 },
  slam: { area: { shape: 'circle', r: 2.2 }, warn: 1.1, rest: 0.9, hurts: 30, from: 0, to: 14, there: true },
  ring: { area: { shape: 'ring', r: 6.5, inner: 2.4 }, warn: 1.1, rest: 0.9, hurts: 25, from: 2, to: 8 }, // One way out is towards it.
};
export interface Arena { hero: Fighter; body: Fighter; legs: Fighter[]; dangers: Danger[]; mode: 'walks' | 'strikes' | 'kneels'; /** Seconds of it. */ left: number; phase: 'playing' | 'won' | 'lost'; time: number; rng: number }
export type ArenaEvent = MeleeEvent | { type: 'warn'; attack: string } | { type: 'land' | 'kneels' | 'rises' | 'won' | 'lost' };

const shell = { half: 180, tell: 'legs-first' }, big = (hp: number): Partial<Fighter> => ({ hp, steady: true, owns: [] });
export const makeArena = (seed: number): Arena => ({
  hero: makeFighter('hero', 'hero', -7, 0), body: makeFighter('body', 'foe', 0, 0, { ...big(BOSS.health), facing: Math.PI, wide: 1, armour: shell }),
  legs: Array.from({ length: BOSS.legs }, (_, i) => makeFighter(`leg${i}`, 'foe', 0, 0, big(BOSS.leg))), dangers: [], mode: 'walks', left: 1.5, phase: 'playing', time: 0, rng: seed,
});
const roll = (a: Arena) => { const random = makeRng(a.rng), value = random(); a.rng = random.state(); return value; };

export function stepArena(a: Arena, wish: Wish, emit: (e: ArenaEvent) => void): void {
  if (a.phase !== 'playing') return;
  const { hero, body, legs } = a;
  a.time += STEP; a.left -= STEP;
  legs.forEach((leg, i) => { const turn = body.facing + ((i + 0.5) * 2 * Math.PI) / BOSS.legs; leg.x = body.x + Math.cos(turn) * BOSS.legAt; leg.y = body.y + Math.sin(turn) * BOSS.legAt; });
  stepMelee([hero, body, ...legs], { hero: wish }, emit);
  move(hero, wish, BOSS.walk);
  const out = Math.min(1, BOSS.arena / Math.hypot(hero.x, hero.y)), near = body.wide + hero.wide;
  hero.x *= out; hero.y *= out;
  let dx = hero.x - body.x, dy = hero.y - body.y;
  const away = Math.hypot(dx, dy) || 1e-9;
  if (away < near) { hero.x = body.x + (dx *= near / away); hero.y = body.y + (dy *= near / away); }

  a.dangers = stepDangers(a.dangers, (d) => {
    emit({ type: 'land' });
    if (hero.mercy <= 0 && inside(d, hero)) suffer(hero, body, judge(hero, body, true), { hurts: d.hurts, shoves: 6, stuns: 0.5 }, 'body', emit);
  });
  if (a.mode !== 'kneels' && legs.filter((leg) => leg.hp <= 0).length >= BOSS.legsDown) {
    a.mode = 'kneels'; a.left = BOSS.kneels; a.dangers = []; delete body.armour; emit({ type: 'kneels' });
  } else if (a.mode === 'kneels' && a.left <= 0) {
    a.mode = 'walks'; a.left = 0.8; body.armour = shell; for (const leg of legs) leg.hp = BOSS.leg; emit({ type: 'rises' });
  } else if (a.mode === 'strikes' && a.left <= 0) { a.mode = 'walks'; a.left = 0.4 + roll(a) * 0.9; } else if (a.mode === 'walks') {
    const off = Math.atan2(dy, dx) - body.facing, turn = Math.atan2(Math.sin(off), Math.cos(off));
    body.facing += Math.sign(turn) * Math.min(Math.abs(turn), BOSS.turns * STEP);
    if (away > 2.5) { body.x += Math.cos(body.facing) * BOSS.goes * STEP; body.y += Math.sin(body.facing) * BOSS.goes * STEP; }
    const can = Object.keys(ATTACKS).filter((name) => away >= ATTACKS[name].from && away <= ATTACKS[name].to);
    if (a.left <= 0 && can.length) {
      const attack = can[Math.floor(roll(a) * can.length)], { area, warn, rest, hurts, there } = ATTACKS[attack], { x, y } = there ? hero : body;
      a.mode = 'strikes'; a.left = warn + rest;
      a.dangers.push({ area, x, y, facing: body.facing, left: warn, warn, hurts }); // Its place is fixed from here on.
      emit({ type: 'warn', attack });
    }
  }
  if (body.hp <= 0 || hero.hp <= 0) { a.phase = hero.hp > 0 ? 'won' : 'lost'; a.dangers = []; emit({ type: a.phase }); }
}
