// Runs in the page. Keeps one connection to a room or to the hall and comes back by itself after a lost line.
// Load the save once before: that call gives the browser its cookie.
import type { Open, Setup } from '../src/lobby.ts';
import type { seenBy } from '../src/match.ts';
import { RULES } from '../src/rules.ts';

/** Trying again would not help. Show a sentence and a button. Never change it: old pages must understand it. */
type End = { t: 'end'; why: 'new version' | 'opened elsewhere' | 'full' | 'begun' | 'too many tries' | 'no name' | 'too many messages' | 'not a message' };
type Place = [seat: number, x: number, y: number];
/** All times are by the clock of the room: count down from `until - now`. */
export type Message =
  | { t: 'word' } // the password is wanted, or was wrong: answer with word()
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

const SEND_MS = 100;

function line<M>(path: string, name: string, on: On<M | End>) {
  const Socket = WebSocket;   // friend.mjs lends it one with a cookie
  let ws: WebSocket, tries = 0, heard = 0, beaten = 0, again: ReturnType<typeof setTimeout>;
  const open = () => {
    ws = new Socket(`${location.origin.replace(/^http/, 'ws')}/api/${path}?v=${RULES.protocol}&name=${encodeURIComponent(name)}`);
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
    const now = Date.now(), late = now - beaten > 15_000;   // a hidden tab gets its timers once a minute: the silence is ours
    beaten = now;
    if (!late && now - heard > 25_000) lost();   // no close event comes when a phone changes its network
    else if (ws.readyState === 1) ws.send('ping');
  }, 10_000);
  const leave = () => { clearInterval(beat); clearTimeout(again); ws.onclose = null; ws.close(); };
  beaten = Date.now();
  open();
  /** False: there is no line, and nothing was sent. */
  const send = (m: unknown) => { const up = ws.readyState === 1; if (up) ws.send(JSON.stringify(m)); return up; };
  return { send, leave };
}

export function joinRoom(code: string, on: On<Message>, name = '') {
  let sent = 0, next: { x: number; y: number }, last: typeof next | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  // After these the room has him elsewhere than we said.
  const { send, leave } = line<Message>(`room/${code}`, name, {
    message(m) { if (m.t === 'back' || m.t === 'welcome') last = null; on.message(m); },
    lost() { last = null; on.lost(); },
  });
  const go = () => { timer = undefined; sent = Date.now(); last = send(next) ? next : null; };
  return {
    /** Call it in every picture. It sends ten times a second, and nothing while he stands still: each message keeps the room awake and is counted. */
    move(x: number, y: number) {
      if (!timer && x === last?.x && y === last.y) return;
      next = { x, y };
      timer ??= setTimeout(go, Math.max(0, sent + SEND_MS - Date.now()));
    },
    word(word: string) { send({ t: 'word', word }); },
    ready(yes: boolean) { send({ t: 'ready', on: yes }); },
    /** Only the host, and not during a match. `word`: a new password, or null for none. */
    set(setup: Setup, word?: string | null) { send({ t: 'set', ...setup, word }); },
    act(what: unknown) { send({ t: 'act', what }); },
    leave() { clearTimeout(timer); leave(); },
  };
}

export function joinHall(name: string, on: On<HallMessage>) {
  const { send, leave } = line<HallMessage>('hall', name, on);
  return { call(id: string, code: string) { send({ to: id, code }); }, leave };
}
