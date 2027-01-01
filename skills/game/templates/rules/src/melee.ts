// Fighting hand to hand: wind-up, hit and recovery as data, guard, parry, dodge, armour. For any number of fighters, in the page or on a server.
import { STEP } from './sim.ts';

export interface Spot { x: number; y: number }
/** Seconds until it lands, in which it lands, and until he is free. Metres from his middle to the edge of the other, degrees to each side. */
export interface Blow {
  wind: number; hit: number; rest: number; reach: number; half: number; hurts: number; /** Metres a second it throws the other. */ shoves: number;
  /** Seconds the other can do nothing. Not less than hit + rest, or who is hit strikes first again. */ stuns: number;
  /** Goes through a guard, but not through a parry. */ breaks?: true;
}
/** Starting values. A weapon is two rows here, and who has it names them in `owns`. */
export const BLOWS: Record<string, Blow> = {
  light: { wind: 0.2, hit: 0.1, rest: 0.3, reach: 1.8, half: 50, hurts: 14, shoves: 2, stuns: 0.45 },
  heavy: { wind: 0.5, hit: 0.12, rest: 0.45, reach: 2.1, half: 35, hurts: 30, shoves: 5, stuns: 0.6, breaks: true },
};
export const MELEE = {
  half: 70,                // Degrees to each side that a guard covers.
  parry: 0.15, again: 0.4, // A younger guard turns a blow aside. The next can only after `again`, or fluttering the key is best.
  opened: 1,               // Seconds in which who was parried can do nothing.
  dodge: 0.45, slips: 0.25, leap: 7, // Its length, how long nothing hits him in it, metres a second at its start.
  mercy: 0.15,             // Seconds he is free and not struck after each hit, or a group holds him for ever.
  keep: 0.25,              // A press that comes too early waits so long.
  vain: 3,                 // After so many blows on armour the game says how it is beaten.
};

export interface Fighter extends Spot {
  id: string; /** Those of one side do not strike each other. */ side: string; facing: number; hp: number; /** Metres from middle to edge. */ wide: number; owns: string[];
  doing: 'free' | 'blow' | 'dodge' | 'reel'; blow: string; /** Seconds in it, of how many. */ at: number; lasts: number;
  /** Seconds the guard is up. */ guard: number; again: number; mercy: number; /** Seconds in which nobody strikes him. His own blow ends it. */ truce: number;
  next: string; keep: number; /** Whom this blow has met. */ struck: string[]; vain: number; /** What throws him, metres a second. */ vx: number; vy: number;
  /** Nothing gets through so many degrees to each side. `tell`: the key of the line that says how he is beaten. */ armour?: { half: number; tell: string };
  /** Too big to stagger. */ steady?: true;
}
/** `act` is a press and no held key: a name from `owns`, 'dodge' or ''. */
export interface Wish extends Spot { face: number; guard: boolean; act: string }
export type How = 'hit' | 'blocked' | 'parried' | 'dodged' | 'armour';
export type MeleeEvent = { type: 'swing'; by: string; blow: string } | { type: 'struck'; by: string; at: string; how: How } | { type: 'dead'; by: string; at: string } | { type: 'hint'; by: string; tell: string };

export const makeFighter = (id: string, side: string, x: number, y: number, more: Partial<Fighter> = {}): Fighter => ({
  id, side, x, y, facing: 0, hp: 100, wide: 0.35, owns: ['light', 'heavy'], doing: 'free', blow: '', at: 0, lasts: 0, guard: 0, again: 0, mercy: 0, truce: 0, next: '', keep: 0, struck: [], vain: 0, vx: 0, vy: 0, ...more,
});
const rad = Math.PI / 180, towards = (a: Spot, b: Spot) => Math.atan2(b.y - a.y, b.x - a.x), apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** One step for all. Every blow is judged against the same moment and only then does anything happen: the place in the list helps nobody. `was`: where the striker saw the other, for a server. */
export function stepMelee(all: Fighter[], wishes: Record<string, Wish>, emit: (e: MeleeEvent) => void, was: (by: Fighter, at: Fighter) => Spot = (_, t) => t): void {
  for (const f of all) if (f.hp > 0) act(f, wishes[f.id], emit);
  const landed = all.flatMap((f) => {
    const b = BLOWS[f.blow];
    if (f.hp <= 0 || f.doing !== 'blow' || f.at <= b.wind || f.at > b.wind + b.hit) return [];
    const met = all.filter((t) => {
      if (t.hp <= 0 || t.side === f.side || t.mercy > 0 || t.truce > 0 || f.struck.includes(t.id)) return false;
      const at = was(f, t), far = Math.hypot(at.x - f.x, at.y - f.y);
      return far <= b.reach + t.wide && apart(towards(f, at), f.facing) <= b.half * rad + Math.asin(Math.min(1, t.wide / far));
    }).map((t) => ({ f, t, b, how: judge(t, f, !!b.breaks) }));
    f.struck.push(...met.map((m) => m.t.id));
    return met.some((m) => m.how !== 'armour') ? met.filter((m) => m.how !== 'armour') : met;
  });
  for (const { f, t, b, how } of landed) {
    suffer(t, f, how, b, f.id, emit);
    if (how === 'parried') reel(f, MELEE.opened);
    if (how === 'hit') f.vain = 0;
    if (how === 'armour' && ++f.vain === MELEE.vain) emit({ type: 'hint', by: f.id, tell: t.armour!.tell });
  }
}

