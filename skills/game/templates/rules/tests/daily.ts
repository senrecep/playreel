// The same day gives the same round, and the ghost is the best round again, step by step. With the sim.ts of the web template. Run: node tests/daily.ts
import assert from 'node:assert/strict';
import { createDaily, daySeed, type Best } from '../src/daily.ts';
import { Sim, type Input, type State } from '../src/sim.ts';
import { TUNING as T } from '../src/tuning.ts';

const DAY = '2031-05-04';
/** Goes to the lowest coin, and runs from a rock that is nearer than `careful` pixels. */
const player = (careful: number) => (s: State): Input => {
  const rock = s.rocks.find((r) => s.player.y - r.y < careful && Math.abs(r.x - s.player.x) < 60), coin = s.coins.toSorted((a, b) => b.y - a.y)[0];
  return { x: rock ? Math.sign(s.player.x - rock.x) || 1 : coin && Math.abs(coin.x - s.player.x) > 6 ? Math.sign(coin.x - s.player.x) : 0, start: s.phase === 'ready' };
};
function play(pick: (s: State) => Input, kept?: unknown, title = 0) {
  const daily = createDaily(DAY, kept), sim = new Sim(daily.seed), way: State[] = [], ghost: (State | undefined)[] = [];
  while (sim.state.phase === 'ready' || sim.state.phase === 'playing') {
    const input = title-- > 0 ? { x: 0, start: false } : pick(sim.state);
    daily.step(input, sim.state);
    sim.step(input);
    if (sim.state.phase === 'ready') continue;
    way.push(structuredClone(sim.state));
    if (daily.ghost) ghost.push(structuredClone(daily.ghost()));
  }
  return { best: JSON.parse(JSON.stringify(daily.best(sim.state))) as Best, way, ghost }; // as from storage
}
const first = play(player(0)), { best, ghost } = play(player(190), first.best, 600); // he reads the title for ten seconds
assert.deepEqual(play(player(0)), first, 'the same day and the same hands give the same round');
assert(ghost.length > first.way.length);
for (const [i, s] of ghost.entries()) assert.deepEqual(s, first.way[Math.min(i, first.way.length - 1)], `step ${i}: the ghost is not the round that was kept`);
assert(best.score > first.best.score);
assert.deepEqual(play(player(0), best).best, best, 'a worse round does not replace the best');
console.log(JSON.stringify([first.best, best].map((b) => ({ seconds: Math.round(b.time), bytes: JSON.stringify(b).length }))));

const late = (kept?: unknown) => createDaily(DAY, kept).best({ ...new Sim().state, score: 99 });
assert.deepEqual([late(best), late()], [best, undefined], 'a round that went on from a save has no beginning to play');

const middle = createDaily(DAY, best);
middle.step({ x: 0, start: true }, first.way[9]);
assert.equal(middle.ghost!(), undefined, 'nor a ghost');

// Another day, a broken save and a changed game: no ghost, and no error.
const ghostOf = (kept: unknown, day = DAY) => createDaily(day, kept).ghost, logs = [null, [null], [{ steps: 1e12, input: { x: 0, start: true } }], [{ steps: 0.5, input: {} }]];
assert(ghostOf(best) && !ghostOf(best, '2031-05-05'));
for (const broken of [null, 'x', {}, { ...best, round: null }, { ...best, score: 99 }, ...logs.map((log) => ({ ...best, round: { log } }))]) assert(!ghostOf(broken), JSON.stringify(broken)?.slice(0, 80));
T.rockSpeed += 20;
assert(!ghostOf(best), 'with other numbers it is another round');

// Ten years of days, and every seed once.
assert.equal(new Set(Array.from({ length: 3650 }, (_, i) => daySeed(new Date(Date.UTC(2031, 0, 1 + i)).toISOString().slice(0, 10)))).size, 3650);
