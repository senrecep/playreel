// Files that come while the player waits, and the rest while he plays. It counts bytes, so the bar moves evenly, and it never waits for ever. No page in it: tests/download.ts runs it in Node.
//   const files = createDownload(({ done, seconds }) => progress(done, seconds === null ? '' : `${seconds} s`));
//   const { 'hero.glb': hero } = await files.start([{ url: 'hero.glb', bytes: 2_400_000 }, { url: 'birds.glb', bytes: 300_000, optional: true }]);   // a Blob each, or null for an optional one that did not come
//   files.later('castle.glb').then(build);   // a light shape stands there until then. Behind start(), two at a time, and asked for again until it is there
// For a game whose files lie beside the page, as `npm run release` makes it. In the one-file build everything is in the page already.

/** `bytes` is the size on the disk and not on the line: what a server packs is counted unpacked. A wrong number makes the bar less even, and no more. */
export interface Wanted { url: string; bytes: number; optional?: boolean }
/** `seconds` that are left at the pace of the last ones, null while nobody can tell. */
export interface Progress { done: number; seconds: number | null }

/** Tries for each file of the start, seconds between them, seconds without a byte after which a try is over, and seconds until a late file is asked for again: twice as many each time, or a broken one eats the data of a phone. */
export const PATIENCE = { tries: 3, pause: 1, silent: 10, again: 10 };
const wait = (seconds: number) => new Promise((go) => setTimeout(go, seconds * 1000));

export function createDownload(tell: (now: Progress) => void = () => {}) {
  /** One try. A line that is open and brings nothing throws no error, so a clock ends it. */
  const bring = async (url: string, got: (bytes: number) => void): Promise<Blob> => {
    const stop = new AbortController();
    let clock: ReturnType<typeof setTimeout> | undefined, here = 0;
    const alive = () => { clearTimeout(clock); clock = setTimeout(() => stop.abort(new Error(`${url}: nothing came for ${PATIENCE.silent} s`)), PATIENCE.silent * 1000); };
    alive();
    try {
      const answer = await fetch(url, { signal: stop.signal });
      // A server of one-page sites answers a missing file with the page.
      if (!answer.ok || !answer.body || answer.headers.get('content-type')?.includes('text/html')) throw new Error(`${url}: ${answer.status}, and not the file`);
      const parts: Uint8Array<ArrayBuffer>[] = [];
      for (const reader = answer.body.getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) return new Blob(parts, { type: answer.headers.get('content-type') ?? '' });
        parts.push(value); got(here += value.length); alive();
      }
    } finally { clearTimeout(clock); }
  };
  /** In so many lanes at once. */
  const lanes = <T>(n: number, list: T[], work: (one: T) => Promise<void>) => Promise.all(Array.from({ length: n }, async () => { for (let one: T | undefined; (one = list.shift());) await work(one); }));

  let begun: Promise<unknown> = Promise.resolve(), busy = 0;
  const waiting: { url: string; give: (file: Blob) => void; again: number }[] = [];
  const fetchLate = async () => {
    await begun.catch(() => {}); // what he waits for has the line for itself
    if (busy >= 2) return;
    busy++;
    for (let one; (one = waiting.shift());) {
      const { url, give, again } = one;
      try { give(await bring(url, () => {})); } catch { void wait(again).then(() => { waiting.push({ url, give, again: again * 2 }); void fetchLate(); }); }
    }
    busy--;
  };

  return {
    /** All of these, or null for an optional one that did not come. Throws when one that the game needs did not: index.html shows why. */
    start(files: Wanted[]): Promise<Record<string, Blob | null>> {
      const here = new Map(files.map((f) => [f.url, 0])), all = files.reduce((sum, f) => sum + f.bytes, 0) || 1, result: Record<string, Blob | null> = {}, past: [time: number, bytes: number][] = [[performance.now(), 0]];
      /** A second try begins at the first byte. Only what is new counts, or the bar would run backwards or past its end. */
      const count = ({ url, bytes }: Wanted, now: number) => {
        here.set(url, Math.max(here.get(url)!, Math.min(now, bytes)));
        const sum = [...here.values()].reduce((a, b) => a + b), time = performance.now();
        past.push([time, sum]);
        while (past.length > 2 && past[1][0] < time - 5000) past.shift();
        const [since, before] = past[0], pace = (sum - before) / (time - since); // bytes in a millisecond
        tell({ done: sum / all, seconds: sum === all ? 0 : time - since > 1000 && pace > 0 ? Math.ceil((all - sum) / pace / 1000) : null });
      };
      const run = lanes(6, [...files], async (file) => {
        for (let n = 1; ; n++) {
          try { result[file.url] = await bring(file.url, (bytes) => count(file, bytes)); break; } catch (e) {
            if (n < PATIENCE.tries) { await wait(PATIENCE.pause); continue; } // a phone that changes from one net to the other has none for a moment
            if (!file.optional) throw e;
            console.warn(`The game goes on without ${file.url}:`, e);
            result[file.url] = null; break;
          }
        }
        count(file, file.bytes); // here, or given up
      }).then(() => result);
      begun = run;
      return run;
    },
    /** Comes while he plays. Never fails: until it is there something lighter stands in its place. */
    later: (url: string): Promise<Blob> => new Promise((give) => { waiting.push({ url, give, again: PATIENCE.again }); void fetchLate(); }),
  };
}
