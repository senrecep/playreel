// Plays many seeded games in plain Node and prints the balance. Run: node tests/bot.ts [games]
import assert from 'node:assert/strict';
import { EVENTS, Sim, STEP, type Input, type State } from '../src/sim.ts';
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

console.log(JSON.stringify({
  games, wins, losses: runs.filter((r) => r.phase === 'lost').length,
  medianSeconds: +times[games >> 1].toFixed(1), idleWins: idle.filter((r) => r.phase === 'won').length, happened,
}));

assert.deepEqual(play(7, bot), play(7, bot), 'the same seed must replay the same game');
assert(runs.every((r) => r.phase !== 'playing'), 'every game must end');
assert(wins > 0, 'the bot never wins: too hard or impossible');
assert(wins < games, 'the bot never loses: there is no challenge');
assert(idle.every((r) => r.phase !== 'won'), 'doing nothing must not win');
const never = EVENTS.filter((name) => !happened[name]);
assert(!never.length, `never happened in ${games} games: ${never.join(', ')}. Players will not see it either`);
