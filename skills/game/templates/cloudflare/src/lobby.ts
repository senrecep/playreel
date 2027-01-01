// Before a match: who may come in, when it begins.
import { GAMES, type GameId } from './games.ts';
import { isOurs, isRude } from './names.ts';
import { RULES } from './rules.ts';

/** `listed`: shown in the hall. `late`: strangers may come after the start. */
export interface Setup { title: string; seats: number; game: GameId; listed: boolean; late: boolean }
/** Its row in the hall. */
export type Open = Pick<Setup, 'title' | 'game' | 'seats'> & { people: number; locked: boolean; open: boolean };
/** `from`: the address of the host, hashed. Only the hall knows it. */
export type Row = Open & { from?: string };
export const FIRST: Setup = { title: '', seats: RULES.players, game: 'coins', listed: false, late: true };

/** A word of two alphabets looks like another word, a pile of marks runs over its neighbours, and some letters are not seen at all. */
const FALSE = /(?=[\p{L}\p{M}]*\p{Script=Latin})[\p{L}\p{M}]*[\p{Script=Cyrillic}\p{Script=Greek}]|\p{M}{4}|\p{DI}/u;
/** Titles. It stops code, turned writing and rude words. */
export const readText = (v: unknown) => typeof v === 'string' && /^[\p{L}\p{M}\p{N} .,!?'-]{0,28}$/u.test(v) && !FALSE.test(v) && !isRude(v) ? v.trim() : null;
/** Any one alphabet: the name of a guest need not be the only one. Empty: no name, or one that others need not read. */
export function readPlayer(v: string | null): string {
  const name = readText(v?.normalize('NFKC').trim().replace(/ +/g, ' ').replaceAll('’', "'")) ?? '';
  return /[\p{L}\p{N}]/u.test(name) && !isOurs(name) ? name : '';
}

export function readSetup(v: any): Setup | null {
  const title = readText(v.title), { seats, game, listed, late } = v;
  return title !== null && Number.isInteger(seats) && seats >= 1 && seats <= RULES.players && typeof game === 'string' && Object.hasOwn(GAMES, game)
    && typeof listed === 'boolean' && typeof late === 'boolean' ? { title, seats, game: game as GameId, listed, late } : null;
}

/** What the hall shows. The second room of one address comes after the first of all others, or one guest with fifty rooms fills the list. */
export function shownOf<R extends Row>(rooms: R[], most: number): Omit<R, 'from'>[] {
  const count: Record<string, number> = {}, open = (a: Row, b: Row) => Number(b.open) - Number(a.open);
  return rooms.sort((a, b) => open(a, b) || b.people - a.people).map(({ from = '', ...row }) => ({ row, nth: count[from] = (count[from] ?? 0) + 1 }))
    .sort((a, b) => open(a.row, b.row) || a.nth - b.nth).slice(0, most).map(({ row }) => row);
}

/** Never the word: people use the same one elsewhere. */
export interface Lock { salt: string; hash: string }
export const isWord = (v: unknown): v is string => typeof v === 'string' && v.length >= 4 && v.length <= 32;
/** A minute: of one person, of one address, and of all strangers, because a new cookie is a new person. */
export const TRIES = { own: 5, home: 10, all: 20 };
/** So many may stand at the door. */
export const DOOR = { home: 10, all: 30 };
/** Who has to go when one more comes to the door: his own other line, and in a crowd who has waited longest, first of his own address. So nobody holds the door shut by standing in it. */
export function whoGoes<W extends { player: string; address?: string; at: number }>(door: W[], me: W): W[] {
  const own = door.filter((w) => w.player === me.player), rest = door.filter((w) => w.player !== me.player).sort((a, b) => a.at - b.at), home = rest.filter((w) => w.address === me.address);
  return [...own, ...(home.length >= DOOR.home ? home : rest.length >= DOOR.all ? rest : []).slice(0, 1)];
}

// toHex() is not in Node 24 and not in the types of a page.
const hex = (bytes: Uint8Array) => [...bytes].map((n) => n.toString(16).padStart(2, '0')).join('');
export async function lockOf(word: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))): Promise<Lock> {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(word), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 20_000 }, key, 256);
  return { salt, hash: hex(new Uint8Array(bits)) };
}
export const opens = async (lock: Lock, word: unknown) => isWord(word) && (await lockOf(word, lock.salt)).hash === lock.hash;

/** All are ready: in 3 s. Enough are: in 30 s, so that one who went for tea holds up nobody. */
export interface Start { at: number; all: boolean }
export function startOf(old: Start | null, ready: number[], here: number[], least: number, now: number): Start | null {
  if (!ready.length || ready.length < least) return null;
  const all = ready.length === here.length;
  return old?.all === all ? old : { at: now + (all ? 3000 : 30_000), all };
}
