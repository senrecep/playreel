// The pause menu: go on, start again, settings and keys. The harness opens and closes it.
import { ACTIONS } from './input.ts';
import { change, resetSettings, SETTINGS, settings, use, used, type Settings } from './settings.ts';
import { TEXT } from './text.ts';

/** The keys that open and close this menu. */
export const MENU = ['KeyP', 'Escape'];
/** What each key does, as input.ts reads it. Two keys with one name, such as both Shifts, are said once. */
const keyList = (): string[][] => [
  ...Object.entries({ ...ACTIONS, menu: MENU }).map(([action, codes]) => [(TEXT.actions as Record<string, string>)[action], [...new Set(codes.map((c) => TEXT.caps[c] ?? c.replace(/^(Key|Digit)/, '')))].join(', ')]),
  ...TEXT.others,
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
  const { of } = SETTINGS[key], label = TEXT.settings[key], value = settings[key];
  const set = (v: unknown) => {
    change({ [key]: v });
    // Another tab may have changed the others. The fields stay the same ones, or a finger would lose its slider.
    for (const [k, field] of fields) if (field.type === 'checkbox') (field as HTMLInputElement).checked = !!settings[k]; else field.value = String(settings[k]);
  };
  if (of) {
    const list = el('select', { onchange: () => set(list.value) }, ...of.map((v) => new Option(TEXT.choices[String(v)] ?? String(v), String(v))));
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
  const say = TEXT.menu;
  const button = (textContent: string, onclick: () => void, className = '') => el('button', { type: 'button', textContent, onclick, className });
  const simple = el('div', {}), more = el('div', {}), note = el('p', { hidden: true });
  const draw = () => {
    simple.replaceChildren(...used().filter((key) => !SETTINGS[key].more).map(row));
    more.replaceChildren(...used().filter((key) => SETTINGS[key].more).map(row), button(say.defaults, () => { resetSettings(); draw(); }));
  };
  // The game has no server, so the player sends the text to whoever gave them the game.
  const words = el('textarea', { rows: 4, placeholder: say.ask });
  words.setAttribute('aria-label', say.feedback);
  const copied = el('p', { hidden: true, textContent: say.copied });
  copied.role = 'status';
  const send = button(say.copy, () => {
    const text = JSON.stringify({ version: document.documentElement.dataset.version, settings, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, browser: navigator.userAgent });
    if (!words.value.endsWith(text)) words.value += `\n\n${text}`;
    words.select(); // Without permission for the clipboard the text is still there, selected.
    navigator.clipboard?.writeText(words.value).then(() => { copied.hidden = false; }, () => {});
  });
  const menu = el('dialog', { id: 'menu' }, el('section', {},
    el('h2', { textContent: say.title }), note, button(say.go, () => open(false), 'main'), button(say.restart, restart), simple,
    el('details', {}, el('summary', { textContent: say.more }), more),
    el('details', {}, el('summary', { textContent: say.keys }), el('dl', {}, ...keyList().flatMap(([what, how]) => [el('dt', { textContent: what }), el('dd', { textContent: how })]))),
    el('details', {}, el('summary', { textContent: say.feedback }), words, send, copied)));
  menu.setAttribute('aria-label', say.name);
  menu.setAttribute('aria-modal', 'true'); // show() and not showModal(), so that the notice of an update and the sliders stay in reach.
  const corner = el('button', { id: 'menu-button', type: 'button', textContent: '☰', onclick: () => open(true) });
  corner.setAttribute('aria-label', say.name);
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
      rate.textContent = `${Math.round((frames * 1000) / (now - since))} ${say.rate}`;
      frames = 0;
      since = now;
    },
  };
}
