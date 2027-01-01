// The same round for everybody today, and the best one of this player beside him as a ghost. No server: the day gives the seed, and a round is a seed and its inputs.
import { createRecorder, playBack, type Replay } from './replay.ts';
import { Sim, STEP, type Input, type State } from './sim.ts';

/** `day` as 2031-05-04. */
export function daySeed(day: string): number {
  let hash = 0x811c9dc5; // FNV-1a
  for (const letter of day) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193);
  return hash >>> 0;
}

export interface Best { day: string; score: number; time: number; round: Replay }
/** What is better in your game. Here more points, then less time. */
const beats = (a: Best, b: Best) => a.score > b.score || (a.score === b.score && a.time < b.time);
const LONGEST = 3600 / STEP; // A saved round of more than an hour is broken.

/** Plays the saved round to its end. After an update with other rules it no longer gives its own score, and then it is no ghost any more. */
function holds(best: any, day: string): best is Best {
  const log = best?.day === day && best.round?.log;
  if (!Array.isArray(log) || !log.every((e) => Number.isInteger(e?.steps) && e.steps > 0 && e.input) || log.reduce((sum, e) => sum + e.steps, 0) > LONGEST) return false;
  const sim = new Sim();
  for (const _ of playBack(sim, { seed: daySeed(day), log })) sim.events.length = 0;
  return sim.state.score === best.score && sim.state.time === best.time;
}

/** One try at the round of the day. Start the game with `sim.reset(daily.seed)`. `kept` is what `best` gave the last time, read from storage. */
export function createDaily(day: string, kept?: unknown) {
  const seed = daySeed(day), recorder = createRecorder(seed), old = holds(kept, day) ? kept : undefined, ghost = new Sim(seed), way = old && playBack(ghost, { seed, log: old.round.log });
  let begun = false; // Else the ghost runs off while this player still reads the title, or beside a round that goes on from a save.
  return {
    seed,
    /** The state of the best round at this same step, to draw pale. It stands still at its end. Nothing before the round begins. */
    ghost: old && ((): State | undefined => (begun ? ghost.state : undefined)),
    /** Right before each step of the real round, which is still in the state `s`. */
    step(input: Input, s: State): void {
      if (!(begun ||= input.start && s.phase !== 'playing')) return;
      recorder.step(input);
      way?.next();
      ghost.events.length = 0;
    },
    /** At the end of the round: what to keep. The old one stays when it was better, or when the new one cannot be played again: after a reload it went on from a save, and its beginning is missing. */
    best({ score, time }: State): Best | undefined {
      const now = { day, score, time, round: { seed, log: recorder.replay().log.filter((e) => 'steps' in e) } };
      return (old && !beats(now, old)) || !holds(now, day) ? old : now;
    },
  };
}
