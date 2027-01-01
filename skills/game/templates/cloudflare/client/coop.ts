// Friends in one world: each browser runs the game for one player as before, and after every step the shared part
// of the world is written over by what the room says.

/** An answer for every field of your world. `room`: shared. `own`: of this player. `closed`: the room does not know it, so switch it off while friends play. */
export type Parts<World> = Record<keyof World, 'room' | 'own' | 'closed'>;

const WAIT = 180;   // steps until a wish without an answer is taken back

/** `send` gives the room a wish: `(key, value) => room.act({ key, value })`. */
export function shareWorld<World extends object>(parts: Parts<World>, send: (key: keyof World, value: unknown) => void) {
  const keys = (Object.keys(parts) as (keyof World)[]).filter((key) => parts[key] === 'room');
  let said: Partial<World> | null = null, step = 0;
  const last: Partial<World> = {}, wish = new Map<keyof World, number>();
  return {
    /** `match.you` of the message `room`. */
    hear(shared: Partial<World>) {
      for (const key of keys) if (!(key in shared)) throw new Error(`the room does not know ${String(key)}`);
      said = shared;
    },
    /** After each step of your rules. */
    after(world: World) {
      step++;
      if (said) for (const key of keys) {
        // The rules of this browser changed it: show that at once, ask the room, and wait for its word.
        if (key in last && world[key] !== last[key]) { send(key, world[key]); wish.set(key, step + WAIT); last[key] = world[key]; }
        if (said[key] === last[key] || step > (wish.get(key) ?? 0)) wish.delete(key);
        if (!wish.has(key)) world[key] = last[key] = said[key]!;
      }
    },
  };
}
