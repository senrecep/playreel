// Plays a saved round again in plain Node and prints what happened. Run: node tests/replay.ts <replay.json>
import { readFileSync } from 'node:fs';
import { playBack, type Replay } from '../src/replay.ts';
import { Sim } from '../src/sim.ts';

const file = process.argv[2];
if (!file) throw new Error('Give the file: node tests/replay.ts <replay.json>');
const replay = JSON.parse(readFileSync(file, 'utf8')) as Replay;
const sim = new Sim(replay.seed);
for (const _ of playBack(sim, replay)) {
  for (const event of sim.events.splice(0)) console.log(`${sim.state.time.toFixed(2)} s  ${JSON.stringify(event)}  score ${sim.state.score}`);
}
console.log(JSON.stringify(sim.state));
