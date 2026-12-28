// Walks many seeded rounds in plain Node, and looks after the camera in every step. Run: node tests/bot.ts [games]
import assert from 'node:assert/strict';
import { createEye, follow, isThin, solid, sweep, wrap, type P, type Place } from '../src/follow.ts';
import { PLACE, walls } from '../src/place.ts';
import { makeRng } from '../src/rng.ts';
import { between, EVENTS, REST, Sim, STEP, type Input, type State } from '../src/sim.ts';
import { createSteps } from '../src/steps.ts';
import { drag, zone } from '../src/stick.ts';
import { TUNING as T } from '../src/tuning.ts';
import { createBody, walk, type Body } from '../src/walk.ts';

const far = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]));

/** A fair player who never touches the camera: goes from lamp to lamp by the doors, and hops where the floor ends. */
const WAY: [number, number][] = [[0, -34.5], [0, -37.5], [1.75, -43.2], [1.75, -45.4], [0, -47.8], [0, -57], [0, -64.4]];
function createBot(seed: number, late = 0): (s: State) => Input {
  const random = makeRng(seed);
  let next = 0, drift = 0;
  return ({ player: p, eye, lamps }) => {
    while (next < WAY.length && (p.z < WAY[next][1] - 1 || Math.hypot(WAY[next][0] - p.x, WAY[next][1] - p.z) < 0.5)) next++;
    const door = WAY[next], lamp = lamps.find((l) => !l.on && (!door || l.z > door[1]) && Math.abs(l.y - p.y) < 4);
    const [x, z] = lamp ? [lamp.x, lamp.z] : door ?? [0, -70];
    drift += (random() - 0.5) * 0.12 - drift * 0.05; // Nobody walks straight.
    const turn = wrap(Math.atan2(p.x - x, p.z - z) + drift - eye.frame), edge = p.ground && p.y > 1 && p.z > -56 && p.z < -54.9 + late * STEP * T.run; // Who is slow presses earlier.
    return { ...REST, start: true, move: [-Math.sin(turn), Math.cos(turn)], jump: edge, held: true };
  };
}

/** Is a point inside something the camera must not see from within, or under the ground? */
const buried = ([x, y, z]: P, place: Place = PLACE) => y < place.ground(x, z) || place.boxes.some(({ a, b }) => x > a[0] && x < b[0] && y > a[1] && y < b[1] && z > a[2] && z < b[2]);
/** Points on the way from the camera to the head, asked one by one: another way than the one in follow.ts. */
function sees(s: State): boolean {
  const { at } = s.eye, head = [s.player.x, s.player.y + T.head, s.player.z], solidOnes = { ...PLACE, boxes: PLACE.boxes.filter((b) => !isThin(b, T.thin)) };
  for (let k = 0; k < 1; k += 0.02) if (buried(at.map((v, i) => v + (head[i] - v) * k) as P, solidOnes)) return false;
  return true;
}

const happened: Record<string, number> = Object.fromEntries(EVENTS.map((name) => [name, 0]));
/** What the camera did, over many rounds. All in metres, radians and steps. */
const record = () => ({ steps: 0, blind: 0, inside: 0, near: 0, jumps: 0, jump: 0, back: 0, selfTurn: 0 });
type Camera = ReturnType<typeof record>;
function watch(camera: Camera, was: State, s: State): void {
  camera.steps += 1;
  if (!sees(s)) camera.blind += 1;
  if (buried(s.eye.at)) camera.inside += 1;
  if (s.eye.far < 1) camera.near += 1;
  if (s.eye.far < was.eye.far - 0.5) camera.jumps += 1;
  camera.jump = +Math.max(camera.jump, was.eye.far - s.eye.far).toFixed(2);
  camera.back = +Math.max(camera.back, s.eye.far - was.eye.far).toFixed(3);
  if (s.eye.rest > 0 && s.eye.rest < T.wait && s.eye.stay === 0) camera.selfTurn = Math.max(camera.selfTurn, +Math.abs(wrap(s.eye.yaw - was.eye.yaw)).toFixed(6));
}
function play(seed: number, policy: (s: State) => Input, late = 0, camera?: Camera): State {
  const sim = new Sim(seed), queue: Input[] = [];
  for (let i = 0; i < (T.seconds + 1) / STEP; i++) {
    const was = camera && structuredClone(sim.state);
    queue.push(policy(sim.state));
    sim.step(queue.length > late ? queue.shift()! : { ...REST, start: true });
    if (camera) { watch(camera, was!, sim.state); for (const event of sim.events) happened[event] += 1; }
    sim.events.length = 0;
    if (sim.state.phase === 'won' || sim.state.phase === 'lost') break;
  }
  return sim.state;
}

