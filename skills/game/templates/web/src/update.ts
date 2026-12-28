// Nobody stays on an old version: the page asks for version.json and offers the new one. It never interrupts a round.
// Only `npm run release` writes a version into the page. Everywhere else this does nothing.
import { el } from './menu.ts';
import { TEXT } from './text.ts';

const mine = document.documentElement.dataset.version;

export function watchForUpdate(save: () => void): void {
  if (!mine) return;
  let later = '';
  const line = el('div', { id: 'update', hidden: true });
  line.role = 'status';
  const button = (textContent: string, onclick: () => void) => el('button', { type: 'button', textContent, onclick });
  const ask = async () => {
    try {
      const { version } = await (await fetch('version.json', { cache: 'no-store' })).json();
      if (typeof version !== 'string' || version === mine || version === later || !line.hidden) return;
      line.replaceChildren(`${TEXT.update.ready} `, button(TEXT.update.now, () => { save(); location.reload(); }), button(TEXT.update.later, () => { later = version; line.hidden = true; }));
      line.hidden = false;
    } catch { /* offline: next time */ }
  };
  for (const type of ['pointerdown', 'mousedown', 'keydown']) line.addEventListener(type, (e) => e.stopPropagation());
  document.head.append(el('style', { textContent: `
    #update { position: fixed; z-index: 9; top: max(12px, env(safe-area-inset-top)); left: 50%; translate: -50%; width: max-content; max-width: 94vw; box-sizing: border-box; padding: 8px 8px 8px 16px; border-radius: 8px; background: #1c2333; color: #fff; font: 16px system-ui, sans-serif }
    #update button { min-height: 44px; margin-left: 8px; padding: 0 14px; border: 0; border-radius: 6px; background: #ffd166; color: #10131c; font: inherit }
    #update button + button { background: #39435a; color: #fff }` }));
  document.body.append(line);
  void ask();
  setInterval(ask, 5 * 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void ask(); });
  addEventListener('vite:preloadError', () => void ask()); // A part that loads late has gone with the old version.
}
