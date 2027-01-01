// The page for drag.ts: a finger, a mouse or the keys carry a piece onto the board. HTML, so the browser lays it out: tray below on an upright phone, beside on every wider screen.
import { aim, anyPlace, drop, newGame, PIECES, sizeOf } from './drag.ts';
import { pointAt } from './hint-light.ts';
import { freshHints, stepHints } from './hint.ts';
import { makeRng } from './rng.ts';

export const TEXT = { lines: 'Lines', lost: 'No piece fits. Press Enter or tap for a new round', piece: 'Drag this piece', place: 'It fits here', slot: 'Piece' };
const HINT_AFTER = 12, LIFT = 2; // seconds; cells that a piece floats above a finger, which would hide it

// --way is a ring and --danger a cross, so both hold without colour. The pieces wear neither.
const css = `
  #drag { --c: min(11.5vw, (100dvh - 250px) / 8); --way: #4cc9f0; --danger: #ef476f; position: fixed; inset: 0; display: grid; place-content: center; justify-items: center; gap: 16px; color: #fff; font: 600 20px system-ui, sans-serif;
    user-select: none; -webkit-user-select: none; touch-action: none }
  #drag * { touch-action: none }
  #drag i { pointer-events: none }
  #drag > [role=status] { max-width: 92vw; text-align: center }
  #drag .grid { display: grid; gap: 2px }
  #drag .grid i { width: calc(var(--c) - 2px); height: calc(var(--c) - 2px); border-radius: 4px; box-sizing: border-box }
  #drag #tray { display: flex; gap: 8px }
  #drag button { --c: min(6.5vw, 26px); place-content: center; width: min(28vw, 130px); height: min(28vw, 130px); padding: 0; border: 0; border-radius: 12px; background: #1c2333; cursor: grab }
  #drag button:focus-visible { outline: 3px solid #fff }
  #carry { position: fixed; left: 0; top: 0; pointer-events: none; opacity: .85 }
  #drag i.way { box-shadow: inset 0 0 0 4px var(--way) }
  #carry.no i { background-image: linear-gradient(45deg, #0000 44%, var(--danger) 44% 56%, #0000 56%), linear-gradient(-45deg, #0000 44%, var(--danger) 44% 56%, #0000 56%) }
  @media (orientation: landscape) { #drag { --c: min((100dvh - 24px) / 8, 6.5vw); grid-template-columns: auto auto; align-items: center } #drag #board { grid-row: span 2 } #drag > [role=status] { max-width: 41vw } #drag button { width: 13vw; height: 13vw } }`;
const COLOURS = ['#252d40', '#7c8db0', '#8d7fb5', '#6f9aa3'];

