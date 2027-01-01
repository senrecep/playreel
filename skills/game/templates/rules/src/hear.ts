// What gives the player away: steps, light and stance. For stepGuards in enemies.ts.
import { GUARD } from './enemies.ts';

/** Metres, starting values. `dark` and `crouch` are shares of `seen`. A lamp in the hand is seen from `lamp`, whatever the rest says. */
export const AWAY = { heard: { still: 0, crouch: 2, walk: 6, run: 14 }, seen: 10, dark: 0.35, crouch: 0.6, lamp: 18, lose: 1.4 };
export type Pace = keyof typeof AWAY.heard;
/** `light` on his body, 0 to 1. */
export const seenFrom = (pace: Pace, light: number, lamp: boolean): number => (lamp ? AWAY.lamp : AWAY.seen * (AWAY.dark + (1 - AWAY.dark) * light) * (pace === 'crouch' ? AWAY.crouch : 1));
/** Before each stepGuards, and what it returns is the `noise`. All guards share GUARD, so this is for one player. */
export function giveAway(pace: Pace, light: number, lamp: boolean): number {
  GUARD.see = seenFrom(pace, light, lamp);
  GUARD.lose = GUARD.see * AWAY.lose; // Who has noticed him sees him further.
  return AWAY.heard[pace];
}
