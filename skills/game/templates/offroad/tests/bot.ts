// Drives many seeded stages in plain Node and prints the balance. Run: node tests/bot.ts [games]
import assert from 'node:assert/strict';
import { roadX } from '../src/road.ts';
import { axes, between, EVENTS, HUBS, Sim, STEP, type Input, type State } from '../src/sim.ts';
import { ground, POOLS, softAt, START, waterAt } from '../src/track.ts';
import { TUNING as T } from '../src/tuning.ts';
import { trembles } from './pace.ts';

/** Looks at a point ahead on the track and steers to it, and slows down before a bend. */
function bot({ car }: State, brave = 1): Input {
  const [right, , back] = axes(car.turn), v = Math.hypot(car.speed[0], car.speed[2]), s = -car.at[2], far = 5 + v * 0.55;
  const to = [roadX(s + far) - car.at[0], -s - far - car.at[2]], x = Math.atan2(to[0] * right[0] + to[1] * right[2], -(to[0] * back[0] + to[1] * back[2]));
  let bend = 0;
  for (let k = 4; k < 6 + v * 1.7; k += 3) bend = Math.max(bend, Math.abs(roadX(s + k + 5) - 2 * roadX(s + k) + roadX(s + k - 5)) / 25);
  const most = Math.min(21, Math.sqrt((4.6 - 1.3 * softAt(s + v)) * brave / (bend + 1e-3)));
  return { x: Math.max(-1, Math.min(1, x * 3.4 * (1 + v * 0.05))), go: v < most ? 1 : v > most + 1.5 ? -1 : 0, start: true };
}

const happened: Record<string, number> = Object.fromEntries(EVENTS.map((name) => [name, 0]));
function play(seed: number, policy: (s: State) => Input, late = 0, count = false): State {
  const sim = new Sim(seed), queue: Input[] = [];
  for (let i = 0; i < 240 / STEP; i++) {
    queue.push(policy(sim.state));
    sim.step(queue.length > late ? queue.shift()! : { x: 0, go: 0, start: true });
    if (count) for (const event of sim.events) happened[event] += 1;
    sim.events.length = 0;
    if (sim.state.phase === 'won' || sim.state.phase === 'lost') break;
  }
  return sim.state;
}

const games = Number(process.argv[2] ?? 24), seeds = Array.from({ length: games }, (_, i) => i + 1);
const brave = (seed: number) => (s: State) => bot(s, 0.75 + ((seed * 7) % 10) * 0.09); // careful and reckless drivers
const sum = (list: State[]) => ({ wins: list.filter((r) => r.phase === 'won').length, gates: +(list.reduce((n, r) => n + r.score, 0) / games).toFixed(1), backs: list.reduce((n, r) => n + r.backs, 0) });
const runs = seeds.map((seed) => play(seed, brave(seed), 0, true)), slow = seeds.map((seed) => play(seed, brave(seed), 18, true));
const idle = play(1, () => ({ x: 0, go: 0, start: true })), blind = seeds.slice(0, 10).map((seed) => play(seed, () => ({ x: 0, go: 1, start: true })));
const times = runs.map((r) => r.time).sort((a, b) => a - b);
console.log(JSON.stringify({ games, bot: sum(runs), 'with 300 ms': sum(slow), 'gas only': blind.filter((r) => r.phase === 'won').length, medianSeconds: +times[games >> 1].toFixed(1), happened }));

