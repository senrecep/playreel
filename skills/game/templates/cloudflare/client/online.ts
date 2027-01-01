// Runs in the page. Keeps one connection to a room or to the hall and comes back by itself after a lost line.
// Load the save once before: that call gives the browser its cookie.
import type { Open } from '../src/hall.ts';
import type { Setup } from '../src/lobby.ts';
import type { seenBy } from '../src/match.ts';
import { RULES } from '../src/rules.ts';

/** Trying again would not help. Show a sentence and a button. Never change this one: old pages must understand it. */
type End = { t: 'end'; why: 'new version' | 'opened elsewhere' | 'full' | 'begun' | 'too many tries' | 'no name' | 'too many messages' | 'not a message' };
type Place = [seat: number, x: number, y: number];
/** `at`, `now`, `begins` and `until` are times by the clock of the room: count down from `until - now`. */
export type Message =
  | { t: 'word' } // the password is wanted, or it was wrong: answer with word()
  | { t: 'welcome'; seat: number; x: number; y: number; others: Place[] }
  | { t: 'moves'; at: number; moves: Place[] } // your own seat is in it too
  | { t: 'back'; x: number; y: number } // the room refused the move: go back here
  | { t: 'left'; seat: number }
  | Setup & { t: 'room'; now: number; locked: boolean; host: number; ready: number[]; begins: number; people: [seat: number, name: string][]; match: ReturnType<typeof seenBy> | null }
  | End;
export type HallMessage =
  | { t: 'you'; id: string }
  | { t: 'hall'; online: number; people: { id: string; name: string }[]; rooms: (Open & { code: string })[] }
  | { t: 'call'; from: string; code: string } // an invitation: joinRoom(code) needs no password
  | { t: 'called'; to: string; ok: boolean }
  | End;
interface On<M> { message: (m: M) => void; lost: () => void }

const SEND_MS = 100;   // half as many cost half, and smooth.ts draws what is between

function line<M>(path: string, name: string, on: On<M | End>) {
  let ws: WebSocket, tries = 0, heard = 0, beaten = 0, again: ReturnType<typeof setTimeout>;
  const open = () => {
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/${path}?v=${RULES.protocol}&name=${encodeURIComponent(name)}`);
    heard = Date.now();
    ws.onmessage = ({ data }) => {
      heard = Date.now();
      tries = 0;
      if (data === 'pong') return;
      const m: M | End = JSON.parse(data);
      if ((m as End).t === 'end') leave();
      on.message(m);
    };
    ws.onclose = lost;
  };
  const lost = () => {
    ws.onclose = ws.onmessage = null;
    ws.close();
    on.lost();
 // Longer each time and never the same for everybody, or all players return in the same second.
    heard = Infinity;
    again = setTimeout(open, Math.min(15_000, 500 * 2 ** tries++) * (0.5 + Math.random() / 2));
  };
  const beat = setInterval(() => {
    const now = Date.now(), late = now - beaten > 15_000;   // a hidden tab gets its timers once a minute: then the silence is ours
    beaten = now;
    if (!late && now - heard > 25_000) lost();   // no close event comes when a phone changes its network
    else if (ws.readyState === 1) ws.send('ping');
  }, 10_000);
  const leave = () => { clearInterval(beat); clearTimeout(again); ws.onclose = null; ws.close(); };
  beaten = Date.now();
  open();
  return { send(m: unknown) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, leave };
}

export function joinRoom(code: string, on: On<Message>, name = '') {
  const { send, leave } = line<Message>(`room/${code}`, name, on);
  let sent = 0, next: { x: number; y: number }, timer: ReturnType<typeof setTimeout> | undefined;
  const go = () => { timer = undefined; sent = Date.now(); send(next); };
  return {
    /** Call it in every picture while the player moves. It sends the last place ten times a second. */
    move(x: number, y: number) { next = { x, y }; timer ??= setTimeout(go, Math.max(0, sent + SEND_MS - Date.now())); },
    word(word: string) { send({ t: 'word', word }); },
    ready(yes: boolean) { send({ t: 'ready', on: yes }); },
    /** Only the host, and not during a match. `word`: a new password, or null for none. */
    set(setup: Setup, word?: string | null) { send({ t: 'set', ...setup, word }); },
    /** A wish that `act` in games.ts understands. */
    act(what: unknown) { send({ t: 'act', what }); },
    leave() { clearTimeout(timer); leave(); },
  };
}

export function joinHall(name: string, on: On<HallMessage>) {
  const { send, leave } = line<HallMessage>('hall', name, on);
  /** Ask somebody of the list into the room you are in. */
  return { call(id: string, code: string) { send({ to: id, code }); }, leave };
}
