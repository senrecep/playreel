// The example for verdict.ts: what a player of turns.ts did wrong against a foe that shows its next move.
import { CARDS, FOE, RULES, threat, type Effect, type Foe, type State } from './turns.ts';
import type { Fault } from './verdict.ts';

const sum = (effects: Effect[], kind: Effect['do']) => effects.reduce((all, e) => all + (e.do === kind ? e.by : 0), 0);

/** One point of the player's health is worth as many of the foe as the foe has more of them. Counted one for one, who never guards makes no mistake, and still he loses. */
const worth = (foe: Foe) => foe.hp / RULES.hp;

/** The handful of cards that is worth the most for the energy. Drawn cards are not foreseen, or it would read the deck. `fears`: the moves of the foe to reckon with, as a rule the one that it shows. */
export function best(s: State, foe = FOE, fears = [s.next!], may = (_: string) => true) {
  const me = s.sides[0], hits = fears.map((name) => sum(foe.moves[name], 'hit'));
  let found = { play: [] as number[], dealt: 0, taken: 0, value: -Infinity };
  for (let set = 0; set < 1 << me.hand.length; set++) {
    const play = [...me.hand.keys()].filter((i) => set >> i & 1), cards = play.map((i) => CARDS[me.hand[i]]), total = (kind: Effect['do']) => cards.reduce((all, c) => all + sum(c.effects, kind), 0);
    const cost = cards.reduce((all, c) => all + c.cost, 0);
    if (cost > me.energy || play.length > RULES.plays - s.plays || !play.every((i) => may(me.hand[i]))) continue;
    const dealt = Math.max(0, total('hit') - s.sides[1].guard), guard = me.guard + total('guard');
    const taken = dealt >= s.sides[1].hp ? 0 : hits.reduce((all, hit) => all + Math.max(0, hit - guard), 0) / hits.length;
    const value = dealt >= s.sides[1].hp ? 1e6 : dealt - taken * worth(foe) - cost / 1000;
    if (value > found.value) found = { play, dealt, taken, value };
  }
  return found;
}

/** What one turn gave away, in health of the foe, and by which fault. */
export interface Turn { open: number; idle: number }
/** `start`: when the turn began. `end`: just before the player ends it. */
export function review(start: State, end: State, foe = FOE): Turn {
  const could = best(start, foe), taken = threat(end, foe), dealt = start.sides[1].hp - end.sides[1].hp;
  const lost = Math.max(0, could.dealt - dealt - (could.taken - taken) * worth(foe));
  const idle = best(end, foe, [end.next!], (card) => sum(CARDS[card].effects, 'hit') > 0).dealt > 0; // he could still have paid for a hit
  return { idle: idle ? lost : 0, open: !idle && taken > could.taken ? lost : 0 };
}

export const FAULTS: Fault<Turn[]>[] = [
  { id: 'open', cost: (turns) => turns.reduce((all, t) => all + t.open, 0) }, // "It showed its lunge, and you had a shield in the hand."
  { id: 'idle', cost: (turns) => turns.reduce((all, t) => all + t.idle, 0) }, // "You ended turns with energy left."
];
/** Higher, and too many lost rounds get no advice. Lower, and good players are blamed. */
export const LEAST = FOE.hp / 8;
