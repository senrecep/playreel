// The loading bar on bad lines, in plain Node against a server that breaks off, falls silent and fails. Run: node tests/download.ts
import assert from 'node:assert/strict';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createDownload, PATIENCE, type Progress } from '../src/download.ts';

Object.assign(PATIENCE, { pause: 0.1, silent: 1, again: 0.1 });
const asked: string[] = [], lateAt: number[] = [], times = (url: string) => asked.filter((u) => u === url).length, bytes = Buffer.alloc(40_000, 7);
const answers: Record<string, (r: ServerResponse) => void> = {
  '/good': (r) => r.end(bytes),
  // Half of it, then the line breaks. The second time all of it, a little first.
  '/breaks-once': (r) => { if (times('/breaks-once') > 1) r.write(bytes.subarray(0, 5000), () => setTimeout(() => r.end(bytes.subarray(5000)), 100)); else r.write(bytes.subarray(0, 20_000), () => setTimeout(() => r.destroy(), 30)); },
  '/always-breaks': (r) => { r.write(bytes.subarray(0, 20_000), () => setTimeout(() => r.destroy(), 30)); },
  // No line at all for a moment, as when a phone changes its net.
  '/no-line': (r) => { noLine ||= performance.now(); if (performance.now() - noLine > 90) r.end(bytes); else r.destroy(); },
  '/silent': (r) => { r.write(bytes.subarray(0, 10_000)); },
  '/page': (r) => { r.setHeader('content-type', 'text/html'); r.end('<!doctype html>'); },
  '/slow': (r) => { let n = 0; const t = setInterval(() => { r.write(bytes.subarray(0, 4000)); if (++n === 10) { clearInterval(t); r.end(); } }, 200); },
  '/comes-late': (r) => { lateAt.push(performance.now()); if (times('/comes-late') > 3) r.end(bytes); else { r.statusCode = 503; r.end(); } },
};
let noLine = 0;
const server = createServer((q, r) => { asked.push(q.url!); (answers[q.url!] ?? ((r) => { r.statusCode = 404; r.end(); }))(r); });
await new Promise<void>((go) => server.listen(0, '127.0.0.1', go));
const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, want = (path: string, optional = false) => ({ url: home + path, bytes: bytes.length, optional });
const warn = console.warn; console.warn = () => {};

const seen: Progress[] = [], files = createDownload((now) => seen.push(now));
const start = files.start([{ ...want('/good'), bytes: 30_000 }, want('/breaks-once'), want('/slow'), want('/always-breaks', true), want('/silent', true), want('/gone', true), want('/page', true)]), late = files.later(`${home}/comes-late`), got = await start, before = asked.length;
assert.deepEqual(Object.values(got).map((b) => b?.size ?? null).filter((n) => n !== null), [40_000, 40_000, 40_000], 'three files are here');
assert.deepEqual([home + '/always-breaks', home + '/silent', home + '/gone', home + '/page'].map((u) => got[u]), [null, null, null, null], 'and the game goes on without the four that do not come');
assert.deepEqual(['/good', '/breaks-once', '/silent', '/gone'].map(times), [1, 2, 3, 3], 'so often each was asked for');
assert(seen.every((now, i) => !i || now.done >= seen[i - 1].done), 'the bar runs backwards when a file begins again');
assert.equal(seen.at(-1)!.done, 1); assert.equal(seen.at(-1)!.seconds, 0);
assert(seen.every((now) => now.done <= 1), 'the bar runs past its end');
const told = seen.flatMap((now) => now.seconds || []);
assert(told.length && told.every((s) => s < 30), `the seconds that are left: ${told}`);
assert(!asked.slice(0, before).includes('/comes-late'), 'what comes later leaves the line to the start');
assert.equal((await late).size, 40_000, 'a late file is asked for again until it is there');
assert(lateAt[3] - lateAt[2] > 1.5 * (lateAt[1] - lateAt[0]), `and each time it waits longer: ${lateAt}`);
assert.equal((await createDownload().start([want('/no-line')]))[`${home}/no-line`]?.size, 40_000, 'a start outlives a line that is gone for a moment');
await assert.rejects(createDownload().start([want('/good'), want('/silent')]), /nothing came for/, 'a file that the game needs stops the start, and the error names it');
console.warn = warn;
server.close(); server.closeAllConnections();
console.log(`download: ${seen.length} moves of the bar, ${asked.length} requests`);
