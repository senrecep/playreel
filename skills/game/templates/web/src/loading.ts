// The loading screen of index.html. It shows errors by itself, and the harness takes it away when the game is ready.
const screen = document.querySelector<HTMLElement>('#load')!;

/** How much is done, 0 to 1. Before heavy work write `await progress(0.6)`: it waits for a picture, or the bar would only move afterwards. */
export async function progress(done: number): Promise<void> {
  const p = 0.1 + 0.9 * done;
  screen.style.setProperty('--p', p.toFixed(3));
  screen.querySelector('.bar')!.setAttribute('aria-valuenow', String(Math.round(p * 100)));
  // A tab in the background draws nothing, so a clock ends the wait too.
  await new Promise<void>((go) => { requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 60); });
}

export function reveal(atOnce: boolean): void {
  void progress(1);
  if (atOnce) screen.style.transition = 'none';
  if (!('lost' in screen.dataset)) screen.classList.remove('failed'); // It goes on, so that error did not stop it. A lost graphics card does.
  screen.classList.add('gone');
}
