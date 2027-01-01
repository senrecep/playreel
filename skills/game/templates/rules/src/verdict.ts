// Why a round was lost, for the card at its end: one cause and one advice, or an honest "nothing".

/** `cost`: how much this fault took from the player in the round. One unit for all of them (health, seconds, cells), or they cannot be compared. */
export interface Fault<R> { id: string; cost(round: R): number }

/** The fault that cost the most. Nothing when even that one cost less than `least`: then no advice is true, and the card only says that it was close. */
export function verdict<R>(round: R, faults: Fault<R>[], least: number): { id: string; cost: number } | undefined {
  const [worst] = faults.map(({ id, cost }) => ({ id, cost: cost(round) })).sort((a, b) => b.cost - a.cost);
  return worst && worst.cost >= least ? worst : undefined;
}
