// How others and you are drawn between the messages of the room. Times are in milliseconds.
import type { Point } from '../src/rules.ts';

/** Others are drawn so long ago. Less: they stutter. More: you aim at the past. */
const DELAY_MS = 180;
/** Two messages further apart: the other one stood still in between. */
const PAUSE_MS = 250, STEP_MS = 100;
/** Farther than this is a new place, not a way. */
const JUMP = 6;

/** One other player: `hear` each place with its `at`, ask `place` in every picture. */
export function createOther(first: Point) {
  const track = [{ at: 0, ...first }];
  // The clock of the room against ours, the moment that is shown, and when it was.
  let late = Infinity, play = 0, drawn = 0;
  return {
    hear(at: number, { x, y }: Point, now: number) {
      const lag = now - at, last = track.at(-1)!;
      late = lag < late ? lag : late + (lag - late) * 0.002;   // slowly, if the way gets longer for good
      if (at <= last.at) return;
      if (Math.hypot(x - last.x, y - last.y) > JUMP) track.length = 0;
      else if (at - last.at > PAUSE_MS) track.push({ ...last, at: at - STEP_MS });
      track.push({ at, x, y });
    },
    place(now: number): Point {
      const then = now - late - DELAY_MS, still = () => track[0].x === track[1].x && track[0].y === track[1].y;
      play = Math.min(then, play + (now - drawn) * 1.5);   // after a hole in the line it walks faster instead of jumping
      drawn = now;
      while (track.length > 1 && (track[1].at <= play || (track[1].at <= then && still()))) { track.shift(); play = Math.max(play, track[0].at); }
      const [a, b] = track;
      if (!b) play = a.at;   // nothing newer: stand. A guess walks through walls
      const part = b ? Math.max(0, (play - a.at) / (b.at - a.at)) : 0;
      return b ? { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part } : a;
    },
  };
}

export function createSelf() {
  let dx = 0, dy = 0, at = 0;
  return {
    /** The room said `back`: put the player there in your rules at once, and the picture slides. `drawn`: where it had you. */
    back(drawn: Point, to: Point, now: number) {
      const near = Math.hypot(drawn.x - to.x, drawn.y - to.y) <= JUMP;
      [dx, dy, at] = near ? [drawn.x - to.x, drawn.y - to.y, now] : [0, 0, now];
    },
    /** Where to draw who stands at `p` by the rules. Half of the mistake is gone after 70 ms. */
    place(p: Point, now: number): Point {
      const rest = 0.5 ** ((now - at) / 70);
      return { x: p.x + dx * rest, y: p.y + dy * rest };
    },
  };
}
