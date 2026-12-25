// Sliders for every number of the game, for the person who plays it. T opens it. Not in the release build.
import { el } from './menu.ts';
import type { Replay } from './replay.ts';

type Table = Record<string, number | boolean>;
type Tables = Record<string, Table>;
const PRESETS = `presets:${location.pathname}`;
const FIXED = ['width', 'height']; // The view reads these once, at the start.

const css = `
  #panel { position: fixed; top: 0; right: 0; bottom: 0; width: min(320px, 100vw); box-sizing: border-box; padding: 12px; overflow: auto;
    touch-action: pan-y; background: #0d111bee; color: #e8ecf4; font: 13px/1.4 system-ui, sans-serif; z-index: 9 }
  #panel[hidden] { display: none }
  #panel summary { font-weight: 600; padding: 8px 0 4px; cursor: pointer }
  #panel label { display: grid; grid-template-columns: 104px 1fr 64px; gap: 8px; align-items: center; min-height: 26px }
  #panel label.changed { color: #ffd166 }
  #panel input, #panel button, #panel select, #panel textarea { font: inherit; color: inherit; background: #1c2333; border: 1px solid #39435a; border-radius: 4px; min-width: 0; box-sizing: border-box }
  #panel button { padding: 4px 8px; cursor: pointer }
  #panel [aria-pressed=true] { background: #ffd166; color: #10131c }
  #panel .row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px }
  #panel textarea { width: 100%; height: 72px }
  /* An iPhone zooms in by itself on smaller text that is being written, and stays there. */
  @media (pointer: coarse) { #panel :is(input, select, textarea) { font-size: 16px } }`;