export function createDrag(root: HTMLElement, seed: number) {
  const random = makeRng(seed), el = (tag: string, props: object = {}) => Object.assign(document.createElement(tag), props);
  let g = newGame(random), held: { slot: number; x: number; y: number; finger?: number } | undefined, light: (() => void) | undefined;
  const frame = el('div', { id: 'drag' }), said = el('div', { role: 'status' }), board = el('div', { id: 'board', className: 'grid' }), tray = el('div', { id: 'tray' }), carry = el('div', { id: 'carry', className: 'grid' });
  const buttons = g.tray.map((_, slot) => el('button', { type: 'button', className: 'grid', ariaLabel: `${TEXT.slot} ${slot + 1}` }));
  board.style.gridTemplateColumns = `repeat(${g.board.width}, auto)`;
  board.append(...g.board.cells.map(() => el('i')));
  tray.append(...buttons);
  frame.append(el('style', { textContent: css }), said, board, tray, carry);
  root.append(frame);

  const shape = (to: HTMLElement, n: number | null) => to.replaceChildren(...(n === null ? [] : PIECES[n].map(([x, y]) => {
    const cell = el('i');
    cell.style.cssText = `grid-area: ${y + 1} / ${x + 1}; background-color: ${COLOURS[1 + (n % 3)]}`;
    return cell;
  })));
  /** In pixels of the page. Asked anew each time, because a phone is turned. */
  const measure = () => { const box = board.getBoundingClientRect(); return { box, cell: (box.width + 2) / g.board.width }; };
  const spot = () => held && aim(g.board, PIECES[g.tray[held.slot]!], held.x, held.y);

  function draw(): void {
    const at = spot(), { box, cell } = measure(), n = held && g.tray[held.slot], way = new Set(at?.fits ? PIECES[n!].map(([x, y]) => (at.y + y) * g.board.width + at.x + x) : []);
    said.textContent = g.lost ? TEXT.lost : `${TEXT.lines}: ${g.lines}`;
    [...board.children].forEach((c, i) => { (c as HTMLElement).style.background = COLOURS[g.board.cells[i]]; c.className = way.has(i) ? 'way' : ''; });
    buttons.forEach((b, slot) => { shape(b, held?.slot === slot ? null : g.tray[slot]); (b as HTMLButtonElement).disabled = g.tray[slot] === null; });
    shape(carry, n ?? null);
    carry.classList.toggle('no', !!held && !at!.fits);
    if (held) carry.style.transform = `translate(${box.x + held.x * cell}px, ${box.y + held.y * cell}px)`;
  }
  const take = (slot: number, finger?: number) => !g.lost && !held && g.tray[slot] !== null && !!(held = { slot, x: 3, y: 3, finger });
  function follow(e: PointerEvent): void {
    const { box, cell } = measure(), [w, h] = sizeOf(PIECES[g.tray[held!.slot]!]);
    held!.x = (e.clientX - box.x) / cell - w / 2;
    held!.y = (e.clientY - box.y) / cell - h / 2 - (e.pointerType === 'mouse' ? 0 : LIFT);
    draw();
  }
  /** `back`: the system took the finger away. Then it never falls where it was. */
  function letGo(back = false): void {
    if (held && !back) drop(g, held.slot, spot()!, random);
    held = undefined;
    draw();
  }
  const again = () => { g = newGame(random); draw(); };

  buttons.forEach((button, slot) => {
    button.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      if (held?.finger === undefined) held = undefined; // a hand takes over from the keys
      if (take(slot, e.pointerId)) { button.setPointerCapture(e.pointerId); follow(e); }
    });
    for (const type of ['pointermove', 'pointerup', 'pointercancel'] as const) button.addEventListener(type, (e) => {
      if (held?.finger !== e.pointerId) return;
      if (type !== 'pointercancel') follow(e);
      if (type !== 'pointermove') letGo(type === 'pointercancel');
    });
    button.addEventListener('click', (e) => { if (!e.detail && take(slot)) draw(); }); // from the keyboard or a screen reader
  });
  frame.addEventListener('pointerdown', () => { if (g.lost) again(); });
  addEventListener('blur', () => { if (held) letGo(true); });
  addEventListener('resize', draw);
  addEventListener('keydown', (e) => {
    const slot = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code), step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code], go = ['Enter', 'Space'].includes(e.code) && !e.repeat;
    if (held?.finger !== undefined) return;
    if (g.lost && go) again();
    else if (slot >= 0) { held = undefined; take(slot); draw(); }
    else if (held && step) {
      held.x = Math.min(g.board.width - 1, Math.max(0, held.x + step[0]));
      held.y = Math.min(g.board.height - 1, Math.max(0, held.y + step[1]));
      draw();
    } else if (held && e.code === 'Escape') letGo(true);
    else if (held && go) { if (spot()!.fits) letGo(); }
    else return;
    e.preventDefault();
  });

  const hints = freshHints();
  let help: ReturnType<typeof anyPlace>;
  setInterval(() => {
    if (document.hidden) return;
    const before = hints.now;
    stepHints(hints, [{ id: 'place', after: HINT_AFTER, fits: () => !g.lost }], g, String(g.put), 0.25);
    if (hints.now === before) return;
    light?.();
    help = hints.now ? anyPlace(g) : undefined;
    light = help && pointAt(() => {
      if (held?.slot !== help!.slot) return buttons[help!.slot].getBoundingClientRect();
      const { box, cell } = measure(), [w, h] = sizeOf(PIECES[g.tray[help!.slot]!]);
      return { x: box.x + help!.x * cell, y: box.y + help!.y * cell, width: w * cell, height: h * cell };
    }, () => (held?.slot === help!.slot ? TEXT.place : TEXT.piece));
  }, 250);
  draw();
  return { /** For tests. */ look: () => structuredClone({ ...g, held, spot: spot(), help }) };
}
