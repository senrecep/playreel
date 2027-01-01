// Nobody stays on an old version: the page asks for version.json and offers the new one. It never interrupts a round.
// Only `npm run release` writes a version into the page. Everywhere else this does nothing.
import { el } from './menu.ts';
import { TEXT } from './text.ts';

const mine = document.documentElement.dataset.version;

/** A line over the game that interrupts nothing: a text and two buttons. Hidden until `show`, and a press on either hides it. */
export function createNotice(id: string) {
  const line = el('div', { id, className: 'notice', hidden: true });
  line.role = 'status';
  const button = (textContent: string, then?: () => void) => el('button', { type: 'button', textContent, onclick: () => { line.hidden = true; then?.(); } });
  for (const type of ['pointerdown', 'mousedown', 'keydown']) line.addEventListener(type, (e) => e.stopPropagation());
  if (!document.querySelector('.notice')) document.head.append(el('style', { textContent: `
    .notice { position: fixed; z-index: 9; top: max(12px, env(safe-area-inset-top)); left: 50%; translate: -50%; width: max-content; max-width: 94vw; box-sizing: border-box; padding: 8px 8px 8px 16px; border-radius: 8px; background: #1c2333; color: #fff; font: 16px system-ui, sans-serif }
    .notice button { min-height: 44px; margin-left: 8px; padding: 0 14px; border: 0; border-radius: 6px; background: #ffd166; color: #10131c; font: inherit }
    .notice button + button { background: #39435a; color: #fff }` }));
  document.body.append(line);
  return {
    get open() { return !line.hidden; },
    show(text: string, [yes, then]: [string, () => void], [no, not]: [string, (() => void)?]): void { line.replaceChildren(`${text} `, button(yes, then), button(no, not)); line.hidden = false; },
  };
}

export function watchForUpdate(save: () => void): void {
  if (!mine) return;
  let later = '';
  const notice = createNotice('update');
  const ask = async () => {
    try {
      const { version } = await (await fetch('version.json', { cache: 'no-store' })).json();
      if (typeof version !== 'string' || version === mine || version === later || notice.open) return;
      notice.show(TEXT.update.ready, [TEXT.update.now, () => { save(); location.reload(); }], [TEXT.update.later, () => { later = version; }]);
    } catch { /* offline: next time */ }
  };
  void ask();
  setInterval(ask, 5 * 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void ask(); });
  addEventListener('vite:preloadError', () => void ask()); // A part that loads late has gone with the old version.
}
