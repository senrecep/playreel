// The page half of a hint: all goes dark but the one thing to use now, with a few words beside it. Needs the DOM.

const css = `
  #point { position: fixed; z-index: 6; box-sizing: border-box; border: 3px solid #fff; border-radius: 12px; box-shadow: 0 0 0 200vmax #000a; pointer-events: none }
  #point p { position: fixed; left: 50%; transform: translateX(-50%); width: max-content; max-width: min(90vw, 24em); margin: 0; padding: 8px 12px; box-sizing: border-box; border-radius: 8px;
    background: #10131c; color: #fff; font: 600 18px/1.4 system-ui, sans-serif; text-align: center }`;

/**
 * `where` is asked in each picture, because buttons and things move: `() => button.getBoundingClientRect()`, or the place of a thing on the canvas in pixels of the page.
 * While it gives nothing, nothing is dark. Every press goes through to the game. Call what it returns to take the light away.
 */
export function pointAt(where: () => { x: number; y: number; width: number; height: number } | undefined, words: () => string): () => void {
  const style = document.createElement('style'), ring = document.createElement('div'), text = document.createElement('p'), GAP = 8;
  style.textContent = css;
  ring.id = 'point';
  text.role = 'status';
  ring.append(text);
  document.body.append(style, ring);
  let frame = 0;
  (function follow() {
    const box = where();
    ring.style.visibility = box ? '' : 'hidden';
    if (box && text.textContent !== words()) text.textContent = words(); // not before it is in the page, or a screen reader says nothing
    if (box) {
      Object.assign(ring.style, { left: `${box.x - GAP}px`, top: `${box.y - GAP}px`, width: `${box.width + 2 * GAP}px`, height: `${box.height + 2 * GAP}px` });
      // The words stand on the side with more room, and on the thing only when it fills the screen.
      const high = text.offsetHeight, top = box.y > innerHeight - box.y - box.height ? box.y - 2 * GAP - high : box.y + box.height + 2 * GAP;
      text.style.top = `${Math.max(GAP, Math.min(top, innerHeight - high - GAP))}px`;
    }
    frame = requestAnimationFrame(follow);
  })();
  return () => { cancelAnimationFrame(frame); ring.remove(); style.remove(); };
}
