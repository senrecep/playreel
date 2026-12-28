// How evenly the picture moves on screens of any pace, drawn by the real loop. A page in test mode goes in whole steps and never shows this fault.
import assert from 'node:assert/strict';
import { createSteps, type Between } from '../src/steps.ts';

/** Milliseconds between two pictures. A real browser leaves out one or two of them, and its clock trembles. */
function pace(rate: number, uneven: boolean): () => number {
  let seed = 7, off = 0;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return () => {
    if (!uneven) return 1000 / rate;
    const k = random(), now = random() * 1.5, ms = (1000 / rate) * (k < 0.8 ? 1 : k < 0.95 ? 2 : 3) + now - off;
    off = now;
    return ms;
  };
}
/**
 * How much the speed of a thing differs from one picture to the next, as a share of it: of the steps as they are, and of what is drawn. `make` begins a round, `step` plays one step of it,
 * and `place` is a number that should change evenly, such as metres along the way. Looks from second 1.2 to 2.5.
 */
export function trembles<S, G extends { state: S }>(make: () => G, step: (sim: G) => void, between: Between<S>, place: (state: S) => number) {
  const one = (rate: number, uneven: boolean) => {
    const sim = make(), ms = pace(rate, uneven), rows = { steps: [] as number[], drawn: [] as number[] }, loop = createSteps<S>(sim, () => step(sim), between);
    let was = { steps: 0, drawn: 0 };
    for (let t = 0; t < 2.5;) {
      const s = ms() / 1000;
      t += s;
      loop.run(s);
      const at = { steps: place(sim.state), drawn: place(loop.shown) };
      if (t > 1.2) for (const k of ['steps', 'drawn'] as const) rows[k].push((at[k] - was[k]) / s);
      was = at;
    }
    const share = (v: number[]) => v.slice(1).reduce((sum, a, i) => sum + Math.abs(a - v[i]), 0) / Math.abs(v.slice(1).reduce((a, b) => a + b));
    return { steps: +share(rows.steps).toFixed(3), drawn: +share(rows.drawn).toFixed(3) };
  };
  const found = Object.fromEntries([60, 75, 100, 120, 144].flatMap((rate) => [false, true].map((uneven) => [`${rate}${uneven ? ' uneven' : ''}`, one(rate, uneven)])));
  console.log(JSON.stringify({ trembles: found }));
  for (const [name, { steps, drawn }] of Object.entries(found)) {
    assert(drawn < 0.01, `at ${name} pictures a second the picture moves unevenly: ${drawn}`);
    assert(name.startsWith('60') || steps > 0.1, `at ${name} this measures nothing: ${steps}`);
  }
}
