// Guards that see, hear, hesitate, attack and search, and the numbers of weapons. The game moves the guards; this decides what they want.
import { STEP } from './sim.ts';

export const GUARD = {
  see: 10, lose: 14,          // Metres. Two numbers, or a guard at the border changes its mind in every step.
  halfCone: 55,               // Degrees to each side while it does not know about the player.
  lookEvery: 0.15,            // Seconds between two looks of one guard.
  notice: 0.4, forget: 1,     // Seconds until it is sure, and until it has forgotten.
  windUp: 0.25,               // Seconds from the visible aiming to the first shot.
  stay: 0.4,                  // Seconds it stays in a state, at least.
  search: 4,                  // Seconds it looks around at the last known place, counted anew with each sound.
  missFirst: 2,               // The first shots of each attack go past the player on purpose.
  shotsPerSecond: 2,
  attackers: 2,               // The others move or take cover.
};

/** A list and not only a type, so that the test finds a state without a line in RULES. */
export const MODES = ['patrol', 'alert', 'attack', 'search'] as const;
export interface Spot { x: number; y: number }
export interface Guard extends Spot {
  id: number; hp: number; stun: number;
  /** Radians. The game turns it on patrol, the rules turn it towards the player as soon as the guard suspects something. */
  facing: number;
  mode: (typeof MODES)[number];
  since: number; look: number; sees: boolean; aware: number; known: Spot; heard: number; attacks: boolean; cooldown: number; shots: number;
}
export type GuardEvent = { type: Guard['mode'] | 'aim'; id: number } | { type: 'shot'; id: number; miss: boolean };

export const makeGuard = (id: number, x: number, y: number, facing: number, random: () => number): Guard => ({
  id, x, y, facing, hp: 100, stun: 0, mode: 'patrol', since: 0, look: random() * GUARD.lookEvery, sees: false, aware: 0,
  known: { x, y }, heard: 0, attacks: false, cooldown: 0, shots: 0,
});

/** One step for all guards. `clear` says whether nothing stands between the two: in 3D, one ray to the head and one to the chest. `noise` is how many metres the player is heard in this step, half of it through a wall. */
export function stepGuards(guards: Guard[], player: Spot, clear: (from: Guard, to: Spot) => boolean, emit: (e: GuardEvent) => void, noise = 0): void {
  for (const g of guards) {
    // Dead and stunned are handled here, once, and in no other place.
    if (g.hp <= 0 || (g.stun -= STEP) > 0) { g.attacks = false; g.sees = false; continue; }
    g.since += STEP;
    if ((g.look -= STEP) <= 0) { g.look += GUARD.lookEvery; g.sees = canSee(g, player, clear); }
    if (g.sees) g.known = { x: player.x, y: player.y };
    g.aware = Math.min(1, Math.max(0, g.aware + (g.sees ? STEP / GUARD.notice : -STEP / GUARD.forget)));
    // Every step, or a single bang between two looks is lost. The ray is needed only in the outer half.
    const away = Math.hypot(player.x - g.x, player.y - g.y), hears = noise > 0 && away <= noise && (away <= noise / 2 || clear(g, player));
    if (hears) g.known = { x: player.x, y: player.y };
    g.heard = hears ? GUARD.search : Math.max(0, (g.heard || 0) - STEP); // An older save has no `heard`.
    if (g.aware > 0 || hears) g.facing = Math.atan2(g.known.y - g.y, g.known.x - g.x);

    const want = next(g);
    if (want !== g.mode && g.since >= GUARD.stay) { g.mode = want; g.since = 0; g.shots = 0; emit({ type: want, id: g.id }); }

    const free = g.attacks || guards.filter((o) => o.attacks).length < GUARD.attackers;
    const attacks = g.mode === 'attack' && g.sees && free;
    if (attacks && !g.attacks) { g.cooldown = Math.max(g.cooldown, GUARD.windUp); emit({ type: 'aim', id: g.id }); }
    g.attacks = attacks;
    for (let n = fire(g, GUARD.shotsPerSecond, attacks); n > 0; n--) emit({ type: 'shot', id: g.id, miss: g.shots++ < GUARD.missFirst });
  }
}

/** When a guard changes its mind. From the top, the first line that fits wins: what matters most stands first. A new state is a word in MODES, a line that leads there and one that leads away. */
export const RULES: [from: Guard['mode'] | 'any', to: Guard['mode'], when: (g: Guard) => boolean][] = [
  ['any', 'attack', (g) => g.aware >= 1],
  ['attack', 'search', (g) => !g.sees],
  ['search', 'patrol', (g) => g.since > GUARD.search && g.heard <= 0],
  ['patrol', 'alert', (g) => g.aware > 0],
  ['patrol', 'search', (g) => g.heard > 0], // A sound alone never leads to an attack: for that it has to see.
  ['alert', 'search', (g) => g.aware <= 0 && g.heard > 0], // Before the next line, or it gives up while it still hears.
  ['alert', 'patrol', (g) => g.aware <= 0],
];
const next = (g: Guard): Guard['mode'] => RULES.find(([from, , when]) => (from === 'any' || from === g.mode) && when(g))?.[1] ?? g.mode;

/** Cheapest test first: distance, then the cone, then the ray. */
function canSee(g: Guard, p: Spot, clear: (from: Guard, to: Spot) => boolean): boolean {
  const dx = p.x - g.x, dy = p.y - g.y;
  const follows = g.mode === 'alert' || g.mode === 'attack';
  if (Math.hypot(dx, dy) > (follows ? GUARD.lose : GUARD.see)) return false;
  const off = Math.atan2(dy, dx) - g.facing;
  if (g.mode === 'patrol' && Math.cos(off) < Math.cos((GUARD.halfCone * Math.PI) / 180)) return false;
  return clear(g, p);
}

/** Shots in this step. It keeps the rest of the time, so 11 shots per second are 11 and not 10. For the player's gun too. */
export function fire(clock: { cooldown: number }, rate: number, trigger: boolean): number {
  clock.cooldown -= STEP;
  let shots = 0;
  if (trigger) for (; clock.cooldown <= 1e-9; clock.cooldown += 1 / rate) shots++;
  else clock.cooldown = Math.max(0, clock.cooldown); // Or a pause would store shots.
  return shots;
}

export interface Weapon { damage: number; rate: number; near: number; far: number; least: number }
/** Full damage up to `near` metres, then less and less, down to the share `least` from `far` on. */
export const damageAt = (w: Weapon, metres: number): number =>
  w.damage * (1 - (1 - w.least) * Math.min(1, Math.max(0, (metres - w.near) / (w.far - w.near))));
/** Seconds from the first hit to the last. The first shot costs no time. */
export const timeToKill = (w: Weapon, hp: number, metres = 0): number => (Math.ceil(hp / damageAt(w, metres)) - 1) / w.rate;
