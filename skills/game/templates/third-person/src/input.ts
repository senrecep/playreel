// Keys, mouse, thumbs and a gamepad for a figure with a camera behind it. Replaces src/input.ts.
import { settings, use } from './settings.ts';
import type { Input } from './sim.ts';
import { createStick, zone } from './stick.ts';
import { TEXT } from './text.ts';

/** One table for the game and for the list in the menu. What an action is called stands in text.ts. */
export const ACTIONS = {
  ahead: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], hop: ['Space'], slow: ['ShiftLeft', 'ShiftRight'],
  lookLeft: ['KeyQ'], lookRight: ['KeyE'], start: ['Space', 'Enter'],
};

// Starting values from taste. A mouse and a finger say how far, a stick and a key say how fast.
const MOUSE = 0.0025, FINGER = 0.006; // Radians for each count of the mouse, and for each CSS pixel of the finger.
const PAD = 2.8 / 60, KEYS = 2 / 60; // Radians in one step at the full stick, and with Q or E.
for (const key of ['look', 'follow'] as const) use(key, () => {}); // That brings both into the menu.

/** `pause(true)` opens the menu and `pause(false)` closes it. `read` belongs to the harness, `frame` into the loop that draws. */
export function createInput(canvas: HTMLElement, pause: (on: boolean) => void) {
  const keys = new Set<string>(), taps = new Set<string>(), look = [0, 0], stick = createStick();
  let start = false, jump = false, dragging = false, moving = 0, looking = 0, thumb: number | undefined, eye: { id: number; x: number; y: number } | undefined, was: boolean[] = [];
  const turn = (x: number, y: number, by: number) => { look[0] -= x * by * settings.look * 2; look[1] -= y * by * settings.look * 2; };
  const paused = () => document.body.classList.contains('paused');

  // The button for the other thumb. It acts on the press, and holding it hops higher.
  const button = Object.assign(document.createElement('button'), { type: 'button', id: 'hop', textContent: TEXT.hop });
  button.style.cssText = `position: fixed; z-index: 6; right: calc(28px + env(safe-area-inset-right)); bottom: calc(28px + env(safe-area-inset-bottom)); width: 76px; height: 76px;
    border: 2px solid #fff8; border-radius: 50%; background: #0004; color: #fff; font: 600 18px system-ui, sans-serif; touch-action: none; user-select: none; -webkit-user-select: none`;
  button.hidden = !matchMedia('(pointer: coarse)').matches;
  let held: number | undefined;
  document.body.append(button);
  button.addEventListener('pointerdown', (e) => { held = e.pointerId; jump = start = true; });

  const lock = async () => {
    if (document.pointerLockElement) return;
    try { await canvas.requestPointerLock({ unadjustedMovement: true }); } // Without the acceleration of the system.
    catch { try { await canvas.requestPointerLock(); } catch { /* A frame may refuse it: dragging still works. */ } }
  };
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(true); });
  let resumed = false; // The click that ends a pause is no hop. This listener runs before the harness ends the pause.
  addEventListener('pointerdown', () => { resumed = paused(); }, true);
  addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button, #panel')) return;
    start = true;
    if (e.pointerType !== 'touch') { dragging = true; void lock(); return; }
    button.hidden = false;
    if (thumb === undefined && e.clientX < innerWidth / 2) { thumb = e.pointerId; stick.down(e.clientX, e.clientY); }
    else if (!eye) eye = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === thumb) stick.move(e.clientX, e.clientY);
    else if (e.pointerId === eye?.id) { turn(e.clientX - eye.x, e.clientY - eye.y, FINGER); eye.x = e.clientX; eye.y = e.clientY; }
    else if (e.pointerType !== 'touch' && !resumed && (document.pointerLockElement || dragging)) turn(e.movementX, e.movementY, MOUSE);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => {
    const { pointerId: id, pointerType } = e as PointerEvent;
    if (id === thumb) { thumb = undefined; stick.up(); }
    if (id === eye?.id) eye = undefined;
    if (id === held) held = undefined;
    if (pointerType !== 'touch') dragging = resumed = false;
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if ((e.target as Element).closest?.('#panel')) return;
    keys.add(e.code);
    if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
    if (e.repeat || paused()) return;
    taps.add(e.code);
    if (ACTIONS.hop.includes(e.code)) jump = true;
    if (ACTIONS.start.includes(e.code)) start = true;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); taps.clear(); thumb = eye = held = undefined; dragging = false; stick.up(); });

  const down = (action: keyof typeof ACTIONS) => (ACTIONS[action].some((c) => keys.has(c) || taps.has(c)) ? 1 : 0);
  // Asked anew each time: the browser gives a picture of the pad and never changes it. A pad appears only after one of its buttons was pressed.
  // The one that was used last counts: a computer may list other things first. With a pad of the standard layout there, only such pads.
  let mine: number | undefined;
  const sticks = (p: Gamepad) => [zone(p.axes[0], p.axes[1]), zone(p.axes[2] ?? 0, p.axes[3] ?? 0)];
  const used = (p: Gamepad) => p.buttons.some((b) => b.pressed) || sticks(p).flat().some(Boolean);
  const pad = () => {
    const all = [...(navigator.getGamepads?.() ?? [])].filter((p) => !!p?.connected && p.axes.length >= 2) as Gamepad[], usual = all.filter((p) => p.mapping === 'standard');
    const pads = usual.length ? usual : all, own = pads.find((p) => p.index === mine), now = own && used(own) ? own : pads.find(used);
    if (now) mine = now.index;
    return now ?? own ?? pads[0];
  };
  addEventListener('gamepaddisconnected', (e) => { if (e.gamepad.index === mine) { mine = undefined; pause(true); } }); // Its battery is empty: the game waits.

  return {
    /** Once for each picture, also while the game is paused. Buttons of a pad send no events. */
    frame(): void {
      if (paused() && document.pointerLockElement) document.exitPointerLock(); // P opens the menu too, and there he needs the mouse.
      const now = pad()?.buttons.map((b) => b.pressed) ?? [], pressed = (i: number) => now[i] && !was[i];
      if (pressed(9)) pause(!paused());
      else if (pressed(0) && !paused()) jump = start = true;
      was = now;
    },
    read(): Input {
      const p = pad(), [left, right] = p ? sticks(p) : [[0, 0], [0, 0]];
      const slow = down('slow') ? 0.45 : 1, fine = Math.hypot(right[0], right[1]); // Squared below: fine near the middle, fast at the edge.
      const side = down('right') - down('left'), on = down('ahead') - down('back');
      moving = Math.hypot(side, on); looking = down('lookLeft') - down('lookRight');
      const move: Input['move'] = moving ? [(side / moving) * slow, (on / moving) * slow] : left[0] || left[1] ? [left[0], -left[1]] : [...stick.at];
      turn(right[0] * fine - looking * (KEYS / PAD), right[1] * fine * 0.7, PAD);
      const input: Input = {
        move, turn: [look[0], look[1]], hand: !!eye || dragging || !!fine || !!looking, help: settings.follow,
        jump, held: !!down('hop') || held !== undefined || !!p?.buttons[0]?.pressed, start,
      };
      look[0] = look[1] = 0;
      start = jump = false;
      taps.clear();
      return input;
    },
  };
}