const games = Number(process.argv[2] ?? 40), seeds = Array.from({ length: games }, (_, i) => i + 1);
const walked = record(), wild = record();
const runs = seeds.map((seed) => play(seed, createBot(seed), 0, walked)), slow = seeds.map((seed) => play(seed, createBot(seed, 18), 18));
const idle = play(1, () => ({ ...REST, start: true }), 0, record());
const wins = (list: State[]) => list.filter((s) => s.phase === 'won').length;
const times = runs.map((s) => s.time).sort((a, b) => a - b);

// Somebody who presses anything, looks anywhere, and starts at every place: this finds the corners that a sensible player does not.
for (let seed = 1; seed <= 60; seed++) {
  const random = makeRng(seed), sim = new Sim(seed);
  let input = REST;
  sim.scenario(`at-${(seed * 1.37) % 71}`);
  if (buried([sim.state.player.x, sim.state.player.y + 1, sim.state.player.z])) continue;
  for (let i = 0; i < 1200 && sim.state.phase === 'playing'; i++) {
    if (i % 25 === 0) {
      const a = random() * 7, looks = random() < 0.4;
      input = { ...REST, move: random() < 0.85 ? [Math.sin(a), Math.cos(a)] : [0, 0], turn: looks ? [random() * 0.1 - 0.05, random() * 0.04 - 0.02] : [0, 0], hand: looks, jump: random() < 0.3, held: random() < 0.5 };
    }
    const was = structuredClone(sim.state);
    sim.step(input);
    input = { ...input, jump: false };
    watch(wild, was, sim.state);
    const { x, y, z } = sim.state.player;
    assert(!buried([x, y + 0.4, z]) && y > PLACE.ground(x, z) - 0.01, `the figure is in a wall: seed ${seed}, step ${i}, at ${x}, ${y}, ${z}`);
  }
}
console.log(JSON.stringify({ games, wins: wins(runs), 'with 300 ms': wins(slow), idle: idle.phase, medianSeconds: +times[games >> 1].toFixed(1), happened, walked, wild }));
assert.deepEqual(play(7, createBot(7)), play(7, createBot(7)), 'the same seed must replay the same round');
assert(wins(runs) >= games * 0.9, 'somebody who never touches the camera must get through'); // A place to walk in, no contest: only who stands still loses.
assert.equal(idle.phase, 'lost');
const never = EVENTS.filter((name) => !happened[name]);
assert(!never.length, `never happened in ${games} games: ${never.join(', ')}. Players will not see it either`);
for (const [name, c] of Object.entries({ walked, wild })) {
  assert(c.blind < c.steps * 0.01, `${name}: the camera does not see him in ${c.blind} of ${c.steps} steps`);
  assert.equal(c.inside, 0, `${name}: the camera is in something solid or under the ground`);
  assert(c.back <= T.back * STEP + 0.001, `${name}: the camera flies back at ${c.back / STEP} m/s`);
  assert.equal(c.selfTurn, 0, `${name}: the camera turns by itself within ${T.wait} s after the hand`);
}
assert(walked.jump < 0.7, `on the way through the camera jumps by ${walked.jump} m`);

