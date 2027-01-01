// What a fight on a server needs besides melee.ts: only wishes come in, and a blow is judged by the picture that the striker saw.
import type { Fighter, Spot, Wish } from './melee.ts';

export const ROOM = {
  rewind: 0.25, // Seconds a blow looks back at most. More helps a slow line, and hits who is behind a wall by now.
  silent: 0.5,  // After so many seconds without a message he lets go of all keys.
  truce: 5,     // For who has just come in: makeFighter(..., { truce: ROOM.truce }).
};
export type Past = { time: number; at: Record<string, Spot> }[];
/** In each step, before stepMelee. */
export function remember(past: Past, time: number, all: Fighter[]): void {
  past.push({ time, at: Object.fromEntries(all.map(({ id, x, y }) => [id, { x, y }])) });
  while (past[0].time < time - ROOM.rewind - 0.1) past.shift();
}
/** For `was` of stepMelee. `delay`: how many seconds late he sees the others. The room measures it: the way there and back, and what the page waits to draw them smoothly. */
export const rewound = (past: Past, time: number, delay: (id: string) => number) => (by: Fighter, t: Fighter): Spot => {
  const then = time - Math.min(ROOM.rewind, Math.max(0, delay(by.id) || 0));
  return past.findLast((p) => p.time <= then + 1e-6)?.at[t.id] ?? t;
};

export type Inbox = Record<string, { wish: Wish; time: number }>;
/** A message from outside can be anything. Returns false when it is no wish, and then nothing has changed. */
export function put(inbox: Inbox, id: string, data: any, time: number): boolean {
  if (![data?.x, data?.y, data?.face].every((n) => Number.isFinite(n) && Math.abs(n) < 100) || typeof data.guard !== 'boolean' || typeof data.act !== 'string') return false;
  const { face, guard, act } = data, long = Math.max(1, Math.hypot(data.x, data.y));
  inbox[id] = { wish: { x: data.x / long, y: data.y / long, face, guard, act: act || inbox[id]?.wish.act || '' }, time };
  return true;
}
/** The wishes for one step. Call it for each, also when the room makes three at once. */
export const take = (inbox: Inbox, time: number): Record<string, Wish> => Object.fromEntries(Object.entries(inbox).map(([id, got]) => {
  const wish = time - got.time > ROOM.silent ? { ...got.wish, x: 0, y: 0, guard: false, act: '' } : got.wish;
  got.wish = { ...got.wish, act: '' };
  return [id, wish];
}));
