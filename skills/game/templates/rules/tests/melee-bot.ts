// Fighters for the tests of melee.ts and melee-boss.ts. Not a test itself.
import { BLOWS, type Fighter, type Wish } from '../src/melee.ts';
import { makeRng } from '../src/rng.ts';
import { STEP } from '../src/sim.ts';

/** Steps until he sees what happens, degrees he aims wrong at most, and the share of signs he answers. */
export interface Skill { late: number; off: number; reads: number }
export const EXPERT: Skill = { late: 12, off: 8, reads: 0.9 }, BEGINNER: Skill = { late: 27, off: 50, reads: 0.35 };
/** Gives back the copy that was handed in so many steps ago. */
export function delay<T>(late: number): (now: T) => T {
  const line: T[] = [];
  return (now) => { line.push(now); return line.length > late ? line.shift()! : line[0]; };
}
/** Strikes when the other is open or he is tired of waiting. His guard is up before a light blow comes. A heavy one he stops with a light one, or steps back. */
export function makeBot(skill: Skill, seed: number): (me: Fighter, foe: Fighter) => Wish {
  const random = makeRng(seed), seen = delay<Fighter>(skill.late);
  let wait = random() * 0.5, careful = random() < skill.reads, was = -1, sees = false;
  return (me, now) => {
    const foe = seen({ ...now }), dx = foe.x - me.x, dy = foe.y - me.y, far = Math.hypot(dx, dy) || 1, x = dx / far, y = dy / far, face = Math.atan2(dy, dx), w: Wish = { x: 0, y: 0, face, guard: false, act: '' };
    const b = foe.doing === 'blow' ? BLOWS[foe.blow] : undefined;
    if (b && (was < 0 || foe.at < was)) sees = random() < skill.reads; // Once for each blow.
    was = b ? foe.at : -1;
    if (me.doing === 'free') wait -= STEP;
    if (sees && far < 3 && b?.breaks && foe.at <= b.wind && me.doing === 'free') { sees = false; return { ...w, x: -x, y: -y, act: far < 1.9 ? 'light' : 'dodge' }; }
    if (far > 1.9) return { ...w, x, y, guard: careful && far < 3.5 };
    const open = foe.doing === 'reel' || (b?.breaks && foe.at > b.wind + b.hit);
    if (wait > 0 && !(open && sees)) return { ...w, guard: careful };
    if (me.doing !== 'free') return w;
    wait = random() * 0.6; careful = random() < skill.reads;
    return { ...w, face: face + (random() * 2 - 1) * skill.off * (Math.PI / 180), act: !open && (foe.guard > 0 || random() < 0.3) ? 'heavy' : 'light' };
  };
}