// The camera alone, in places made for one question each.
const box = (x: number, z: number, wide: number, deep: number) => ({ a: [x - wide / 2, 0, z - deep / 2] as P, b: [x + wide / 2, 5, z + deep / 2] as P });
const flat = (...boxes: Place['boxes']): Place => ({ ground: () => 0, boxes });
const hands = { turn: [0, 0] as [number, number], hand: false, help: true, moving: true };
const him = (x = 0, z = 0, vx = 0, vz = 0, y = 0, ground = true) => ({ x, y, z, vx, vz, ground });
/** Walks at 4 m/s in a straight line and asks after every step. */
function stroll(place: Place, seconds: number, [vx, vz]: [number, number], each: (eye: ReturnType<typeof createEye>, t: number) => void, hand: (t: number) => Partial<typeof hands> & { stay?: P } = () => ({})) {
  const eye = createEye(him(), 0, place, T);
  for (let t = STEP; t < seconds; t += STEP) { follow(eye, him(vx * t, vz * t, vx, vz), { ...hands, ...hand(t) }, place, STEP, T); each(eye, t); }
  return eye;
}
stroll(flat(box(0.05, -3, 0.16, 0.16)), 1.2, [0, -4], (eye) => assert.equal(eye.far, T.distance, 'a pole between them pulls the camera in'));
{
  const seen: number[] = [], wall = flat(box(0, 3, 9, 0.4)); // He walks away from a wall that stood right behind him.
  const eye = createEye(him(0, 2), 0, wall, T);
  assert(eye.at[2] < 2.8 - T.lens + 0.01, 'the camera begins in front of the wall and not behind it');
  for (let t = 0; t < 3; t += STEP) { follow(eye, him(0, 2 - 4 * t, 0, -4), hands, wall, STEP, T); seen.push(eye.far); }
  assert(seen.every((v, i) => !i || v - seen[i - 1] <= T.back * STEP + 1e-6) && seen.at(-1) === T.distance, 'it goes back slowly, and all the way');
}
{
  // To the right, seen from behind. The hand turns for 0.2 s: then nothing for `wait`, and after that it comes round by itself.
  const yaws: [number, number][] = [];
  stroll(flat(), 5, [4, 0], (eye, t) => yaws.push([t, eye.yaw]), (t) => (t > 1.5 && t < 1.7 ? { turn: [0.02, 0] } : {}));
  const at = (t: number) => yaws.find(([s]) => s >= t)![1];
  assert(at(1.4) < -0.1, 'without a hand it comes round to his way');
  assert.equal(at(1.75), at(2.65), 'it waits after the hand');
  assert(at(4.9) < at(2.65) - 0.1, 'and then it helps again');
  assert.equal(stroll(flat(), 3, [4, 0], () => {}, () => ({ help: false })).yaw, 0, 'the setting turns the help off');
  assert.equal(stroll(flat(), 3, [4, 0], () => {}, () => ({ hand: true })).yaw, 0, 'a finger that rests on it is a hand too');
  assert.equal(stroll(flat(box(0, 1.5, 40, 0.4)), 2, [4, 0], () => {}).yaw, 0, 'with a wall behind it the help turns into the wall');
  assert(Math.abs(stroll(flat(), 3, [0, 4], () => {}).yaw) < 1e-6, 'who walks towards the camera is not turned round');
}
{
  const place = flat(), eye = createEye(him(), 0, place, T), high = eye.at[1];
  for (let t = 0; t < 2 * T.rise; t += STEP) { follow(eye, him(0, 0, 0, 0, T.hop * (1 - (t / T.rise - 1) ** 2), false), hands, place, STEP, T); assert(Math.abs(eye.at[1] - high) < 0.01, 'a hop lifts the camera'); }
  const run = stroll(place, 3, [0, -4], () => {}), late = -4 * (3 - STEP) - run.spot[2];
  assert(Math.abs(late) < 0.1, `the camera is ${late} m behind him`);
}
{
  const seat: P = [4, 3, -6], eye = stroll(flat(), 4, [0, -1.5], () => {}, (t) => ({ stay: t > 1 && t < 3 ? seat : undefined })), there = stroll(flat(), 2.5, [0, -1.5], () => {}, (t) => ({ stay: t > 1 ? seat : undefined }));
  assert(far(there.at, seat) < 1e-6 && there.frame === 0, 'it stays where it was told, and ahead stays ahead while he walks on');
  const frames: [number, number, number][] = []; // He holds the stick all the time. The hand turns the camera long after the seat, from 5 to 6 s.
  stroll(flat(), 7, [0, -4], (e, t) => frames.push([t, e.yaw, e.frame]), (t) => ({ help: false, stay: t > 1 && t < 3 ? seat : undefined, turn: [t > 5 && t < 6 ? 0.026 : 0, 0] }));
  const gap = (t: number) => { const [, yaw, frame] = frames.find(([s]) => s >= t)!; return Math.abs(wrap(yaw - frame)); };
  assert(gap(4.9) > 0.5 && gap(6.1) < 0.02, `after a seat the hand turns the camera and not his way: ${gap(6.1)}`);
  assert(frames.every(([, , frame], i) => !i || Math.abs(wrap(frame - frames[i - 1][2])) < 0.3), 'and his way does not jump');
  assert(Math.abs(eye.far - T.distance) < 1e-6 && eye.stay === 0, 'and it comes back');
}
{
  const hillside: Place = { ground: (_, z) => -z * 0.5, boxes: [] }, eye = createEye(him(), 0, hillside, T), up = (help: boolean) => follow(eye, him(0, 0, 0, -4), { ...hands, help }, hillside, STEP, T);
  for (let t = 0; t < 3; t += STEP) up(true);
  const { tilt, at } = eye;
  up(false);
  assert(tilt > 0.1 && eye.tilt === 0 && Math.abs(eye.pitch - T.pitch - tilt) < 1e-9 && far(eye.at, at) < 0.05, 'switched off, the help leaves its nod to the hand, without a jump');
}
assert(solid({ ...createEye(him(), 0, flat(), T), at: [0, 1.4, 0.4], look: [0, 1.4, 0] }) === 0 && solid(createEye(him(), 0, flat(), T)) === 1);
assert.equal(sweep(flat(box(0, 5, 2, 2)), [0, 1, 0], [0, 1, 8], T), (4 - T.lens) / 8);

