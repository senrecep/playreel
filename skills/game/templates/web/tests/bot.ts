// Plays many seeded games in plain Node and prints the balance. Run: node tests/bot.ts [games]
import assert from 'node:assert/strict';
import { between, EVENTS, Sim, STEP, type Input, type State } from '../src/sim.ts';
import { createSteps } from '../src/steps.ts';
import { TUNING as T } from '../src/tuning.ts';

/** A fair player: runs from the nearest rock, otherwise goes to the lowest coin. */
function bot(s: State): Input {
  const threat = s.rocks
    .filter((r) => r.y < s.player.y + 10 && r.y > s.player.y - 190 && Math.abs(r.x - s.player.x) < 60)
    .sort((a, b) => b.y - a.y)[0];
  if (threat) {
    const away = Math.sign(s.player.x - threat.x) || 1;
    const wall = away > 0 ? T.width - s.player.x < 50 : s.player.x < 50;
    return { x: wall ? -away : away, start: true };
  }
  const coin = [...s.coins].sort((a, b) => b.y - a.y)[0];
  const gap = coin ? coin.x - s.player.x : 0;
  return { x: Math.abs(gap) < 6 ? 0 : Math.sign(gap), start: true };
}

const happened: Record<string, number> = Object.fromEntries(EVENTS.map((name) => [name, 0]));
function play(seed: number, policy: (s: State) => Input, count = false): State {
  const sim = new Sim(seed);
  for (let i = 0; i < 180 / STEP; i++) {
    sim.step(policy(sim.state));
    if (sim.state.phase === 'won' || sim.state.phase === 'lost') break;
  }
  if (count) for (const event of sim.events) happened[event] += 1;
  return sim.state;
}

const games = Number(process.argv[2] ?? 100);
const runs = Array.from({ length: games }, (_, i) => play(i + 1, bot, true));
const idle = Array.from({ length: games }, (_, i) => play(i + 1, () => ({ x: 0, start: true })));
const wins = runs.filter((r) => r.phase === 'won').length;
const times = runs.map((r) => r.time).sort((a, b) => a - b);

// The picture on screens of any pace, drawn by the real loop. A page in test mode goes in whole steps and never shows this fault.
const dice = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** Milliseconds between two pictures. A real browser leaves out one or two of them, and its clock trembles. */
function pace(rate: number, uneven: boolean): () => number {
  const random = dice();
  let off = 0;
  return () => {
    if (!uneven) return 1000 / rate;
    const k = random(), now = random() * 1.5, ms = (1000 / rate) * (k < 0.8 ? 1 : k < 0.95 ? 2 : 3) + now - off;
    off = now;
    return ms;
  };
}
/** How much the speed of the player differs from one picture to the next, as a share of it: of the steps as they are, and of what is drawn. */
function tremble(rate: number, uneven: boolean): { steps: number; drawn: number } {
  const sim = new Sim(1), ms = pace(rate, uneven), rows = { steps: [] as number[], drawn: [] as number[] };
  const loop = createSteps(sim, () => sim.step({ x: sim.state.time < 1 ? -1 : 1, start: true }), between);
  let was = { steps: 0, drawn: 0 };
  for (let t = 0; t < 2.5;) {
    const s = ms() / 1000, x = { steps: 0, drawn: 0 };
    t += s;
    loop.run(s);
    x.steps = sim.state.player.x; x.drawn = loop.shown.player.x;
    if (t > 1.2) for (const k of ['steps', 'drawn'] as const) rows[k].push((x[k] - was[k]) / s);
    was = x;
  }
  assert.equal(sim.state.phase, 'playing', 'the player must live long enough to be measured');
  const share = (v: number[]) => v.slice(1).reduce((sum, a, i) => sum + Math.abs(a - v[i]), 0) / v.slice(1).reduce((a, b) => a + b);
  return { steps: +share(rows.steps).toFixed(3), drawn: +share(rows.drawn).toFixed(3) };
}
const trembles = Object.fromEntries([60, 75, 100, 120, 144].flatMap((rate) => [false, true].map((uneven) => [`${rate}${uneven ? ' uneven' : ''}`, tremble(rate, uneven)])));

console.log(JSON.stringify({
  games, wins, losses: runs.filter((r) => r.phase === 'lost').length,
  medianSeconds: +times[games >> 1].toFixed(1), idleWins: idle.filter((r) => r.phase === 'won').length, happened, trembles,
}));

assert.deepEqual(play(7, bot), play(7, bot), 'the same seed must replay the same game');
assert(runs.every((r) => r.phase !== 'playing'), 'every game must end');
assert(wins > 0, 'the bot never wins: too hard or impossible');
assert(wins < games, 'the bot never loses: there is no challenge');
assert(idle.every((r) => r.phase !== 'won'), 'doing nothing must not win');
const never = EVENTS.filter((name) => !happened[name]);
assert(!never.length, `never happened in ${games} games: ${never.join(', ')}. Players will not see it either`);
for (const [name, { steps, drawn }] of Object.entries(trembles)) {
  assert(drawn < 0.01, `at ${name} pictures a second the player moves unevenly: ${drawn}`);
  assert(name.startsWith('60') || steps > 0.1, `at ${name} this measures nothing: ${steps}`);
}
// Nothing glides over a jump, a birth or a new round, and the rules do not depend on who looks.
{
  const sim = new Sim(1), start = { x: 1, start: true };
  let jump = 0;
  const loop = createSteps(sim, () => { sim.step(start); if (jump) sim.state.player.x = jump; jump = 0; }, between);
  loop.run(0.6);   // the first rock was born half a second into the round
  loop.run(STEP / 2);
  const { shown } = loop, { state } = sim;
  assert(shown.player.x < state.player.x && state.player.x - shown.player.x < T.playerSpeed * STEP, 'the picture stands between two steps');
  assert(shown.time < state.time && state.time - shown.time < STEP, 'the time is mixed too: a view that takes its way from the time trembles without it');
  assert.deepEqual(loop.shown, shown, 'without time nothing moves');
  jump = 100; loop.run(STEP);
  assert.equal(loop.shown.player.x, 100, 'the player glides over a jump');
  const [born, ...old] = [{ id: 99, x: 5, y: 5 }, { id: 1, x: 10, y: 20 }], before: State = { ...sim.state, rocks: old }, after: State = { ...sim.state, rocks: [born, { id: 1, x: 10, y: 24 }] };
  assert.deepEqual(between(before, after, 0.5).rocks, [born, { id: 1, x: 10, y: 22 }], 'a new body has no way yet, and the others keep theirs');
  assert.equal(between({ ...before, phase: 'lost' }, after, 0.5), after, 'a new round is a cut');
  sim.reset(5); loop.cut();
  assert.equal(loop.shown, sim.state, 'after a change from outside the picture is the state');
  const ends = [60, 144].map((rate) => {
    const sim = new Sim(3), loop = createSteps(sim, () => sim.step(start), between);
    while (sim.state.time < 1) { loop.run(1 / rate); void loop.shown; }
    return sim.state;
  });
  assert.deepEqual(ends[0], ends[1], 'the pace of the screen changes the rules');
}
