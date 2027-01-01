// The next move of a puzzle from where the player stands now, and not from a list written for the start.
import { solve, type Level, type Move, type State } from './puzzle.ts';

/** 'back': no way leads on from here, so the hint is to undo. Nothing: solved already, or too many states to know. It searches, so ask once when the hint comes and not in each picture. */
export function nextMove(level: Level, s: State): Move | 'back' | undefined {
  const found = solve({ ...level, start: s });
  return found.answer === 'solved' ? (found.path[0] as Move | undefined) : found.answer === 'unsolvable' ? 'back' : undefined;
}
