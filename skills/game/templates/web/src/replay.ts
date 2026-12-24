// A round as data: the seed, what the player pressed in every step, and the numbers that changed on the way.
// The same file gives the same round again, in the page and in plain Node. Not in the release build.
import type { Input, Saved, Sim } from './sim.ts';
import { TUNING } from './tuning.ts';

type Entry = { steps: number; input: Input } | { tuning: typeof TUNING } | { scenario: string } | { saved: Saved };
export interface Replay { seed: number; log: Entry[] }

export function createRecorder(seed: number) {
  let replay: Replay, tuning: string, input: string;
  const begin = (seed: number) => { replay = { seed, log: [] }; tuning = input = ''; };
  begin(seed);
  return {
    begin,
    step(now: Input): void {
      const numbers = JSON.stringify(TUNING);
      if (numbers !== tuning) { replay.log.push({ tuning: JSON.parse(numbers) }); tuning = numbers; input = ''; }
      const text = JSON.stringify(now), last = replay.log.at(-1);
      if (text === input && last && 'steps' in last) { last.steps += 1; return; }
      replay.log.push({ steps: 1, input: JSON.parse(text) });
      input = text;
    },
    scenario(name: string): void { replay.log.push({ scenario: name }); input = ''; },
    /** The round goes on from a save. */
    load(saved: Saved): void { begin(saved.seed); replay.log.push({ saved }); },
    replay: (): Replay => structuredClone(replay),
  };
}

/** Plays a round again and stops after every step, so the caller can look at the state or leave early. */
export function* playBack(sim: Sim, replay: Replay): Generator<void> {
  sim.reset(replay.seed);
  for (const entry of replay.log) {
    if ('tuning' in entry) Object.assign(TUNING, entry.tuning);
    else if ('scenario' in entry) sim.scenario(entry.scenario);
    else if ('saved' in entry) sim.load(entry.saved);
    else for (let i = 0; i < entry.steps; i++) { sim.step(entry.input); yield; }
  }
}
