// Fingers on buttons and sliders. A browser makes a click only from a finger that is alone on the screen, and in a game the other thumb steers.
const pressed = new Map<number, { x: number; y: number }>();
const control = (t: Touch): HTMLElement | null => {
  const on = t.target as Element;
  // These open or slide by themselves, and the label around them must not press them.
  return on.matches('select, textarea, input:not([type=checkbox])') ? null : on.closest<HTMLElement>('button, summary, label');
};

addEventListener('touchstart', (e) => {
  for (const t of e.changedTouches) {
    const button = control(t);
    if (!button) continue;
    // A button of the game acts at once. In a page that scrolls the finger may be about to swipe, so there it acts on leaving.
    if (button.closest('#menu, #panel')) { pressed.set(t.identifier, { x: t.clientX, y: t.clientY }); continue; }
    if (e.cancelable) e.preventDefault(); // No second click later.
    button.click();
  }
}, { capture: true, passive: false });
addEventListener('touchend', (e) => {
  for (const t of e.changedTouches) {
    const from = pressed.get(t.identifier);
    pressed.delete(t.identifier);
    if (!from || Math.hypot(t.clientX - from.x, t.clientY - from.y) > 10) continue;
    if (e.cancelable) e.preventDefault();
    control(t)?.click();
  }
}, { capture: true, passive: false });
addEventListener('touchcancel', (e) => { for (const t of e.changedTouches) pressed.delete(t.identifier); }, true);

// A slider jumps to the finger at once. When the finger then moves the list, the browser cancels the pointer, and the old value comes back.
let slider: { input: HTMLInputElement; value: string } | undefined;
addEventListener('pointerdown', (e) => {
  const on = e.target as Element;
  if (e.pointerType === 'touch') slider = on.matches('input[type=range]') ? { input: on as HTMLInputElement, value: (on as HTMLInputElement).value } : undefined;
}, true);
addEventListener('pointercancel', () => {
  if (!slider) return;
  slider.input.value = slider.value;
  slider.input.dispatchEvent(new Event('input'));
  slider = undefined;
}, true);
