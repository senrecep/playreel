// A limit belongs to a person, an address or a room, never to a connection: who calls again finds it as it was.

/** When each key was let through. Store it. */
export type Book = Record<string, number[]>;

export function prune(book: Book, now: number, ms: number): void {
  for (const k in book) if (!(book[k] = book[k].filter((at) => now - at < ms)).length) delete book[k];
}

/** At most `many` within `ms` for this key. False: too many. */
export function allow(book: Book, key: string, now: number, many: number, ms: number): boolean {
  prune(book, now, ms);
  if ((book[key]?.length ?? 0) >= many) return false;
  (book[key] ??= []).push(now);
  return true;
}

/** One home has 2^64 addresses of IPv6, so only their first half counts. */
export function addressOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail = []] = ip.split('::').map((part) => part.split(':').filter(Boolean));
  return [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail].slice(0, 4).join(':');
}
