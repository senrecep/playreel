// The rules go in steps of 1/60 s, the screen at a pace of its own. Drawn as they are, a screen of 144 pictures shows each step two or three times, and
// everything trembles. So the picture stands between the last two steps, at most one step (17 ms) behind the rules. No page and no engine: tests/bot.ts runs it.
import { STEP } from './sim.ts';

/** The picture between two steps, `part` from 0 to 1. Returns a new state and changes neither. */
export type Between<S> = (from: S, to: S, part: number) => S;

export function createSteps<S>(sim: { state: S }, step: () => void, between?: Between<S>) {
  let left = 0;
  let from: S | undefined; // The state before the last step.
  return {
    run(seconds: number): void {
      left += seconds;
      // The small margin stops float error from dropping the last step.
      while (left >= STEP - 1e-9) {
        left -= STEP;
        // shortcut: copies the whole state once for each picture. With thousands of bodies copy only what `between` mixes.
        if (between && left < STEP - 1e-9) from = structuredClone(sim.state);
        step();
      }
    },
    /** The state was changed from outside, by a save or a new round. Nothing may glide there. */
    cut(): void { left = 0; from = undefined; },
    /** What the view draws. The rules and everything that decides read `sim.state`. */
    get shown(): S { return from && between ? between(from, sim.state, Math.min(1, Math.max(0, left / STEP))) : sim.state; },
  };
}
