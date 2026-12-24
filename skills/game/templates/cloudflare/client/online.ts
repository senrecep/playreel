// Runs in the page. Keeps one connection to a room and comes back by itself after a lost line.
import { RULES } from '../src/rules.ts';

export type Message =
  | { t: 'welcome'; seat: number; x: number; y: number; others: [seat: number, x: number, y: number][] }
  | { t: 'moves'; moves: [seat: number, x: number, y: number][] }   // your own seat is in it too
  | { t: 'back'; x: number; y: number }                             // the room refused the move: go back here
  | { t: 'left'; seat: number }
  /** Trying again would not help. Show a sentence and a button. Never change this one: old pages must understand it. */
  | { t: 'end'; why: 'new version' | 'opened elsewhere' | 'full' | 'too many messages' | 'not a message' };

/** Load the save once before: that call gives the browser its cookie, and a room needs it. */
export function joinRoom(code: string, on: { message: (m: Message) => void; lost: () => void }) {
  let ws: WebSocket, tries = 0, heard = 0, again: ReturnType<typeof setTimeout>;
  const open = () => {
    ws = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/api/room/${code}?v=${RULES.protocol}`);
    heard = Date.now();
    ws.onmessage = ({ data }) => {
      heard = Date.now();
      tries = 0;
      if (data === 'pong') return;
      const m: Message = JSON.parse(data);
      if (m.t === 'end') leave();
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
    if (Date.now() - heard > 25_000) lost();   // no close event comes when a phone changes its network
    else if (ws.readyState === 1) ws.send('ping');
  }, 10_000);
  const leave = () => { clearInterval(beat); clearTimeout(again); ws.onclose = null; ws.close(); };
  open();
  return {
    /** Send about 15 a second while the player moves, and nothing while they stand still. */
    move(x: number, y: number) { if (ws.readyState === 1) ws.send(JSON.stringify({ x, y })); },
    leave,
  };
}
