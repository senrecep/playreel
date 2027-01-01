// A friend who plays in your room by the same rules, cheaper than a second window.
// Run: npm run dev, then node friend.mjs http://127.0.0.1:8787 room1
import { joinRoom } from './client/online.ts';
import { LAMPS } from './src/games.ts';
import { RULES } from './src/rules.ts';

const Plain = WebSocket, cookies = new Map();   // Node keeps none, so the name in the address finds the right one

export async function friend(base, code, name = 'Friend', word) {
  const cookie = (await fetch(`${base}/api/save`)).headers.get('set-cookie').split(';')[0], f = { cookie, seat: 0, at: null, room: null };
  cookies.set(name, cookie);
  globalThis.location = { origin: base };
  globalThis.WebSocket = class extends Plain { constructor(url, init) { super(url, init ?? { headers: { origin: base, cookie: cookies.get(new URL(url).searchParams.get('name')) } }); } };
  const far = (p) => Math.hypot(p.x - f.at.x, p.y - f.at.y);
  const goal = ({ phase, seats, you }) => {
    if (phase !== 'round' || !seats.includes(f.seat)) return;
    return you.coins ? you.coins.filter((c) => !c.by).sort((a, b) => far(a) - far(b))[0] : Object.entries(LAMPS).map(([key, p]) => ({ ...p, key })).find(({ key }) => !you[key]);
  };
  const line = joinRoom(code, {
    lost() { f.room = null; },
    message(m) {
      if (m.t === 'word') line.word(word);
      if (m.t === 'welcome') f.seat = m.seat;
      if (m.t === 'welcome' || m.t === 'back') f.at = { x: m.x, y: m.y };
      if (m.t === 'room') { f.room = m; if (!m.ready.includes(f.seat) && !['round', 'break'].includes(m.match?.phase)) line.ready(true); }
      if (m.t === 'end') clearInterval(walk);
    },
  }, name);
  const walk = setInterval(() => {
    const to = f.room?.match && goal(f.room.match);
    if (!to) return;
    const part = Math.min(1, (RULES.speed * 0.1) / far(to));
    if (far(to) > 0.5) { f.at = { x: f.at.x + (to.x - f.at.x) * part, y: f.at.y + (to.y - f.at.y) * part }; line.move(f.at.x, f.at.y); }
    else if (to.key) line.act({ key: to.key, value: true });
  }, 110);
  return Object.assign(f, line, { leave() { clearInterval(walk); line.leave(); } });
}

if (import.meta.main) await friend(...process.argv.slice(2));
