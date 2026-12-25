// The pause menu: go on, start again, settings and keys. The harness opens and closes it.
import { change, resetSettings, SETTINGS, settings, use, used, type Settings } from './settings.ts';

/** Keep this in step with input.ts. */
const KEYS = [
  ['Move', 'Left and right arrow, or A and D. On a phone hold a side of the screen'],
  ['Start', 'Space, Enter or a tap'],
  ['Menu', 'P or Escape, for opening and closing'],
];

const css = `
  #menu { position: fixed; inset: 0; z-index: 8; width: auto; height: auto; max-width: none; max-height: none; margin: 0; padding: 0; border: 0; box-sizing: border-box; overflow: auto;
    background: #000a; color: #e8ecf4; font: 18px/1.4 system-ui, sans-serif; touch-action: pan-y }
  #menu[open] { display: grid; place-items: center }
  #menu section { box-sizing: border-box; width: min(420px, 100vw); padding: 24px; border-radius: 10px; background: #1c2333 }
  #menu h2 { margin: 0 0 12px; font-size: 24px }
  #menu button, #menu select, #menu-button { min-height: 44px; border: 0; border-radius: 6px; background: #39435a; color: inherit; font: inherit; cursor: pointer }
  #menu button { display: block; width: 100%; margin: 8px 0 }
  #menu button.main { background: #ffd166; color: #10131c }
  #menu label { display: grid; grid-template-columns: 1fr 1fr; align-items: center; min-height: 44px }
  #menu input { width: 100%; height: 28px; margin: 0; box-sizing: border-box; accent-color: #ffd166 }
  #menu summary { min-height: 44px; align-content: center; cursor: pointer }
  #menu textarea { width: 100%; box-sizing: border-box; border: 0; border-radius: 6px; padding: 8px; background: #39435a; color: inherit; font: inherit }
  #menu dl { margin: 0 } #menu dt { font-weight: 600 } #menu dd { margin: 0 0 8px }
  #menu :focus-visible, #menu-button:focus-visible { outline: 3px solid #fff; outline-offset: 2px }
  #menu-button { position: fixed; z-index: 7; top: max(12px, env(safe-area-inset-top)); right: max(12px, env(safe-area-inset-right)); width: 44px; padding: 0; background: #1c2333aa; color: #fff }
  .paused #menu-button { visibility: hidden }
  #rate { position: fixed; z-index: 7; bottom: max(8px, env(safe-area-inset-bottom)); left: max(12px, env(safe-area-inset-left)); color: #fff; font: 14px system-ui, sans-serif; text-shadow: 0 1px 3px #000; pointer-events: none }`;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: object, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const fields = new Map<keyof Settings, HTMLInputElement | HTMLSelectElement>();
function row(key: keyof Settings): HTMLElement {
  const { label, of } = SETTINGS[key], value = settings[key];
  const set = (v: unknown) => {
    change({ [key]: v });
    // Another tab may have changed the others. The fields stay the same ones, or a finger would lose its slider.
    for (const [k, field] of fields) if (field.type === 'checkbox') (field as HTMLInputElement).checked = !!settings[k]; else field.value = String(settings[k]);
  };
  if (of) {
    const list = el('select', { onchange: () => set(list.value) }, ...of.map((v) => new Option(String(v))));
    list.value = String(value);
    fields.set(key, list);
    return el('label', {}, label, list);
  }
  const input = typeof value === 'boolean'
    ? el('input', { type: 'checkbox', checked: value, onchange: () => set(input.checked) })
    : el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(value), oninput: () => set(input.valueAsNumber) });
  fields.set(key, input);
  return el('label', {}, label, input);
}

export function createMenu(open: (on: boolean) => void, restart: () => void) {
  const button = (textContent: string, onclick: () => void, className = '') => el('button', { type: 'button', textContent, onclick, className });
  const simple = el('div', {}), more = el('div', {}), note = el('p', { hidden: true });
  const draw = () => {
    simple.replaceChildren(...used().filter((key) => !SETTINGS[key].more).map(row));
    more.replaceChildren(...used().filter((key) => SETTINGS[key].more).map(row), button('Default settings', () => { resetSettings(); draw(); }));
  };
  // The game has no server, so the player sends the text to whoever gave them the game.
  const words = el('textarea', { rows: 4, placeholder: 'What happened, or what did you miss?' });
  words.setAttribute('aria-label', 'Feedback');
  const copied = el('p', { hidden: true, textContent: 'Copied. Paste it into a message to the person who gave you the game.' });
  copied.role = 'status';
  const send = button('Copy with details', () => {
    const text = JSON.stringify({ version: document.documentElement.dataset.version, settings, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, browser: navigator.userAgent });
    if (!words.value.endsWith(text)) words.value += `\n\n${text}`;
    words.select(); // Without permission for the clipboard the text is still there, selected.
    navigator.clipboard?.writeText(words.value).then(() => { copied.hidden = false; }, () => {});
  });
  const menu = el('dialog', { id: 'menu' }, el('section', {},
    el('h2', { textContent: 'Paused' }), note, button('Continue', () => open(false), 'main'), button('Start again', restart), simple,
    el('details', {}, el('summary', { textContent: 'More settings' }), more),
    el('details', {}, el('summary', { textContent: 'Keys' }), el('dl', {}, ...KEYS.flatMap(([what, how]) => [el('dt', { textContent: what }), el('dd', { textContent: how })]))),
    el('details', {}, el('summary', { textContent: 'Feedback' }), words, send, copied)));
  menu.setAttribute('aria-label', 'Menu');
  menu.setAttribute('aria-modal', 'true'); // show() and not showModal(), so that the notice of an update and the sliders stay in reach.
  const corner = el('button', { id: 'menu-button', type: 'button', textContent: '☰', onclick: () => open(true) });
  corner.setAttribute('aria-label', 'Menu');
  // What happens in the menu stays there: the game must not steer or start because of it. A click beside it goes on.
  for (const node of [menu, corner]) for (const type of ['keydown', 'pointerdown', 'pointermove', 'mousedown']) {
    node.addEventListener(type, (e) => {
      const { code } = e as KeyboardEvent, letter = (e.target as Element).matches('select, textarea'); // There P is a letter.
      if (e.target !== menu && code !== 'Escape' && (code !== 'KeyP' || letter)) e.stopPropagation();
    });
  }

  const rate = el('div', { id: 'rate' });
  let frames = 0, since = performance.now();
  use('frameRate', (on) => { rate.hidden = !on; });
  document.head.append(el('style', { textContent: css }));
  document.body.append(corner, menu, rate);

  return {
    show(on: boolean): void {
      if (on === menu.open) return;
      if (on) { draw(); menu.show(); } else {
        menu.close();
        note.hidden = true;
        (document.activeElement as HTMLElement | null)?.blur(); // Or Space would press the button in the corner again.
      }
      // Tab stays in the menu. The panel with the sliders can still be used.
      document.querySelector('#game')!.toggleAttribute('inert', on);
    },
    /** Something the player must know, shown at the top of the menu. */
    tell(text: string): void { note.textContent = text; note.hidden = false; },
    /** Call once for each picture. */
    frame(): void {
      frames += 1;
      const now = performance.now();
      if (now - since < 500) return;
      rate.textContent = `${Math.round((frames * 1000) / (now - since))} fps`;
      frames = 0;
      since = now;
    },
  };
}
