// A card duel by turns as an example: deck, hand, energy, and effects that run one after the other. A move is a pure function, as in puzzle.ts.
import { draw as roll } from './puzzle.ts';

/** `hit` goes to the other side, everything else to the one who plays the card. */
export interface Effect { do: 'hit' | 'guard' | 'draw' | 'energy'; by: number }
/** The effects run in this order: "draw, then hit" is another card than "hit, then draw". */
export interface Card { cost: number; effects: Effect[] }
export type Cards = Record<string, Card>;
export const CARDS: Cards = {
  strike: { cost: 1, effects: [{ do: 'hit', by: 6 }] },
  shield: { cost: 1, effects: [{ do: 'guard', by: 6 }] },
  smash: { cost: 2, effects: [{ do: 'hit', by: 13 }] },
  study: { cost: 1, effects: [{ do: 'draw', by: 2 }] },
  parry: { cost: 1, effects: [{ do: 'guard', by: 3 }, { do: 'hit', by: 3 }] },
  breath: { cost: 0, effects: [{ do: 'energy', by: 1 }] },
};
/** A foe without cards. It plays one of these moves in each turn, and the player sees beforehand which one: `State.next`. */
export interface Foe { hp: number; moves: Record<string, Effect[]> }
/** To read its sign must pay. Against a weak foe it does not: see the end of tests/turns.ts before you change a number. */
export const FOE: Foe = {
  hp: 100,
  moves: {
    lunge: [{ do: 'hit', by: 16 }],
    jab: [{ do: 'hit', by: 6 }],
    brace: [{ do: 'guard', by: 12 }],
  },
};
export const RULES = {
  hp: 30, energy: 3, hand: 5,
  /** More cards the hand cannot hold. They stay in the deck. */
  most: 8,
  /** Cards that one side may play in a turn. Without it two free cards that draw each other never end. */
  plays: 10,
  /** After this turn each turn begins with a loss of health, one more every time. So two shields cannot go on for ever. */
  weary: 30,
  /** What the side that begins second has on its first turn, because the first one strikes first. */
  second: { guard: 6 },
};

export interface Side { hp: number; guard: number; energy: number; deck: string[]; hand: string[]; used: string[] }
/** Everything that changes. `rng` belongs to it, or a player can undo and shuffle again. */
export interface State { sides: [Side, Side]; who: 0 | 1; turn: number; plays: number; winner?: 0 | 1; rng: number; /** What the foe will do when this turn ends. Only against a `Foe`. */ next?: string }
/** The place of a card in the hand, or the end of the turn. */
export type Move = number | 'end';
/** In the order in which they happened, for the view to show one by one. */
export interface TurnEvent { type: 'play' | 'foe' | Effect['do'] | 'shuffle' | 'turn' | 'weary' | 'won'; side: 0 | 1; by?: number; card?: string }

