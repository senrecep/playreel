import type { Input } from './sim.ts';

/** Keyboard plus touch or mouse: hold a side of the screen to move, tap to start. */
export function createInput(): () => Input {
  const keys = new Set<string>();
  const taps = new Set<string>(); // A press can be shorter than one frame. It still counts for one step.
  let pointer = 0;
  let start = false; // Set by a press, never by a key that is still held from the last round.
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!e.repeat) taps.add(e.code);
    if (!e.repeat && ['Space', 'Enter'].includes(e.code)) start = true;
    if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); taps.clear(); pointer = 0; });
  addEventListener('pointerdown', (e) => { pointer = e.clientX < innerWidth / 2 ? -1 : 1; start = true; });
  addEventListener('pointermove', (e) => { if (pointer) pointer = e.clientX < innerWidth / 2 ? -1 : 1; });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { pointer = 0; });

  const down = (...codes: string[]) => codes.some((c) => keys.has(c) || taps.has(c));
  return () => {
    const x = (down('ArrowRight', 'KeyD') ? 1 : 0) - (down('ArrowLeft', 'KeyA') ? 1 : 0) || pointer;
    const input = { x, start };
    start = false;
    taps.clear();
    return input;
  };
}
