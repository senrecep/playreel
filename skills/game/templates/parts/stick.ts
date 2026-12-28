// A stick on glass that appears under the thumb, and the maths that a real one needs too. Works in 2D and 3D.

/**
 * What a stick means, from where it stands (-1 to 1 each way). The dead zone is a circle and the way out begins at zero, so a slow circle of the thumb gives a slow circle
 * and does not snap to the axes. Beyond `full` it is all the way: a worn stick never reaches 1.
 */
export function zone(x: number, y: number, dead = 0.15, full = 0.9): [x: number, y: number] {
  const long = Math.hypot(x, y);
  if (!(long > dead)) return [0, 0];
  const out = Math.min(1, (long - dead) / (full - dead));
  return [(x / long) * out, (y / long) * out];
}

/** Where the middle of the stick goes when the thumb leaves the ring: it comes along, so the way back works at once. */
export function drag(base: readonly [number, number], thumb: readonly [number, number], reach: number): [number, number] {
  const x = thumb[0] - base[0], y = thumb[1] - base[1], over = Math.max(0, 1 - reach / (Math.hypot(x, y) || 1));
  return [base[0] + x * over, base[1] + y * over];
}

const css = `
  .stick { position: fixed; z-index: 5; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
  .stick i { position: absolute; box-sizing: border-box; border-radius: 50%; transform: translate(-50%, -50%); }
  .stick i:first-child { width: calc(2px * var(--reach)); height: calc(2px * var(--reach)); border: 2px solid #fff8; background: #0002; }
  .stick i:last-child { width: 48px; height: 48px; background: #fffa; }`;

/** Tell it where the thumb is. `at` is side and ahead, from -1 to 1. */
export function createStick(reach = 52) {
  const ring = document.createElement('i'), knob = document.createElement('i'), box = document.createElement('div'), style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  box.className = 'stick';
  box.hidden = true;
  box.style.setProperty('--reach', String(reach));
  box.append(ring, knob);
  document.body.append(box);
  let base: [number, number] = [0, 0];
  const stick = {
    at: [0, 0] as [side: number, ahead: number],
    down(x: number, y: number): void { base = [x, y]; box.hidden = false; stick.move(x, y); },
    move(x: number, y: number): void {
      base = drag(base, [x, y], reach);
      box.style.transform = `translate(${base[0]}px, ${base[1]}px)`;
      knob.style.transform = `translate(-50%, -50%) translate(${x - base[0]}px, ${y - base[1]}px)`;
      const [side, back] = zone((x - base[0]) / reach, (y - base[1]) / reach, 0.12);
      stick.at = [side, -back || 0];
    },
    up(): void { box.hidden = true; stick.at = [0, 0]; },
  };
  return stick;
}