// The figure alone.
const go = (body: Body, place: Place, seconds: number, wish: (t: number, body: Body) => Partial<Input>, each: (body: Body) => void = () => {}) => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += STEP) { const what = walk(body, { ...REST, ...wish(t, body) }, 0, place, STEP, T); if (what) seen.push(what); each(body); }
  return seen;
};
{
  const top = (held: boolean) => { let most = 0, body = createBody(0, 0, 0, flat()); go(body, flat(), 1, (t) => ({ jump: t === 0, held }), (b) => { most = Math.max(most, b.y); }); return most; };
  assert(Math.abs(top(true) - T.hop) < 0.1 && top(false) > T.hop * 0.4 && top(false) < T.hop * 0.7, `a held hop goes ${top(true)} m high, a tap ${top(false)}`);
  // The kindnesses. An edge at z = -2: he runs over it and presses late.
  const edge: Place = { ground: () => 0, boxes: [{ a: [-2, 0, -2], b: [2, 2, 2] }] };
  const press = (after: number) => { const body = createBody(0, 0, 0, edge); body.y = 2; let left = -1; return go(body, edge, 1.2, (t, b) => { if (left < 0 && !b.ground) left = t; return { move: [0, 1], jump: left >= 0 && Math.abs(t - left - after) < STEP / 2, held: true }; }).includes('hop'); };
  assert(press(0.05) && !press(0.15), 'a press shortly after the edge counts, a late one does not');
  const early = (before: number) => { const body = { ...createBody(0, 0, 0, flat()), y: 1, ground: false, air: 9 }, lands = Math.sqrt(2 / ((2 * T.hop) / T.rise ** 2)); return go(body, flat(), 0.8, (t) => ({ jump: Math.abs(t - (lands - before)) < STEP / 2, held: true })).includes('hop'); };
  assert(early(0.08) && !early(0.25), 'a press shortly before the landing counts, an old one is forgotten');
}
{
  const climb = (grade: number) => { const slope: Place = { ground: (_, z) => -z * grade, boxes: [] }, body = createBody(0, 0, 0, slope); go(body, slope, 2, () => ({ move: [0, 1] })); return body; };
  const easy = climb(0.5), hard = climb(1.2);
  assert(Math.abs(Math.hypot(easy.vx, easy.vz) * Math.hypot(1, 0.5) - T.run) < 0.05, 'the speed over the ground is the same uphill');
  assert(hard.z >= 0, `he climbs what is too steep: ${hard.z}`);
  // Nor by hopping: one hop from the foot is all he gets, however often he presses.
  for (const every of [6, 12, 20, 30, 45]) {
    for (const [name, place, x, z] of [['grade 1.2', { ground: (_, z) => Math.max(0, -z * 1.2), boxes: [] }, 0, 1], ['the mound', PLACE, 10.5, -3]] as [string, Place, number, number][]) {
      const body = createBody(x, z, 0, place);
      let i = 0, top = 0;
      go(body, place, 5, () => ({ move: [0, 1], jump: i++ % every === 0, held: true }), (b) => { top = Math.max(top, b.y); });
      assert(top < 2, `he hops up what is too steep: ${name}, a press every ${every} steps, ${top} m high`);
    }
  }
  // Stairs, and a slope, that rise under a ceiling: he stops with his head below it, and can go back.
  const slab = (y: number) => ({ a: [-3, y, -9] as P, b: [3, y + 0.5, -1] as P });
  for (const [name, place, high] of [['stairs', { ground: () => 0, boxes: [...[1, 2, 3, 4, 5, 6].map((i) => ({ a: [-3, 0, -9] as P, b: [3, i * 0.28, -i * 0.5] as P })), slab(2.3)] }, 2.3], ['a slope', { ground: (_, z) => Math.max(0, -z * 0.3), boxes: [slab(2.2)] }, 2.2]] as [string, Place, number][]) {
    for (const move of [[0, 1], [0.6, 0.8]] as [number, number][]) for (const every of [1e9, 20]) {
      const body = createBody(0, 1, 0, place);
      let i = 0, deep = 0;
      go(body, place, 1.2, () => ({ move, jump: ++i % every === 0, held: true }), (b) => { if (Math.abs(b.x) < 3 && b.z < -1 && b.z > -9) deep = Math.max(deep, b.y + T.tall - high); });
      assert(deep < 1e-6, `${name}: his head is ${deep} m in the ceiling`);
      go(body, place, 2, () => ({ move: [0, -1] }));
      assert(body.z > 0, `${name}: he is stuck under the ceiling at ${body.z}`);
    }
  }
  {
    const block: Place = { ground: () => 0, boxes: [{ a: [-2, 0, -2], b: [2, 2, 2] }] }, body = { ...createBody(0, -1.5, 0, block), y: 2 };
    let most = 0, z = body.z;
    go(body, block, 5, () => ({ move: [0, 0.1] }), (b) => { most = Math.max(most, z - b.z); z = b.z; });
    assert(body.y === 0 && most < 0.05, `a slow walk over an edge ends in a jerk of ${most} m`);
  }
  let drawn = 0, was = 0;
  const stairs: Place = { ground: () => 0, boxes: [1, 2, 3].map((i) => ({ a: [-2, 0, -9] as P, b: [2, i * 0.28, -i] as P })) }, body = createBody(0, 0, 0, stairs);
  go(body, stairs, 1.5, () => ({ move: [0, 1] }), (b) => { drawn = Math.max(drawn, Math.abs(b.y - b.stair - was)); was = b.y - b.stair; });
  assert(Math.abs(body.y - 0.84) < 1e-6 && drawn < 0.07, `on a stair the picture jumps by ${drawn} m`);
}

