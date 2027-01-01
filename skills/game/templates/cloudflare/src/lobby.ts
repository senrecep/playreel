// Before a match: what a room is called, who may come in, when it begins.
import { GAMES, type GameId } from './games.ts';
import { RULES } from './rules.ts';

/** `listed`: in the hall, else only for who has the code. `late`: strangers may come after the start. */
export interface Setup { title: string; seats: number; game: GameId; listed: boolean; late: boolean }
export const FIRST: Setup = { title: '', seats: RULES.players, game: 'coins', listed: false, late: true };

/** Names and titles. It stops code and turned writing, not rude words: that list is yours. */
export const readText = (v: unknown) => typeof v === 'string' && /^[\p{L}\p{M}\p{N} .,!?'-]{0,28}$/u.test(v) ? v.trim() : null;

export function readSetup(v: any): Setup | null {
  const title = readText(v.title), { seats, game, listed, late } = v;
  return title !== null && Number.isInteger(seats) && seats >= 1 && seats <= RULES.players && typeof game === 'string' && Object.hasOwn(GAMES, game)
    && typeof listed === 'boolean' && typeof late === 'boolean' ? { title, seats, game: game as GameId, listed, late } : null;
}

/** Never the word: people use the same one elsewhere. */
export interface Lock { salt: string; hash: string }
export const isWord = (v: unknown): v is string => typeof v === 'string' && v.length >= 4 && v.length <= 32;
/** Words in a minute: of one person, and of all strangers, for who comes with a new cookie each time. */
export const TRIES = { own: 5, all: 20 };

export async function lockOf(word: string, salt = crypto.getRandomValues(new Uint8Array(16)).toHex()): Promise<Lock> {
  const text = new TextEncoder(), key = await crypto.subtle.importKey('raw', text.encode(word), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(salt), iterations: 20_000 }, key, 256);
  return { salt, hash: new Uint8Array(bits).toHex() };
}
export const opens = async (lock: Lock, word: unknown) => isWord(word) && (await lockOf(word, lock.salt)).hash === lock.hash;

/** All are ready: in 3 s. Enough are ready: in 30 s, so that one who went for tea holds up nobody. */
export interface Start { at: number; all: boolean }
export function startOf(old: Start | null, ready: number[], here: number[], least: number, now: number): Start | null {
  if (!ready.length || ready.length < least) return null;
  const all = ready.length === here.length;
  return old?.all === all ? old : { at: now + (all ? 3000 : 30_000), all };
}
