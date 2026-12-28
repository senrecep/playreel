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

/**
 * For "Pictures per second": may this callback of the browser be left out? A page can do no more than leave some out, so it draws every second or third one, always the same.
 * An even 72 on a screen of 144 is better than a restless 60.
 */
export function createPacer(): (now: number, most: number) => boolean {
  let beat = Infinity, before = 0, count = 0, every = 1;
  return (now, most) => {
    const gap = now - before;
    before = now;
    // The beat of the screen is the mean of the short gaps, because some browsers round their clock to whole milliseconds. It rises slowly when all are long: another screen, or a slow card.
    if (gap > 3) beat = gap < beat * 0.7 ? gap : gap < beat * 1.5 ? beat + (gap - beat) * 0.05 : beat * 1.01;
    const want = 1000 / most / beat;
    if (Math.abs(want - every) > 0.6) every = Math.max(1, Math.round(want)); // Not at 0.5: on a screen of 90 it would change all the time.
    return ++count % every > 0;
  };
}
