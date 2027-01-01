// Lets players with one known fault lose, and checks that the card names it and that its advice helps. Run: node tests/verdict.ts
import assert from 'node:assert/strict';
import { FOE, type Move, type State } from '../src/turns.ts';
import { FAULTS, LEAST, review, type Turn } from '../src/verdict-duel.ts';
import { verdict } from '../src/verdict.ts';
import { choose, duel } from './duellist.ts';

const good = (s: State) => choose(s, FOE, true);
const players: Record<string, (s: State) => Move> = {
  open: (s) => choose(s, FOE, true, (card) => card !== 'shield'), // never guards
  idle: (s) => (s.plays ? 'end' : good(s)),                            // one card in each turn
  good,
};
const GAMES = 300, result = Object.fromEntries(Object.entries(players).map(([name, pick]) => {
  const said: Record<string, number> = { open: 0, idle: 0, nothing: 0 };
  let won = 0;
  for (let seed = 1; seed <= GAMES; seed++) {
    const turns: Turn[] = [], end = duel(seed, pick, FOE, (start, end) => turns.push(review(start, end)));
    if (end.winner === 0) won++; else said[verdict(turns, FAULTS, LEAST)?.id ?? 'nothing']++;
  }
  return [name, { won: won / GAMES, said, lost: GAMES - won }];
}));
console.log(JSON.stringify(result));
for (const fault of ['open', 'idle']) {
  const { said, lost, won } = result[fault];
  assert(said[fault] / lost > 0.9, `${fault}: the card names something else, ${JSON.stringify(said)}`);
  assert(result.good.won > won + 0.3, `${fault}: who follows the advice must win more`);
}
assert(result.good.said.nothing / result.good.lost > 0.7, 'who made no great mistake must not be blamed');
assert.equal(verdict([], FAULTS, LEAST), undefined);