function shuffle(cards: string[], s: State): string[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(roll(s) * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** These change the copy that `apply` made, and nothing else calls them. */
function take(s: State, count: number, events: TurnEvent[]): void {
  const me = s.sides[s.who];
  for (; count > 0 && me.hand.length < RULES.most; count--) {
    if (!me.deck.length) {
      if (!me.used.length) return;
      me.deck = shuffle(me.used, s);
      me.used = [];
      events.push({ type: 'shuffle', side: s.who });
    }
    const card = me.deck.pop()!;
    me.hand.push(card);
    events.push({ type: 'draw', side: s.who, card });
  }
}
function hurt(s: State, side: 0 | 1, by: number, events: TurnEvent[]): void {
  s.sides[side].hp -= by;
  if (s.sides[side].hp > 0) return;
  s.winner = side ? 0 : 1;
  events.push({ type: 'won', side: s.winner });
}
function beginTurn(s: State, events: TurnEvent[]): void {
  const me = s.sides[s.who];
  s.turn++;
  s.plays = 0;
  me.guard = s.turn === 2 ? RULES.second.guard : 0;
  me.energy = RULES.energy;
  events.push({ type: 'turn', side: s.who });
  const by = s.turn - RULES.weary;
  if (by > 0) { events.push({ type: 'weary', side: s.who, by }); hurt(s, s.who, by, events); }
  if (s.winner === undefined) take(s, RULES.hand, events);
}

const plan = (s: State, foe: Foe) => Object.keys(foe.moves)[Math.floor(roll(s) * Object.keys(foe.moves).length)];

/** With a `foe` side 1 plays from its table. Give it an empty deck. */
export function deal(decks: [string[], string[]], seed: number, foe?: Foe): State {
  const side = (): Side => ({ hp: RULES.hp, guard: 0, energy: 0, deck: [], hand: [], used: [] });
  const s: State = { sides: [side(), side()], who: 0, turn: 0, plays: 0, rng: seed };
  decks.forEach((deck, i) => { s.sides[i].deck = shuffle([...deck], s); });
  if (foe) { s.sides[1].hp = foe.hp; s.next = plan(s, foe); }
  beginTurn(s, []);
  return s;
}

/** Why a move is not possible, as a code for the view to put into words. Nothing when it is possible. */
export function why(s: State, move: Move, cards = CARDS): 'over' | 'card' | 'plays' | 'energy' | undefined {
  if (s.winner !== undefined) return 'over';
  if (move === 'end') return;
  const { hand, energy } = s.sides[s.who];
  if (!(move in hand)) return 'card';
  if (s.plays >= RULES.plays) return 'plays';
  if (cards[hand[move]].cost > energy) return 'energy';
}
const allowed = (s: State, move: Move, cards: Cards) => !why(s, move, cards);
/** For the buttons, for a bot and for the computer. */
export const moves = (s: State, cards = CARDS): Move[] => [...s.sides[s.who].hand.keys(), 'end' as const].filter((m) => allowed(s, m, cards));

function run(s: State, effects: Effect[], events: TurnEvent[]): void {
  const me = s.sides[s.who], other = s.who ? 0 : 1;
  for (const e of effects) {
    if (e.do === 'draw') { take(s, e.by, events); continue; } // it tells of each card
    events.push({ type: e.do, side: e.do === 'hit' ? other : s.who, by: e.by });
    if (e.do === 'hit') {
      const kept = Math.min(s.sides[other].guard, e.by);
      s.sides[other].guard -= kept;
      hurt(s, other, e.by - kept, events);
      if (s.winner !== undefined) break; // what comes after the last hit does not happen
    } else me[e.do] += e.by;
  }
}

/** The only place that knows the rules. Returns nothing when the move is not possible. Against a foe its move follows at once after 'end', and the player is next again. */
export function apply(before: State, move: Move, cards = CARDS, foe = FOE): { state: State; events: TurnEvent[] } | undefined {
  if (!allowed(before, move, cards)) return;
  const s = structuredClone(before), me = s.sides[s.who], events: TurnEvent[] = [];
  if (move === 'end') {
    me.used.push(...me.hand.splice(0));
    s.who = s.who ? 0 : 1;
    beginTurn(s, events);
    if (s.next && s.winner === undefined) {
      events.push({ type: 'foe', side: 1, card: s.next });
      run(s, foe.moves[s.next], events);
      if (s.winner === undefined) { s.next = plan(s, foe); s.who = 0; beginTurn(s, events); }
    }
    return { state: s, events };
  }
  const [card] = me.hand.splice(move, 1);
  me.energy -= cards[card].cost;
  s.plays++;
  events.push({ type: 'play', side: s.who, card });
  run(s, cards[card].effects, events);
  me.used.push(card); // only now, or a card that draws could draw itself
  return { state: s, events };
}

/** What a card will change, side by side as in `State`, and how many cards it draws. Nothing for a move that is not possible,
 * and nothing for 'end', which would show the other hand. Only the fields named here go out: the state also holds the deck and the generator. */
export function foresee(before: State, move: Move, cards = CARDS) {
  const done = move === 'end' ? undefined : apply(before, move, cards);
  if (!done) return;
  const sides = done.state.sides.map((p, i) => {
    const q = before.sides[i];
    return { hp: p.hp - q.hp, guard: p.guard - q.guard, energy: p.energy - q.energy };
  });
  return { sides, draws: done.events.filter((e) => e.type === 'draw').length };
}

/** The health that the announced move takes from the player with the guard he has now. The number beside the sign of the foe. */
export const threat = (s: State, foe = FOE): number =>
  s.next ? Math.max(0, foe.moves[s.next].reduce((sum, e) => sum + (e.do === 'hit' ? e.by : 0), 0) - s.sides[0].guard) : 0;