function act(f: Fighter, w: Wish | undefined, emit: (e: MeleeEvent) => void): void {
  f.again -= STEP; f.mercy -= STEP; f.truce -= STEP; f.at += STEP;
  f.vx *= 1 - 7 * STEP; f.vy *= 1 - 7 * STEP;
  if (w?.act && (w.act === 'dodge' || f.owns.includes(w.act))) { f.next = w.act; f.keep = MELEE.keep; } else if ((f.keep -= STEP) <= 0) f.next = '';
  if (f.at >= f.lasts) f.doing = 'free';
  const free = f.doing === 'free';
  if (free && w) f.facing = w.face; // In a blow he keeps his direction.
  if (free && w?.guard && !f.next) f.guard = f.guard > 0 ? f.guard + STEP : f.again > 0 ? MELEE.parry + STEP : STEP;
  else if (f.guard > 0) { f.guard = 0; f.again = MELEE.again; }
  if (!free || !f.next) return;
  const b = BLOWS[f.next];
  f.at = 0;
  if (b) { f.doing = 'blow'; f.blow = f.next; f.lasts = b.wind + b.hit + b.rest; f.struck = []; f.truce = 0; emit({ type: 'swing', by: f.id, blow: f.blow }); } else {
    const way = w && (w.x || w.y) ? Math.atan2(w.y, w.x) : f.facing + Math.PI;
    f.doing = 'dodge'; f.lasts = MELEE.dodge;
    f.vx += Math.cos(way) * MELEE.leap; f.vy += Math.sin(way) * MELEE.leap;
  }
  f.next = '';
}
function reel(f: Fighter, seconds: number): void {
  if (f.steady) return;
  f.lasts = Math.max(seconds, f.doing === 'reel' ? f.lasts - f.at : 0);
  f.doing = 'reel'; f.at = 0; f.next = ''; f.guard = 0;
}

/** What comes of something that reaches him from there, and below what it does. Falling rocks and the areas of warn.ts use both. */
export function judge(t: Fighter, from: Spot, breaks: boolean): How {
  const off = apart(towards(t, from), t.facing);
  if (t.doing === 'dodge' && t.at <= MELEE.slips) return 'dodged';
  if (t.armour && off <= t.armour.half * rad) return 'armour';
  if (t.guard > 0 && off <= MELEE.half * rad) { if (t.guard <= MELEE.parry) return 'parried'; if (!breaks) return 'blocked'; }
  return 'hit';
}
export function suffer(t: Fighter, from: Spot, how: How, b: Pick<Blow, 'hurts' | 'shoves' | 'stuns'>, by: string, emit: (e: MeleeEvent) => void): void {
  if (t.hp <= 0) return;
  emit({ type: 'struck', by, at: t.id, how });
  if (how !== 'hit') return;
  if (!t.steady) {
    const way = towards(from, t);
    t.vx += Math.cos(way) * b.shoves; t.vy += Math.sin(way) * b.shoves;
    reel(t, b.stuns); t.mercy = Math.max(t.mercy, b.stuns + MELEE.mercy);
  }
  if ((t.hp = Math.max(0, t.hp - b.hurts)) <= 0) emit({ type: 'dead', by, at: t.id });
}

/** Walks and throws him on open ground. Ask your walls afterwards, or use your own walk with these shares of its speed. */
export function move(f: Fighter, w: Wish | undefined, speed: number): void {
  const pace = f.hp <= 0 || f.doing === 'reel' || f.doing === 'dodge' ? 0 : f.doing === 'blow' ? 0.3 : f.guard > 0 ? 0.5 : 1, { x, y } = w ?? { x: 0, y: 0 }, go = (speed * pace) / Math.max(1, Math.hypot(x, y));
  f.x += (x * go + f.vx) * STEP; f.y += (y * go + f.vy) * STEP;
}

/** The second of a clip to show `at` seconds into a blow, so that its touch at `contact` falls on `wind`. Until then it runs at most `fast` times as fast, and starts later if that is not enough. */
export function landing(at: number, b: Blow, contact: number, long: number, fast = 2.5): number {
  const from = Math.max(0, contact - b.wind * fast);
  return at < b.wind ? from + ((contact - from) * at) / b.wind : Math.min(long, contact + ((long - contact) * (at - b.wind)) / (b.hit + b.rest));
}
