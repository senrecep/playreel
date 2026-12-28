import type { Input } from './sim.ts';

/** One table for the game and for the list in the menu, by the place of the key on the keyboard. What an action is called stands in text.ts. */
export const ACTIONS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], start: ['Space', 'Enter'] };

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
    if (!e.repeat && ACTIONS.start.includes(e.code)) start = true;
    if (['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); taps.clear(); fingers.clear(); });
  addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, side(e)); start = true; });
  addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, side(e)); });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => fingers.delete((e as PointerEvent).pointerId));

  const down = (action: keyof typeof ACTIONS) => (ACTIONS[action].some((c) => keys.has(c) || taps.has(c)) ? 1 : 0);
  return () => {
    const x = down('right') - down('left') || ([...fingers.values()].at(-1) ?? 0);
    const input = { x, start };
    start = false;
    taps.clear();
    return input;
  };
}
