// Score and messages in HTML above a 3D canvas.
import type { State } from './sim.ts';
import { TUNING as T } from './tuning.ts';

const TEXT: Record<State['phase'], string> = {
  ready: 'Catch the gold, dodge the rocks\nSpace or tap to start', playing: '', won: 'You won\nSpace or tap', lost: 'Hit!\nSpace or tap',
};

const style = document.createElement('style');
style.textContent = `
#hud { position: fixed; inset: 0; pointer-events: none; color: #fff; font: 600 32px system-ui, sans-serif; text-shadow: 0 2px 6px #000a; }
#score { position: absolute; top: max(20px, env(safe-area-inset-top)); left: max(24px, env(safe-area-inset-left)); font-variant-numeric: tabular-nums; white-space: nowrap; }
#banner { position: absolute; inset: 18% 0 auto; margin: auto; width: fit-content; max-width: 90vw; text-align: center; white-space: pre-line; }`;
const hud = document.createElement('div');
hud.id = 'hud';
const [score, banner] = ['score', 'banner'].map((id) => {
  const part = document.createElement('div');
  part.id = id;
  return part;
});
banner.role = 'status';
hud.append(score, banner);
document.head.append(style);
document.body.append(hud);

/** Writes only what changed, because every write makes the browser lay out the page again. */
export function showHud(s: State): void {
  const line = `${s.score} / ${T.winScore}`;
  if (score.textContent !== line) score.textContent = line;
  if (banner.textContent !== TEXT[s.phase]) banner.textContent = TEXT[s.phase];
}

/** Text that leaves the screen or lies on other text. */
export function auditHud(): string[] {
  const parts = [...hud.children].filter((e) => e.textContent).map((e) => ({ name: e.id, box: e.getBoundingClientRect(), wide: e.scrollWidth > e.clientWidth }));
  return parts.flatMap(({ name, box: a, wide }, i) => [
    ...(wide || a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight ? [`Text outside the screen: ${name}`] : []),
    ...parts.slice(i + 1).filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map((b) => `Text on text: ${name}, ${b.name}`),
  ]);
}
