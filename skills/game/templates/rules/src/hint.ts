// Help that comes only to somebody who is stuck, and a hidden rule that is told once. No words here, only names: the view has the text.

/** `after`: seconds without progress. `fits` asks the state, so nobody is told to open a door that he has not found. */
export interface Hint<S> { id: string; after: number; fits(s: S): boolean }
/** Plain data: keep it in the state, so that a replay shows the same hints. */
export interface Hints { mark: string; quiet: number; now?: string }
export const freshHints = (): Hints => ({ mark: '', quiet: 0 });

/**
 * Once in each step. `mark` names how far the player is: goals reached, pieces placed, rooms seen. Never his place: who runs in circles moves all the time.
 * A new mark takes the hint away. Of the hints that fit, the one with the longest wait wins, so a list goes from a nudge to the answer.
 */
export function stepHints<S>(h: Hints, list: Hint<S>[], s: S, mark: string, seconds: number): void {
  if (mark !== h.mark) { h.mark = mark; h.quiet = 0; }
  h.quiet += seconds;
  const [best] = list.filter((hint) => h.quiet >= hint.after - 1e-9 && hint.fits(s)).sort((a, b) => b.after - a.after);
  h.now = best?.id;
}

/** A rule that nobody can see, such as "they hear who runs". Call it each time the rule has hit the player: true only at the second time. Keep `met` in the save. */
export const onSecond = (met: Record<string, number>, rule: string): boolean => (met[rule] = (met[rule] ?? 0) + 1) === 2;
