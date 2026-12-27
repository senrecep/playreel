// Place, speed, lamps and the word on show, in HTML above a 3D canvas.
import type { State } from './sim.ts';
import { FINISH, START } from './track.ts';
import { TUNING } from './tuning.ts';
import { SAID, step, TOP, WORDS } from './words.ts';

const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n > 10 && n < 14) ? 0 : n % 10]}`;
const TEXT = (s: State) => ({
  ready: 'Finish first\nArrows or WASD to drive. On a phone hold a side, both to brake\nStay in the air of the car ahead, then pull out\nSpace or tap to start', playing: '',
  won: `You won\n${s.race.toFixed(1)} s\nSpace or tap`, lost: `You came ${nth(s.place)}\nSpace or tap`,
})[s.phase];

const style = document.createElement('style');
style.textContent = `
#hud { position: fixed; inset: 0; pointer-events: none; color: #fff; font: 600 28px/1.25 system-ui, sans-serif; text-shadow: 0 1px 3px #000c, 0 0 14px #0008; font-variant-numeric: tabular-nums; }
#hud > div { position: absolute; white-space: nowrap; }
#place { top: max(20px, env(safe-area-inset-top)); left: max(24px, env(safe-area-inset-left)); }
#speed { bottom: max(20px, env(safe-area-inset-bottom)); right: max(24px, env(safe-area-inset-right)); }
#word { bottom: max(20px, env(safe-area-inset-bottom)); left: max(24px, env(safe-area-inset-left)); font-size: 20px; }
#lamps { inset: max(76px, 14%) 0 auto; margin: auto; width: fit-content; display: flex; gap: 10px; }
#lamps i { width: 26px; height: 26px; border-radius: 50%; background: #2a0a0a; } #lamps i.on { background: #ff2a1a; }
#hud #banner { inset: max(76px, 14%) 0 auto; margin: auto; width: fit-content; max-width: 90vw; text-align: center; white-space: pre-line; font-size: clamp(18px, 5vmin, 28px); }`;
const hud = document.createElement('div');
hud.id = 'hud';
const [place, speed, word, lamps, banner] = ['place', 'speed', 'word', 'lamps', 'banner'].map((id) => Object.assign(document.createElement('div'), { id }));
for (let i = 0; i < TUNING.lights; i++) lamps.append(document.createElement('i'));
banner.role = 'status';
hud.append(place, speed, word, lamps, banner);
document.head.append(style);
document.body.append(hud);

/** Writes only what changed, because every write makes the browser lay out the page again. */
export function showHud(s: State, film: boolean): void {
  const write = (to: HTMLElement, text: string) => { if (to.textContent !== text) to.textContent = text; };
  const car = s.cars[0], way = Math.round(Math.min(1, Math.max(0, (car.s - START) / (FINISH - START))) * 100);
  write(place, film ? '' : `${nth(s.place)} of ${s.cars.length} · ${way} %`);
  write(speed, film ? '' : `${Math.round(car.u * 3.6)} km/h`);
  write(word, film || step !== TOP || TOP < WORDS.length - 1 ? `${step} ${SAID[WORDS[step]]}` : '');
  write(banner, film ? '' : TEXT(s));
  lamps.hidden = film || s.phase !== 'playing' || s.lamps < 0; lamps.style.display = lamps.hidden ? 'none' : '';
  [...lamps.children].forEach((e, i) => e.classList.toggle('on', i < s.lamps));
}

/** Text that leaves the screen or lies on other text. */
export function auditHud(): string[] {
  const parts = [...hud.children].filter((e) => e.textContent).map((e) => ({ name: e.id, box: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth + 1 }));
  return parts.flatMap(({ name, box: a, wide }, i) => [
    ...(wide || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? [`Text outside the screen: ${name}`] : []),
    ...parts.slice(i + 1).filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `Text on text: ${name}, ${b.name}`),
  ]);
}
