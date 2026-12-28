import { LOOK } from './follow.ts';
import { WALK } from './walk.ts';

// Every number a designer would change, those of the figure and the camera too. One table, because a saved round remembers the numbers of this one.
export const TUNING = {
  seconds: 75, // For all lamps. The bot needs about half of it.
  reach: 0.9, // So near to a lamp he takes it.
  winScore: 6,
  ...WALK, ...LOOK,
};
