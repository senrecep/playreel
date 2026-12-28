// Mouse, keys and drag for a first-person game. Replaces src/input.ts. The type lives here, so sim.ts starts with:
// import type { Input } from './input.ts'; export type { Input };

const SENSE = 0.0022; // Radians for each count of the mouse.
const KEY_TURN = 0.9 / 60; // Radians in one step, for players who look around with the arrow keys.

/** One table for the game and for the list in the menu. What an action is called stands in text.ts, and so do the mouse and the number keys, under `others`. */
export const ACTIONS = {
  ahead: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], lookLeft: ['ArrowLeft'], lookRight: ['ArrowRight'], lookUp: ['ArrowUp'], lookDown: ['ArrowDown'],
  fire: ['Space'], aim: ['ShiftLeft', 'ShiftRight'], reload: ['KeyR'], slower: ['Minus'], faster: ['Equal'], start: ['Space', 'Enter'],
};

/** What happened since the last step. Presses are kept until a step has read them, however short they were. */
export interface Input {
  /** The change of the look in radians, never a mouse position. */
  turn: [yaw: number, pitch: number];
  move: [side: number, ahead: number];
  fire: boolean; aim: boolean; reload: boolean; start: boolean;
  /** The number key that was pressed, for the choice of the weapon. 0 is none. */
  pick: number;
}

let speed = 1;
try { speed = Number(localStorage.getItem('mouse-speed')) || 1; } catch { /* no storage in a sandboxed frame */ }
/** For the HUD: whether the page holds the mouse, and the mouse speed, which - and = change. */
export const controls = { locked: false, speed };

/** Looks with pointer lock. Where a frame refuses the lock: drag to look, click or Space to fire. */
export function createInput(canvas: HTMLElement, pause: () => void): () => Input {
  const keys = new Set<string>(), buttons = new Set<number>(), look: [number, number] = [0, 0];
  let start = false, tap = false, reload = false, pick = 0, dragged = 0, resumed = false;

  const lock = async () => {
    if (controls.locked) return;
    try { await canvas.requestPointerLock({ unadjustedMovement: true }); } // Without the acceleration of the system.
    catch { try { await canvas.requestPointerLock(); } catch { /* not allowed here: dragging still works */ } }
  };
  document.addEventListener('pointerlockchange', () => {
    controls.locked = document.pointerLockElement === canvas;
    buttons.clear();
    if (!controls.locked) pause();
  });
  addEventListener('pointermove', (e) => {
    if (!controls.locked && !buttons.has(0)) return;
    dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
    look[0] -= e.movementX * SENSE * controls.speed;
    look[1] -= e.movementY * SENSE * controls.speed;
  });
  // The click that ends a pause must not fire. This listener runs before the harness ends the pause.
  addEventListener('pointerdown', () => { resumed = document.body.classList.contains('paused'); }, true);
  // mousedown, not pointerdown: a second button that goes down gives no pointerdown.
  addEventListener('mousedown', (e) => {
    if ((e.target as Element).closest('#panel')) return;
    if (e.button === 0) { start = true; void lock(); }
    if (resumed) return;
    buttons.add(e.button);
    dragged = 0;
    if (e.button === 0 && controls.locked) tap = true;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0 && buttons.has(0) && !controls.locked && dragged < 4) tap = true; // A press that did not drag is a shot.
    buttons.delete(e.button);
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if ((e.target as Element).closest?.('#panel')) return;
    keys.add(e.code);
    if (/^(Space|Arrow)/.test(e.code)) e.preventDefault();
    if (e.repeat || document.body.classList.contains('paused')) return;
    if (ACTIONS.fire.includes(e.code)) tap = true;
    if (ACTIONS.start.includes(e.code)) start = true;
    if (ACTIONS.reload.includes(e.code)) reload = true;
    if (/^Digit[1-9]$/.test(e.code)) pick = Number(e.code[5]);
    const faster = Number(ACTIONS.faster.includes(e.code)) - Number(ACTIONS.slower.includes(e.code));
    if (faster) {
      controls.speed = Math.min(3, Math.max(0.2, Math.round((controls.speed + faster * 0.1) * 10) / 10));
      try { localStorage.setItem('mouse-speed', String(controls.speed)); } catch { /* no storage */ }
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); buttons.clear(); });

  const down = (action: keyof typeof ACTIONS) => (ACTIONS[action].some((c) => keys.has(c)) ? 1 : 0);
  return () => {
    const [x, y] = look;
    look[0] = look[1] = 0;
    const input: Input = {
      turn: [x + (down('lookLeft') - down('lookRight')) * KEY_TURN, y + (down('lookUp') - down('lookDown')) * KEY_TURN * 0.6],
      move: [down('right') - down('left'), down('ahead') - down('back')],
      fire: tap || (controls.locked && buttons.has(0)) || !!down('fire'),
      aim: buttons.has(2) || !!down('aim'),
      reload, pick, start,
    };
    start = tap = reload = false;
    pick = 0;
    return input;
  };
}
