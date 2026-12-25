import type { Input } from './sim.ts';

/** Keyboard plus touch or mouse: hold a side of the screen to move, tap to start. */
export function createInput(): () => Input {
  const keys = new Set<string>();
  const taps = new Set<string>(); // A press can be shorter than one frame. It still counts for one step.
  const fingers = new Map<number, number>(); // The side of each finger. The last one down leads, and the others go on when it leaves.
  let start = false; // Set by a press, never by a key that is still held from the last round.
  const side = (e: PointerEvent) => (e.clientX < innerWidth / 2 ? -1 : 1);
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!e.repeat) taps.add(e.code);
    if (!e.repeat && ['Space', 'Enter'].includes(e.code)) start = true;
    if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); taps.clear(); fingers.clear(); });
  addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, side(e)); start = true; });
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, side(e)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => fingers.delete((e as PointerEvent).pointerId));

  const down = (...codes: string[]) => codes.some((c) => keys.has(c) || taps.has(c));
  return () => {
    const x = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0) || ([...fingers.values()].at(-1) ?? 0);
    const input = { x, start };
    start = false;
    taps.clear();
    return input;
  };
}