export function createPanel(tables: object, replay: () => Replay): void {
  const live = tables as Tables, file = structuredClone(live);
  let mine: Tables | undefined; // Set while the values from the files are on, for the comparison.
  const refreshers: (() => void)[] = [];
  const refresh = () => refreshers.forEach((f) => f());
  const use = (values: Tables) => { for (const name in live) Object.assign(live[name], values[name]); refresh(); };

  const button = (textContent: string, onclick: () => void) => el('button', { type: 'button', textContent, onclick });

  const row = (name: string, key: string, title: string) => {
    const table = live[name], first = table[key];
    const set = (value: number | boolean) => { table[key] = value; mine = undefined; refresh(); };
    const inputs: HTMLInputElement[] = [];
    if (typeof first === 'boolean') {
      inputs.push(el('input', { type: 'checkbox', oninput: () => set(inputs[0].checked) }));
      refreshers.push(() => { inputs[0].checked = table[key] as boolean; });
    } else if (/colou?r$/i.test(key)) {
      inputs.push(el('input', { type: 'color', oninput: () => set(parseInt(inputs[0].value.slice(1), 16)) }));
      refreshers.push(() => { inputs[0].value = `#${table[key].toString(16).padStart(6, '0')}`; });
    } else {
      const max = Math.abs(first) * 3 || 1, fine = 10 ** (Math.floor(Math.log10(max)) - 2);
      const step = String(Number.isInteger(first) && Math.abs(first) >= 10 ? Math.max(1, fine) : fine);
      const range = el('input', { type: 'range', min: String(first < 0 ? -max : 0), max: String(max), step, oninput: () => set(range.valueAsNumber) });
      const exact = el('input', { type: 'number', step: 'any', onchange: () => { if (exact.value) set(exact.valueAsNumber); } });
      inputs.push(range, exact);
      refreshers.push(() => { range.valueAsNumber = table[key] as number; exact.value = String(table[key]); });
    }
    const label = el('label', { title: key }, el('span', { textContent: title }), ...inputs);
    refreshers.push(() => label.classList.toggle('changed', table[key] !== file[name][key]));
    return label;
  };

  const groups = Object.keys(live).flatMap((name) => {
    const byWord = Map.groupBy(Object.keys(live[name]).filter((key) => !FIXED.includes(key)), (key) => key.match(/^[a-z]+/)?.[0] ?? key);
    const single = [...byWord].filter(([, keys]) => keys.length === 1).flatMap(([, keys]) => keys);
    return [...[...byWord].filter(([, keys]) => keys.length > 1), ['more', single] as const].filter(([, keys]) => keys.length)
      .map(([word, keys]) => el('details', { open: true }, el('summary', { textContent: `${name}: ${word}` }),
        ...keys.map((key) => row(name, key, word === 'more' ? key : key.slice(word.length) || key))));
  });

  const output = el('textarea', { readOnly: true, placeholder: 'Changed numbers' });
  output.setAttribute('aria-label', 'Changed numbers');
  const compare = button('Before', () => { if (mine) { const back = mine; mine = undefined; use(back); } else { const now = structuredClone(live); use(file); mine = now; refresh(); } });
  refreshers.push(() => { compare.setAttribute('aria-pressed', String(!!mine)); });
  const copy = button('Copy changes', () => {
    const changed = Object.fromEntries(Object.keys(live)
      .map((name) => [name, Object.fromEntries(Object.entries((mine ?? live)[name]).filter(([key, value]) => value !== file[name][key]))] as const)
      .filter(([, values]) => Object.keys(values).length));
    output.value = JSON.stringify(changed, null, 2);
    output.select();
    navigator.clipboard?.writeText(output.value).catch(() => {}); // Without permission the text is still there, selected.
  });
  const save = button('Save replay', () => {
    const href = URL.createObjectURL(new Blob([JSON.stringify(replay())], { type: 'application/json' }));
    el('a', { href, download: 'replay.json' }).click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  });

  const stored = (): Record<string, Tables> => { try { return JSON.parse(localStorage.getItem(PRESETS) ?? '{}'); } catch { return {}; } };
  const presets = el('select', { onchange: () => { const values = stored()[presets.value]; if (values) { mine = undefined; use(values); } } });
  presets.setAttribute('aria-label', 'Presets');
  const list = (chosen = '') => { presets.replaceChildren(new Option('Presets', ''), ...Object.keys(stored()).map((name) => new Option(name))); presets.value = chosen; };
  const title = el('input', { placeholder: 'Preset name', size: 12 });
  const keep = button('Keep', () => {
    if (!title.value) return title.focus();
    localStorage.setItem(PRESETS, JSON.stringify({ ...stored(), [title.value]: live }));
    list(title.value);
  });

  const panel = el('section', { id: 'panel', hidden: true },
    el('div', { className: 'row' }, compare, button('Reset', () => { mine = undefined; use(file); }), copy, save, button('Close', () => toggle())),
    el('div', { className: 'row' }, presets, title, keep), output, ...groups);
  panel.setAttribute('aria-label', 'Tuning');
  const toggle = () => { panel.hidden = !panel.hidden; if (!panel.hidden) { list(); refresh(); } };
  // What happens in the panel stays there: the game must not steer or start because of it.
  for (const type of ['keydown', 'keyup', 'pointerdown', 'pointermove']) panel.addEventListener(type, (e) => e.stopPropagation());
  // After a change the arrow keys belong to the game again. A canvas often swallows the click that would do this.
  const free = () => (document.activeElement as HTMLElement | null)?.blur();
  panel.addEventListener('pointerup', (e) => { if ((e.target as Element).matches('button, [type=range], [type=checkbox]')) free(); });
  panel.addEventListener('change', (e) => { if ((e.target as Element).matches('[type=number], select')) free(); });
  addEventListener('pointerdown', (e) => { if (!panel.contains(e.target as Node)) free(); }, true);
  addEventListener('keydown', (e) => {
    const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
    if (e.code === 'KeyT' && !e.repeat && !typing && !e.metaKey && !e.ctrlKey) toggle();
  }, true);
  document.head.append(el('style', { textContent: css }));
  document.body.append(panel);
  if (new URLSearchParams(location.search).has('tune')) toggle();
}
