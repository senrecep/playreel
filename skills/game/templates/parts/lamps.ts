// Many lamps, few lights. A fixed number of lights is made once, and they walk to the lamps nearest to the player. No engine: it only writes `position` and `intensity`.
// Never add, remove or hide a light during play. three.js then makes the shader of every material again, and the game stands still. WebGPURenderer does so even when one light takes the place of another.

export interface Seat { id: number | null; share: number }
/** Gives the few lights there are to the nearest lamps. `seats` is the list from the last picture and is changed.
 *  A lamp keeps its light as long as it is near enough. `share` falls to 0 before it loses it, over `fade` metres, so nobody sees the change. */
export function takeSeats(seats: Seat[], near: { id: number; far: number }[], fade: number): void {
  const sorted = [...near].sort((a, b) => a.far - b.far), first = sorted.slice(0, seats.length), limit = sorted[seats.length]?.far ?? Infinity;
  for (const seat of seats) if (!first.some((t) => t.id === seat.id)) { seat.id = null; seat.share = 0; }
  for (const lamp of first) {
    const seat = seats.find((s) => s.id === lamp.id) ?? seats.find((s) => s.id === null)!;
    seat.id = lamp.id;
    seat.share = Math.min(1, (limit - lamp.far) / fade);
  }
}

export interface Lamp { x: number; y: number; z: number }
/** `lights` are in the scene from the start and stay `visible`. `strength` is what a light gives beside its lamp. A lamp that is out is one with a strength of 0. */
export function createLamps(lights: readonly { position: { set(x: number, y: number, z: number): unknown }; intensity: number }[], lamps: readonly Lamp[], strength: (lamp: number) => number, fade = 4) {
  const seats: Seat[] = lights.map(() => ({ id: null, share: 0 })), near = lamps.map((_, id) => ({ id, far: 0 }));
  /** Once for each picture, with the place of the player. */
  return (x: number, y: number, z: number): void => {
    for (const n of near) { const l = lamps[n.id]; n.far = Math.hypot(l.x - x, l.y - y, l.z - z); }
    takeSeats(seats, near, fade);
    seats.forEach(({ id, share }, i) => {
      lights[i].intensity = id === null ? 0 : strength(id) * share;
      if (id !== null) lights[i].position.set(lamps[id].x, lamps[id].y, lamps[id].z);
    });
  };
}
