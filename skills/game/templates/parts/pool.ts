// Object pooling: things that come and go are made once and used again, so nothing is left over for the garbage collector. No engine.

/** `most` things, all made now. A full pool takes back the oldest one, which nobody misses in sparks or smoke and which is wrong for enemies. */
export function createPool<T>(most: number, make: (index: number) => T) {
  const all = Array.from({ length: most }, (_, i) => make(i)), live = new Uint8Array(most);
  const since = new Float64Array(most);
  let next = 0, taken = 0;
  return {
    all,
    /** A free one, or the oldest when none is free. Write every field again: it still holds what its last life left there. */
    take(): T {
      let i = next;
      for (let k = 0; k < most; k++) {
        const j = (next + k) % most;
        if (!live[j]) { i = j; break; }
        if (since[j] < since[i]) i = j;
      }
      next = (i + 1) % most; live[i] = 1; since[i] = ++taken;
      return all[i];
    },
    give(index: number): void { live[index] = 0; },
    /** Goes over what is in use, without making a list. */
    each(call: (thing: T, index: number) => void): void { for (let i = 0; i < most; i++) if (live[i]) call(all[i], i); },
    clear(): void { live.fill(0); },
  };
}
