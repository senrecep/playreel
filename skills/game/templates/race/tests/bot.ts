// Drives many seeded races in plain Node and prints the balance. Run: node tests/bot.ts [races]
import assert from 'node:assert/strict';
import { between, drive, EVENTS, hands, Sim, STEP, type Input, type State } from '../src/sim.ts';
import { FINISH, onRoad, RAIL, spot, START } from '../src/track.ts';
import { trembles } from './pace.ts';

/** A good driver, a little unsure of the grip. `late` is a reaction time in steps. */
const good = (nerve: number, late = 0) => {
  const seen: Input[] = [];
  return (s: State): Input => { seen.push({ ...drive(s.cars[0], s.cars, nerve), start: s.phase === 'ready', wheel: true }); return seen[Math.max(0, seen.length - 1 - late)]; };
};
/** The same driver with what a player really has: left, right or nothing, gas, brake or nothing, 20 decisions a second, each 150 ms late. */
const keys = (nerve: number, late = 9) => {
  const seen: Input[] = []; let held = { x: 0, go: 1 };
  return (s: State): Input => {
    const start = s.phase === 'ready', me = s.cars[0];
    if (seen.length % 3 === 0) { const want = drive(me, s.cars, nerve), more = want.x - hands(me, { x: 0, go: 1, start }).x; held = { x: Math.abs(more) > 0.1 ? Math.sign(more) : 0, go: want.go < -0.35 ? -1 : want.go < -0.05 ? 0 : 1 }; }
    seen.push({ ...held, start });
    return seen[Math.max(0, seen.length - 1 - late)];
  };
};
const happened: Record<string, number> = Object.fromEntries(EVENTS.map((name) => [name, 0]));
function race(seed: number, policy: (s: State) => Input, count = false) {
  const sim = new Sim(seed);
  let changes = 0, near = 0, steps = 0, top = 0;
  for (let i = 0; i < 260 / STEP && sim.state.phase !== 'won' && sim.state.phase !== 'lost'; i++) {
    const was = sim.state.place;
    sim.step(policy(sim.state));
    const [me, ...others] = sim.state.cars;
    if (sim.state.race > 1) { steps++; if (sim.state.place !== was) changes++; if (others.some((o) => Math.abs(o.s - me.s) < 30)) near++; }
    top = Math.max(top, me.u);
    for (const c of sim.state.cars) assert(Math.abs(c.d) <= RAIL && Number.isFinite(c.x + c.z + c.turn + c.u), `seed ${seed}: a car left the road`);
  }
  if (count) for (const event of sim.events) happened[event]++;
  return { state: sim.state, changes, near: near / Math.max(1, steps), top };
}

const races = Number(process.argv[2] ?? 40), seeds = Array.from({ length: races }, (_, i) => i + 1);
const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
const tell = (name: string, runs: ReturnType<typeof race>[]) => ({ name, wins: runs.filter((r) => r.state.phase === 'won').length, place: +mean(runs.map((r) => r.state.place)).toFixed(1), seconds: +mean(runs.map((r) => r.state.race)).toFixed(1), changes: +mean(runs.map((r) => r.changes)).toFixed(1), nearOthers: +mean(runs.map((r) => r.near)).toFixed(2), kmh: Math.round(mean(runs.map((r) => r.top)) * 3.6) });
const fair = seeds.map((n) => race(n, good(0.9), true)), late = seeds.map((n) => race(n, good(0.9, 6), true)), shy = seeds.map((n) => race(n, good(0.72), true));
const flat = seeds.map((n) => race(n, (s) => ({ x: drive(s.cars[0], s.cars, 0.9).x, go: 1, start: true, wheel: true }), true)), idle = seeds.slice(0, 5).map((n) => race(n, () => ({ x: 0, go: 0, start: true }), true));
const fingers = [0.72, 0.8, 0.9].map((nerve) => seeds.map((n) => race(n, keys(nerve), true))), gas = seeds.slice(0, 10).map((n) => race(n, () => ({ x: 0, go: 1, start: true }), true));
console.table([...fingers.map((l, i) => tell(['keys, careful', 'keys', 'keys, brave'][i], l)), tell('only gas', gas), tell('good', fair), tell('100 ms late', late), tell('careful', shy), tell('never brakes', flat), tell('idle', idle)]);
console.log(JSON.stringify(happened));

