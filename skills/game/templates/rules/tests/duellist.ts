// A player for turns.ts against a foe. Used by tests/turns.ts and tests/verdict.ts.
import { apply, CARDS, deal, FOE, moves, type Foe, type Move, type State } from '../src/turns.ts';
import { best } from '../src/verdict-duel.ts';

const ALL = Object.keys(CARDS);

/** `read`: he looks at the sign of the foe. Otherwise he reckons with the mean of all its moves. */
export function choose(s: State, foe: Foe, read: boolean, may = (_: string) => true): Move {
  const { hand } = s.sides[0], free = hand.findIndex((card, i) => ['breath', 'study'].includes(card) && moves(s).includes(i));
  return free >= 0 ? free : best(s, foe, read ? [s.next!] : Object.keys(foe.moves), may).play[0] ?? 'end';
}

/** One duel with two of each card. `each` gets the state at the beginning and at the end of each turn. */
export function duel(seed: number, pick: (s: State) => Move, foe = FOE, each?: (start: State, end: State) => void): State {
  let s = deal([[...ALL, ...ALL], []], seed, foe), start = s;
  while (s.winner === undefined) {
    const move = pick(s);
    if (move === 'end') each?.(start, s);
    s = apply(s, move, CARDS, foe)!.state;
    if (move === 'end') start = s;
  }
  return s;
}
