// Proves that the level has a way, and plays it without a browser. Run: node tests/bot.ts
import assert from 'node:assert/strict';
import { LEVEL, TILE } from '../src/level.ts';
import { finish, JUMP } from '../src/levels.ts';
import { makeRng } from '../src/rng.ts';
import { all, between, EVENTS, letter, Sim, STEP, type Input, type State } from '../src/sim.ts';
import { TUNING as T } from '../src/tuning.ts';
import { trembles } from './pace.ts';

// For the search spikes are a hole: nobody may stand there.
const rows = LEVEL.map((row, y) => [...row].map((c, x) => (c === '^' || LEVEL[y - 1]?.[x] === '^' ? ' ' : c)).join(''));
assert(TILE === JUMP.tile && new Set(LEVEL.map((row) => row.length)).size === 1, 'the rows are not equally long');
assert(finish(rows, 0.7).ok, 'the exit needs a jump of more than 70 percent of the reach');
for (const c of all('o')) { // The same search, with the exit on the ground below each coin.
  const x = Math.floor(c.x / TILE), y = c.y / TILE - 1, foot = rows.findIndex((row, k) => k > y && row[x] === '#') - 1;
  const there = rows.map((row, k) => { const plain = [...row.replace('E', ' ')]; if (k === foot) plain[x] = 'E'; return plain.join(''); });
  assert(foot >= y && foot - y < 2 && finish(there, 0.95).ok, `nobody gets the coin at ${x}, ${y}`);
}

/** Runs to the exit and jumps where the ground ends, and before spikes and steps. `off`: so many pixels beside the right moment. */
function runner(off: () => number) {
  let early = off(), hold = 0;
  return ({ phase, player: { x, y, vx, ground } }: State): Input => {
    if (!vx) early = off(); // He stands before a step and has to look again.
    const ahead = x + T.half + 14 + early;
    if (ground && (letter(ahead, y + 4) !== '#' || '^#'.includes(letter(ahead, y - 4)))) { hold = 20; early = off(); }
    return { x: 1, jump: hold-- > 0, start: phase === 'ready' };
  };
}
const happened: Record<string, number> = Object.fromEntries(EVENTS.map((name) => [name, 0]));
function people(spread: number): State[] {
  return Array.from({ length: 100 }, (_, i) => {
    const sim = new Sim(i), random = makeRng(i + 1), policy = runner(() => (random() - 0.5) * 2 * spread);
    for (let n = 0; n < 60 / STEP && !['won', 'lost'].includes(sim.state.phase); n++) sim.step(policy(sim.state));
    for (const event of sim.events) happened[event]++;
    return sim.state;
  });
}
const [exact, good, clumsy] = [0, 20, 60].map(people), [all100, most, few] = [exact, good, clumsy].map((runs) => runs.filter((s) => s.phase === 'won').length);
console.log(JSON.stringify({ wins: { exact: all100, good: most, clumsy: few }, seconds: +exact[0].time.toFixed(1), coins: [exact[0].score, all('o').length], happened }));
assert(all100 === 100 && most > few && few < 90, 'jumping at the wrong moment costs nothing');
assert(EVENTS.every((name) => happened[name]), 'something never happened');

// The feel, by hand: late after the edge, early before the ground, short and long.
const sim = new Sim(1), on = (x: number, jump = false) => { sim.step({ x, jump, start: true }); return sim.state.player; };
const begin = (x = 24) => { sim.reset(1); on(0); on(0).x = x; }, jumps = () => sim.events.filter((e) => e === 'jump').length;
const edge = (wait: number) => { begin(LEVEL[9].indexOf(' ') * TILE - 60); while (on(1).ground); for (let i = 0; i < wait; i++) on(1); on(1, true); return jumps(); };
assert(edge(Math.floor(T.late / STEP) - 3) && !edge(Math.ceil(T.late / STEP)), 'a jump shortly after the edge');
const top = (hold: number) => { begin(); return sim.state.home.y - Math.min(...Array.from({ length: 90 }, (_, i) => on(0, i < hold).y)); };
assert(top(60) > TILE * 1.7 && top(4) < top(60) * 0.6, `a short press jumps ${top(4)} high, a long one ${top(60)}`);
/** A second press while he falls, `high` above the ground, held for so many steps: how many jumps that gave, and how high the second went. */
const again = (high: number, hold: number) => {
  begin();
  let p = on(0, true), up = 0;
  while (p.vy < 0 || sim.state.home.y - p.y > high) p = on(0, p.vy < 0);
  for (let i = 0; i < 40; i++) { p = on(0, i < hold); if (jumps() > 1) up = Math.max(up, sim.state.home.y - p.y); }
  return { jumps: jumps(), up };
};
assert(again(20, 30).jumps === 2 && again(70, 30).jumps === 1, 'a press shortly before landing counts, an early one does not');
assert(again(20, 1).jumps === 2 && again(20, 1).up < again(20, 30).up * 0.6, 'a short press before landing is a small hop too');

sim.scenario('about-to-lose');
while (sim.state.phase === 'playing') on(0);
assert(sim.state.player.y >= all('^').at(-1)!.y - T.spikes, 'the spikes hurt before he touches them');

// Never inside the ground, whatever is pressed, and a save goes on the same.
for (let seed = 1; seed <= 60; seed++) {
  const random = makeRng(seed), a = new Sim(seed), b = new Sim(0);
  for (let i = 0, x = 1, jump = false; i < 1500; i++) {
    if (random() < 0.05) x = Math.min(1, Math.floor(random() * 4) - 1);
    if (random() < 0.1) jump = !jump;
    if (i === 700) b.load(JSON.parse(JSON.stringify(a.save())));
    for (const one of i < 700 ? [a] : [a, b]) one.step({ x, jump, start: true });
    const p = a.state.player;
    assert(Math.abs(a.state.eye.at[0] - p.x) < T.width / 2, 'he ran out of the picture');
    for (const dx of [-T.half, T.half - 0.01]) for (const up of [0.01, T.tall]) assert(letter(p.x + dx, p.y - up) !== '#', `seed ${seed}: in the ground at ${p.x}, ${p.y}`);
  }
  assert.deepEqual(b.state, a.state);
}
trembles(() => new Sim(1), (one) => one.step({ x: one.state.time < 1 ? 0 : 1, jump: false, start: true }), between, (s) => s.player.x);
