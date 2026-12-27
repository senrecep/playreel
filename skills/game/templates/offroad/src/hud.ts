// Time, gates and speed in HTML above a 3D canvas.
import type { State } from './sim.ts';
import { FINISH, GATE, START } from './track.ts';

const GATES = Math.floor((FINISH - START) / GATE);
const TEXT: Record<State['phase'], string> = {
  ready: 'Reach every gate before the clock runs out\nArrows or WASD to drive. On a phone hold a side\nSpace or tap to start', playing: '', won: 'You made it\nSpace or tap', lost: 'Out of time\nSpace or tap',
};

const style = document.createElement('style');
style.textContent = `
#hud { position: fixed; inset: 0; pointer-events: none; color: #fff; font: 600 28px/1.25 system-ui, sans-serif; text-shadow: 0 1px 3px #000c, 0 0 14px #0008; font-variant-numeric: tabular-nums; }
#hud div { position: absolute; white-space: nowrap; }
#score { top: max(20px, env(safe-area-inset-top)); left: max(24px, env(safe-area-inset-left)); }
#score.short { color: #ffb38a; }
#speed { bottom: max(20px, env(safe-area-inset-bottom)); right: max(24px, env(safe-area-inset-right)); }
#hud #banner { inset: max(76px, 14%) 0 auto; margin: auto; width: fit-content; max-width: 90vw; text-align: center; white-space: pre-line; font-size: clamp(18px, 5vmin, 28px); }`;
const hud = document.createElement('div');
hud.id = 'hud';
const [score, speed, banner] = ['score', 'speed', 'banner'].map((id) => Object.assign(document.createElement('div'), { id }));
banner.role = 'status';
hud.append(score, speed, banner);
document.head.append(style);
document.body.append(hud);

/** Writes only what changed, because every write makes the browser lay out the page again. */
export function showHud(s: State): void {
  const write = (to: HTMLElement, text: string) => { if (to.textContent !== text) to.textContent = text; };
  write(score, `${s.left.toFixed(1)} s · ${Math.min(s.score, GATES)} / ${GATES}`);
  score.classList.toggle('short', s.phase === 'playing' && s.left < 5);
  write(speed, `${Math.round(Math.hypot(...s.car.speed) * 3.6)} km/h`);
  write(banner, TEXT[s.phase]);
}

/** Text that leaves the screen or lies on other text. */
export function auditHud(): string[] {
  const parts = [...hud.children].filter((e) => e.textContent).map((e) => ({ name: e.id, box: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth + 1 }));
  return parts.flatMap(({ name, box: a, wide }, i) => [
    ...(wide || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? [`Text outside the screen: ${name}`] : []),
    ...parts.slice(i + 1).filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `Text on text: ${name}, ${b.name}`),
  ]);
}
