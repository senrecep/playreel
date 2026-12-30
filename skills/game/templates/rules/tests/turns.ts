// Plays 10,000 random duels and says what each card is worth. In a card game this replaces tests/bot.ts. Run: node tests/turns.ts
import assert from 'node:assert/strict';
import { makeRng, type Rng } from '../src/rng.ts';
import { apply, CARDS, deal, foresee, moves, RULES, why, type Cards, type Move, type State } from '../src/turns.ts';

const LIMIT = 1000, SIZE = 12; // moves in one game, cards in one deck
const pick = <T>(list: T[], random: Rng) => list[Math.floor(random() * list.length)];
const cardsOf = (s: State) => s.sides.map((p) => [...p.deck, ...p.hand, ...p.used].sort().join());

/** Random decks, random moves. `share` is how often a deck won, counted once for each copy of the card in it. An even card has 0.5. */
function tournament(games: number, cards: Cards) {
  const names = Object.keys(cards), count = Object.fromEntries(names.map((n) => [n, { won: 0, all: 0 }]));
  let first = 0, longest = 0, turns = 0;
  for (let seed = 1; seed <= games; seed++) {
    const random = makeRng(seed), deck = () => Array.from({ length: SIZE }, () => pick(names, random)), decks: [string[], string[]] = [deck(), deck()];
    let s = deal(decks, seed), steps = 0;
    const cardsAtStart = cardsOf(s);
    for (; s.winner === undefined; steps++) {
      assert(steps < LIMIT, `seed ${seed} does not end`);
      s = apply(s, pick(moves(s, cards), random), cards)!.state;
      assert.deepEqual(cardsOf(s), cardsAtStart, `seed ${seed}: a card was lost or doubled`);
    }
    for (const side of [0, 1]) for (const name of decks[side]) { count[name].all++; count[name].won += Number(s.winner === side); }
    first += Number(s.winner === 0);
    longest = Math.max(longest, steps);
    turns += s.turn;
  }
  return { first: first / games, longest, turns: turns / games, share: Object.fromEntries(names.map((n) => [n, count[n].won / count[n].all])) };
}

const even = tournament(10_000, CARDS);
console.log(JSON.stringify(even, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)));
assert(Math.abs(even.first - 0.5) < 0.05, `the side that begins wins ${even.first}`);
for (const [name, share] of Object.entries(even.share)) assert(Math.abs(share - 0.5) < 0.1, `${name} wins ${share}`);
const strong = tournament(1000, { ...CARDS, strike: { cost: 0, effects: [{ do: 'hit', by: 12 }] } }).share;
assert(Object.values(strong).every((share) => share <= strong.strike) && strong.strike > even.share.strike + 0.02, 'a card that is far too strong must stand out');

// Undo gives back the whole state, and the same moves then bring the same cards.
const names = Object.keys(CARDS), random = makeRng(7);
let state = deal([[...names, ...names], [...names, ...names]], 7);
const history: State[] = [], written: string[] = [], played: Move[] = [];
while (state.winner === undefined) {
  history.push(state);
  written.push(JSON.stringify(state));
  played.push(pick(moves(state), random));
  state = apply(state, played.at(-1)!)!.state;
}
assert.equal(JSON.stringify(played.reduce((s, m) => apply(s, m)!.state, history[0])), JSON.stringify(state));
while (history.length) assert.equal(JSON.stringify(history.pop()), written.pop(), 'undo must give back the whole state, with the generator');

// What is foreseen is what happens, it does not depend on what the player cannot know, and each move that is not possible has its reason.
const chance = makeRng(11), seen = new Set<string>();
for (let tried = 0, seed = 1, s = deal([[...names, ...names], [...names, ...names]], seed); tried < 10_000; tried++) {
  const move: Move = chance() < 0.15 ? 'end' : Math.floor(chance() * (s.sides[s.who].hand.length + 1));
  const written = JSON.stringify(s), reason = why(s, move), said = foresee(s, move), done = apply(s, move);
  const turned = structuredClone(s);
  for (const side of turned.sides) side.deck.reverse();
  turned.sides[s.who ? 0 : 1].hand.push('strike'); // between its turns it is empty
  turned.rng++;
  assert.deepEqual(foresee(turned, move), said, `move ${tried}: the answer shows a deck, the other hand or the generator`);
  assert.equal(JSON.stringify(s), written, `move ${tried}: asking changed the state`);
  assert.equal(!done, reason !== undefined, `move ${tried}: ${reason}`);
  assert.equal(!said, !done || move === 'end', `move ${tried}: foreseen`);
  if (reason) {
    seen.add(reason);
    const me = s.sides[s.who], card = move === 'end' ? undefined : me.hand[move];
    assert(reason === 'over' ? s.winner !== undefined : reason === 'card' ? !card : reason === 'plays' ? s.plays >= RULES.plays : CARDS[card!].cost > me.energy, `move ${tried}: not ${reason}`);
  }
  if (done && said) {
    s.sides.forEach((p, i) => {
      const q = done.state.sides[i], d = said.sides[i];
      assert.deepEqual([p.hp + d.hp, p.guard + d.guard, p.energy + d.energy], [q.hp, q.guard, q.energy], `move ${tried}`);
    });
    assert.equal(done.state.sides[s.who].hand.length, s.sides[s.who].hand.length - 1 + said.draws, `move ${tried}: cards drawn`);
  }
  // A finished duel is asked once more before the next one is dealt.
  if (s.winner !== undefined) { seed++; s = deal([[...names, ...names], [...names, ...names]], seed); }
  else if (done) s = done.state;
}
assert.deepEqual([...seen].sort(), ['card', 'energy', 'over']); // random play does not reach the limit of plays: see the end

// The order of the effects, a hand without energy, the end of the game, and two free cards that draw each other.
const table = (hand: string[], more: Partial<State['sides'][0]> = {}): State => {
  const s = deal([[], []], 1);
  Object.assign(s.sides[0], { hand, ...more });
  return s;
};
const parry = apply(table(['parry']), 0)!;
assert.deepEqual(parry.events.map((e) => [e.type, e.side]), [['play', 0], ['guard', 0], ['hit', 1]]);
assert.deepEqual([parry.state.sides[0].guard, parry.state.sides[1].hp], [3, RULES.hp - 3]);
assert.equal(apply(table(['smash'], { energy: 1 }), 0), undefined);
assert.equal(apply(table(['strike']), 1), undefined);
const last = table(['parry']);
last.sides[1].hp = 3;
const won = apply(last, 0)!;
assert.equal(won.events.at(-1)!.type, 'won');
assert.deepEqual([won.state.winner, moves(won.state), apply(won.state, 'end')], [0, [], undefined]);
const free: Cards = { a: { cost: 0, effects: [{ do: 'draw', by: 1 }] } };
let loop = table(['a', 'a']), plays = 0;
for (; moves(loop, free).length > 1; plays++) loop = apply(loop, 0, free)!.state;
assert.deepEqual([plays, why(loop, 0, free), foresee(loop, 0, free)], [RULES.plays, 'plays', undefined]);