// The car itself.
const drive = (steps: number, input: Partial<Input>, scenario = 'at-240', seed = 1, each = (_: Sim) => {}) => { const sim = new Sim(seed); sim.scenario(scenario); for (let i = 0; i < steps; i++) { sim.step({ x: 0, go: 0, start: false, ...input }); each(sim); } return sim; };
{
  const { car } = drive(120, {}).state, load = car.wheels.reduce((n, w) => n + w.load, 0);
  assert(Math.abs(load / (T.mass * 9.81) - 1) < 0.03, `the four wheels carry ${load.toFixed(0)} N, the car weighs ${(T.mass * 9.81).toFixed(0)}`);
  assert(Math.hypot(...car.speed) < 0.25, `a parked car creeps at ${Math.hypot(...car.speed).toFixed(2)} m/s`);
  for (const w of car.wheels) assert(Math.abs(ground(w.x, w.z) - w.sink - w.y) < 0.09, 'a wheel stands beside the ground');
}
{
  // Wheels go up and down one by one: over a rough piece the four springs must not agree.
  let apart = 0, lean = 0;
  drive(300, { go: 0.6 }, 'at-240', 1, ({ state: { car } }) => { const long = car.wheels.map((w) => w.long); apart = Math.max(apart, Math.max(...long) - Math.min(...long)); lean = Math.max(lean, Math.abs(axes(car.turn)[0][1])); });
  assert(apart > 0.06 && lean > 0.02, `springs differ by ${apart.toFixed(3)} m, the body leans ${lean.toFixed(3)}`);
  const nose = (sim: Sim) => axes(sim.state.car.turn)[2][1], going = drive(150, { go: 1 }), high = nose(going);
  for (let i = 0; i < 18; i++) going.step({ x: 0, go: -1, start: false });
  assert(nose(going) > high + 0.01, `braking must dip the nose: ${high.toFixed(3)} to ${nose(going).toFixed(3)}`);
}
{
  // Mud: more slip than on gravel, and deeper marks.
  const firm = POOLS.length && drive(60, { go: 1 }, 'at-400'), soft = drive(60, { go: 1 }, 'at-1000');
  const mean = (sim: Sim, key: 'slip' | 'depth') => sim.marks.reduce((n, m) => n + m[key], 0) / sim.marks.length;
  assert(firm && mean(soft, 'slip') > mean(firm, 'slip') && mean(soft, 'depth') > mean(firm, 'depth') * 2, 'mud must be softer than gravel');
  for (const p of POOLS) assert(Math.min(...[-2, -1.5, -0.8, 0, 0.8, 1.5, 2].map((d) => ground(roadX(p.s) + d, -p.s))) < p.level - 0.05 && waterAt(p.s) === p.level, `the pool at ${p.s} m holds no water`);
  for (const p of POOLS) for (const d of [-3.4, 3.4]) assert(ground(roadX(p.s) + d, -p.s) > p.level - 0.02, `the pool at ${p.s} m runs out at its side`);
}
{
  // The round is over, and nobody holds a key: the car brakes, stands, and never drives away by itself.
  for (const [name, x] of [['nearly-won', 0], ['about-to-lose', 0.4]] as const) {
    const sim = drive(0, {}, name);
    for (let i = 0; i < 900 && sim.state.phase === 'playing'; i++) sim.step({ x, go: 1, start: false });
    assert(sim.state.phase !== 'playing', `${name} does not end`);
    const pace = () => Math.hypot(...sim.state.car.speed);
    for (let i = 0; i < 600; i++) sim.step({ x: 0, go: 0, start: false });
    const [x0, , z0] = sim.state.car.at, slow = pace();
    for (let i = 0; i < 600; i++) sim.step({ x: 0, go: 0, start: false });
    const [x1, , z1] = sim.state.car.at;
    assert(slow < 0.3 && pace() < 0.3 && Math.hypot(x1 - x0, z1 - z0) < 0.5, `${name}: ten seconds after the end the car does ${slow.toFixed(1)} m/s, and then moves ${Math.hypot(x1 - x0, z1 - z0).toFixed(1)} m`);
  }
  for (const p of POOLS) for (const d of [-5, -4, 4, 5]) assert(waterAt(p.s, d) < -100, `the grass beside the pool at ${p.s} m counts as water`);
  const sim = drive(300, { go: 1 }); sim.reset(2); assert.deepEqual(sim.save(), new Sim(2).save(), 'a new round must not remember the last one');
}
const same = () => play(7, brave(7));
assert.deepEqual(same(), same(), 'the same seed must drive the same stage');
{
  const a = drive(200, { go: 1, x: 0.2 }), saved = a.save(), b = new Sim(5); b.load(saved);
  for (let i = 0; i < 200; i++) { a.step({ x: -0.3, go: 1, start: false }); b.step({ x: -0.3, go: 1, start: false }); }
  assert.deepEqual(a.save(), b.save(), 'a loaded stage must go on the same way');
}
// The picture between two steps: metres along the track. The wheels are not measured, because on rough ground they change their speed by themselves.
const rolling = () => { const sim = drive(60, { go: 1 }, 'at-400'); sim.state.time = 0; return sim; };
trembles(rolling, (sim) => sim.step({ x: 0, go: 1, start: false }), between, ({ car }) => -car.at[2]);
{
  const sim = rolling(), from = structuredClone(sim.state);
  sim.step({ x: 1, go: 1, start: false });
  const to = sim.state, half = between(from, to, 0.5), { car } = half;
  car.at.forEach((v, i) => assert(Math.abs(v - (from.car.at[i] + to.car.at[i]) / 2) < 1e-9, 'half a step is half the way'));
  assert(Math.abs(Math.hypot(...car.turn) - 1) < 1e-9 && half.time > from.time && half.time < to.time);
  const other = structuredClone(from); other.car.turn = other.car.turn.map((v) => -v) as typeof car.turn; other.car.wheels[0].angle = to.car.wheels[0].angle - 0.2 + Math.PI * 200;
  const same = between(other, to, 0.5).car;
  same.turn.forEach((v, i) => assert(Math.abs(v - car.turn[i]) < 1e-9, 'a turn and its opposite are the same turn'));
  assert(Math.abs(same.wheels[0].angle - to.car.wheels[0].angle + 0.1) < 1e-6, 'the wheel must not spin back when its angle begins again');
  assert.equal(between({ ...from, backs: from.backs - 1 }, to, 0.5), to, 'a car that is put back does not fly there');
  assert.equal(between({ ...from, time: 90 }, to, 0.5), to, 'a new round is a cut');
}
assert(HUBS.length === 4 && START > 0);
assert(runs.every((r) => r.phase !== 'playing'), 'every stage must end');
const { wins } = sum(runs);
assert(wins > 0 && wins < games, `the bot wins ${wins} of ${games}: too hard or no challenge`);
assert(idle.phase === 'lost' && blind.every((r) => r.phase === 'lost'), 'standing still or only pressing the gas must not win');
const never = EVENTS.filter((name) => !happened[name]);
assert(!never.length, `never happened in ${games} games: ${never.join(', ')}. Players will not see it either`);
