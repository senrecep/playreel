// Are the rules the same as before? Plays the old and the new src/sim.ts with the same random keys and compares a digest of every step. For a rewrite, a faster rule, or a part behind a switch that is off.
//   cp "<this skill>/scripts/same.ts" tests/      and write `press` and BETWEEN anew for your rules: as they stand they fit the starter
//   git worktree add ../old HEAD                 before the change, or a copy of the folder
//   node tests/same.ts ../old [rounds]
// It proves only what the rounds go through. So everything that is rare is put between the keys on purpose, in BETWEEN, and the events that never came are named.
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as now from '../src/sim.ts';
import { makeRng, type Rng } from '../src/rng.ts';

type Rules = typeof now;
/** Keys of a player who presses at random and holds a while. Write it anew with your `Input`, and leave no action out. */
const press = (random: Rng): now.Input => ({ x: Math.floor(random() * 3) - 1, start: random() < 0.3 });
/** What random keys do not reach: a save and its way back, and every scenario(). Add sleep, a shop, the end of the game. */
const BETWEEN: ((sim: now.Sim) => void)[] = [(sim) => sim.load(JSON.parse(JSON.stringify(sim.save()))), ...['nearly-won', 'about-to-lose'].map((name) => (sim: now.Sim) => sim.scenario(name))];
const SECONDS = 60;

/** The state after every step, one after the other. */
function* play(rules: Rules, seed: number): Generator<{ text: string; events: string[] }> {
  const random = makeRng(seed), sim = new rules.Sim(seed);
  let input = press(random);
  for (let i = 0; i < SECONDS / now.STEP; i++) {
    if (random() < 0.05) input = press(random);
    if (random() < 0.003) BETWEEN[Math.floor(random() * BETWEEN.length)](sim);
    sim.step(structuredClone(input));
    const events = sim.events.splice(0);
    yield { text: JSON.stringify([sim.state, events]), events };
  }
}
/** Where two values differ first, as a path with both of them. */
function differs(a: any, b: any, path = ''): string {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return `${path || 'the whole'}: ${JSON.stringify(a)} was, ${JSON.stringify(b)} is`;
  const key = [...new Set([...Object.keys(a), ...Object.keys(b)])].find((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  return key === undefined ? `${path}: another order of the same` : differs(a[key], b[key], path ? `${path}.${key}` : key);
}

const [folder, count = '20'] = process.argv.slice(2);
if (!folder || !(Number(count) > 0)) { console.error('node tests/same.ts <folder of the old game> [rounds]'); process.exit(2); }
const old: Rules = await import(pathToFileURL(join(resolve(folder), 'src/sim.ts')).href);
const digest = createHash('sha256'), came = new Set<string>();
let steps = 0, wrong = '';
for (let seed = 1; seed <= Number(count) && !wrong; seed++) {
  const before = play(old, seed);
  let i = 0;
  for (const { text, events } of play(now, seed)) {
    const was = before.next().value!.text;
    digest.update(text); events.forEach((e) => came.add(e)); steps++; i++;
    if (text !== was) { const [a, b] = [was, text].map((t) => { const [state, events] = JSON.parse(t); return { ...state, events }; }); wrong = `round ${seed}, step ${i}, second ${(i * now.STEP).toFixed(2)}: ${differs(a, b)}`; break; }
  }
}
const never = now.EVENTS.filter((e) => !came.has(e));
if (never.length && !wrong) console.log(`Never happened in these rounds, so nothing is proven about it: ${never.join(', ')}. Put it into BETWEEN.`);
console.log(wrong ? `DIFFERENT at ${wrong}` : `The same in ${steps} steps, digest ${digest.digest('hex').slice(0, 16)}`);
process.exitCode = wrong || never.length ? 1 : 0;
