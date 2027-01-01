import type { Input } from './sim.ts';

export const ACTIONS = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], jump: ['Space', 'ArrowUp', 'KeyW'], start: ['Space', 'Enter'] };

/** Keys, and on a phone the left half of the screen to run (its outer part to the left) and the right half to jump. */
export function createInput(): () => Input {
  const keys = new Set<string>(), taps = new Set<string>(), fingers = new Map<number, string>(); // A tap can be shorter than one frame. It still counts for one step.
  let start = false;
  const place = (e: PointerEvent) => (e.clientX > innerWidth / 2 ? 'jump' : e.clientX < innerWidth / 4 ? 'left' : 'right');
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (!e.repeat) { taps.add(e.code); start ||= ACTIONS.start.includes(e.code); }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); taps.clear(); fingers.clear(); });
  addEventListener('pointerdown', (e) => { fingers.set(e.pointerId, place(e)); taps.add(place(e)); start = true; });
  addEventListener('pointermove', (e) => { if ((fingers.get(e.pointerId) ?? 'jump') !== 'jump' && place(e) !== 'jump') fingers.set(e.pointerId, place(e)); });
  for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, (e) => fingers.delete(e.pointerId));
  const down = (action: 'left' | 'right' | 'jump') => [action, ...ACTIONS[action]].some((c) => keys.has(c) || taps.has(c)) || [...fingers.values()].includes(action);
  return () => {
    const input = { x: Number(down('right')) - Number(down('left')), jump: down('jump'), start };
    start = false;
    taps.clear();
    return input;
  };
}