for (const [s, d] of [[200, 3], [900, -4], [1700, 5], [2500, 0]]) { const [a, b] = onRoad(...spot(s, d)); assert(Math.hypot(a - s, b - d) < 0.02, `${s} ${d} came back as ${a} ${b}`); }
assert.deepEqual(race(7, good(0.9)), race(7, good(0.9)), 'the same seed must replay the same race');
assert([...fingers.flat(), ...gas, ...fair, ...late, ...shy, ...idle].every((r) => r.state.phase !== 'playing'), 'every race must end');
const wins = fair.filter((r) => r.state.phase === 'won').length;
assert(wins > 0 && wins < races, `the good driver wins ${wins} of ${races}`);
const won = (list: ReturnType<typeof race>[]) => list.filter((r) => r.state.phase === 'won').length, [careful, middle, brave] = fingers;
assert(brave.filter((r) => r.state.cars[0].done > 0).length >= races * 0.9, 'keys must bring the car to the finish');
assert(won(brave) >= races / 5 && won(brave) < races && won(careful) < won(brave), `with keys the brave driver wins ${won(brave)} of ${races}, the careful one ${won(careful)}`);
assert(mean(middle.map((r) => r.changes)) > 1, 'keys must be enough to pass');
assert(!won(gas), 'holding the gas and never steering must not win');
assert(idle.every((r) => r.state.phase === 'lost'), 'doing nothing must not win');
assert(shy.filter((r) => r.state.phase === 'won').length <= wins / 2, 'nerve must pay');
assert(flat.filter((r) => r.state.phase === 'won').length <= wins / 2, 'who never brakes must not win');
{ // The air behind a car makes a faster car.
  const alone = new Sim(3), behind = new Sim(3);
  for (const [sim, gap] of [[alone, 400], [behind, 12]] as const) {
    sim.scenario('at-300'); sim.state.cars.length = 2;
    const [me, other] = sim.state.cars; me.u = other.u = 50; other.s = me.s + gap; other.d = me.d; [other.x, other.z] = spot(other.s, other.d);
    sim.step({ x: 0, go: 1, start: false });
  }
  assert(behind.state.cars[0].draft > 0.5 && behind.state.cars[0].u > alone.state.cars[0].u, 'the slipstream pulls');
}
{ // The picture between two steps: the player, and a rival as seen from the player.
  const field = () => { const sim = new Sim(3); sim.scenario('at-300'); return sim; }, step = (sim: Sim) => sim.step({ ...drive(sim.state.cars[0], sim.state.cars, 0.9), start: false, wheel: true });
  for (const place of [({ cars }: State) => cars[0].s, ({ cars }: State) => -cars[2].z, ({ cars }: State) => cars[0].roll]) trembles(field, step, between, place);
  const sim = field(), from = structuredClone(sim.state);
  step(sim);
  const to = sim.state, half = between(from, to, 0.5);
  half.cars.forEach((c, i) => assert(Math.abs(c.x - (from.cars[i].x + to.cars[i].x) / 2) < 1e-9 && Math.abs(c.turn - (from.cars[i].turn + to.cars[i].turn) / 2) < 1e-9, 'half a step is half the way'));
  const other = structuredClone(from); other.cars[0].roll = to.cars[0].roll - 0.2 + Math.PI * 2000;
  assert(Math.abs(between(other, to, 0.5).cars[0].roll - to.cars[0].roll + 0.1) < 1e-6, 'the wheels must not spin back when their angle begins again');
  other.cars[0].x -= 50;
  assert.equal(between(other, to, 0.5), to, 'the field glides over a jump');
  assert.equal(between({ ...from, time: 90 }, to, 0.5), to, 'a new round is a cut');
}
const seconds = mean(fair.map((r) => r.state.race));
assert(seconds > 60 && seconds < 110 && FINISH > START, `a race takes ${seconds} s`);
const never = EVENTS.filter((name) => !happened[name]);
assert(!never.length, `never happened: ${never.join(', ')}. Players will not see it either`);