// The stick: a slow circle stays a circle, begins at zero, and is all the way before the edge.
for (let a = 0; a < 6.3; a += 0.1) {
  const [x, y] = zone(Math.cos(a) * 0.4, Math.sin(a) * 0.4), [ex, ey] = zone(Math.cos(a) * 0.151, Math.sin(a) * 0.151);
  assert(Math.abs(Math.atan2(y, x) - Math.atan2(Math.sin(a), Math.cos(a))) < 1e-9 && Math.abs(Math.hypot(x, y) - 1 / 3) < 1e-9 && Math.hypot(ex, ey) < 0.002);
}
assert.deepEqual([zone(0.14, 0), zone(0, -0.95)], [[0, 0], [0, -1]]);
assert.deepEqual(drag([0, 0], [100, 0], 50), [50, 0]);

// The picture on screens of any pace. In whole steps it trembles: "Even on every screen" in feel.md. He and the camera are measured, and the way between them.
const trembles: Record<string, string> = {};
for (const rate of [60, 75, 100, 120, 144]) {
  const sim = new Sim(1), rows = { steps: [] as number[], him: [] as number[], camera: [] as number[] };
  sim.scenario('at-26');
  const loop = createSteps(sim, () => sim.step({ ...REST, move: [0, 1], turn: [0.004, 0], hand: true }), between);
  let last: { steps: P; him: P; camera: P } | undefined;
  for (let t = 0; t < 1.4; t += 1 / rate) {
    loop.run(1 / rate);
    const { player: p, eye } = loop.shown, now = { steps: [...sim.state.eye.at] as P, him: [p.x, p.y, p.z] as P, camera: eye.at };
    if (last && t > 0.6) for (const key of ['steps', 'him', 'camera'] as const) rows[key].push(far(now[key], last[key]) * rate);
    last = now;
  }
  const share = (v: number[]) => v.slice(1).reduce((sum, a, i) => sum + Math.abs(a - v[i]), 0) / v.slice(1).reduce((a, b) => a + b);
  trembles[rate] = `${share(rows.steps).toFixed(3)} ${share(rows.him).toFixed(3)} ${share(rows.camera).toFixed(3)}`;
  assert(share(rows.him) < 0.01 && share(rows.camera) < 0.01, `at ${rate} pictures a second it trembles: ${trembles[rate]}`);
  assert(rate === 60 || share(rows.steps) > 0.1, 'this measures nothing');
}
console.log(JSON.stringify({ 'steps, him, camera': trembles }));
{
  const sim = new Sim(3), bot = createBot(3);
  for (let i = 0; i < 700; i++) sim.step(bot(sim.state));
  const other = new Sim(9); other.load(sim.save());
  for (let i = 0; i < 200; i++) { const input = { ...REST, move: [0.3, 1] as [number, number] }; sim.step(input); other.step(input); }
  assert.deepEqual(other.save(), sim.save(), 'a loaded round must go on the same way');
}
