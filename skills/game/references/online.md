# Playing together

Read this when two or more play at the same time. Start, prices and publishing: `cloudflare.md`.

`templates/cloudflare` has a hall (who is online, open rooms, invitations), rooms (password, seats, ready wait) and matches (rounds, goal, table).
`node test-rules.mjs` needs no install, `npm run check` plays on a real server.
**There is no screen for any of it:** the lobby, the list of rooms and the table are messages, and you draw them. The bare page below shows how.

| To do | Where |
|---|---|
| A new small game | A row in `src/games.ts`. `coins` is for rivals with a secret each, `lamps` for friends |
| Join, invite, draw | `client/online.ts`: `joinRoom`, `joinHall`. `client/smooth.ts` lets the others glide |
| Somebody to play with | `node friend.mjs http://127.0.0.1:8787 room1`. It knows `coins` and `lamps`. For a game of your own, say in its `goal()` where to go |

## A page to start from

It joins, asks for the password, draws all players, says ready, counts down and shows the table. Save it as `src/net.ts`, load it from a page of its own, and start both as in "Start from the template" in `cloudflare.md`.

```ts
import { joinRoom, type Message } from '../server/client/online.ts';
import { createOther } from '../server/client/smooth.ts';
import { RULES } from '../server/src/rules.ts';

const add = <K extends keyof HTMLElementTagNameMap>(tag: K) => document.body.appendChild(document.createElement(tag)), now = () => performance.now();
const brush = add('canvas').getContext('2d')!, text = add('pre'), ready = add('button');
const me = { ...RULES.start }, keys = new Set<string>(), others = new Map<number, ReturnType<typeof createOther>>();
let seat = 0, ahead = 0, room: Extract<Message, { t: 'room' }> | null = null, last = now();

await fetch('/api/save');   // it gives the cookie, without which no room opens
const line = joinRoom('room1', {   // a-z and 0-9, 4 to 20 of them
  lost() { room = null; text.textContent = 'The line is lost. It comes back by itself.'; },
  message(m) {
    if (m.t === 'word') line.word(prompt('The password of this room') ?? '');
    if (m.t === 'welcome') { seat = m.seat; others.clear(); for (const [s, x, y] of m.others) others.set(s, createOther({ x, y })); }
    if (m.t === 'welcome' || m.t === 'back') Object.assign(me, { x: m.x, y: m.y });
    if (m.t === 'moves') for (const [s, x, y] of m.moves) if (s !== seat) {
      if (!others.has(s)) others.set(s, createOther({ x, y }));
      others.get(s)!.hear(m.at, { x, y }, now());
    }
    if (m.t === 'left') others.delete(m.seat);
    if (m.t === 'room') { room = m; ahead = m.now - now(); }   // its clock against ours
    if (m.t === 'end') { room = null; text.textContent = `The room says: ${m.why}`; }
  },
}, 'Ann');

ready.textContent = 'Ready';
ready.onclick = () => line.ready(!room?.ready.includes(seat));
onkeydown = (e) => keys.add(e.code);
onkeyup = (e) => keys.delete(e.code);
requestAnimationFrame(function draw() {
  requestAnimationFrame(draw);
  const way = RULES.speed * Math.min(0.1, (now() - last) / 1000), left = (at: number) => Math.max(0, Math.ceil((at - ahead - now()) / 1000));
  last = now();
  if (!room) return;
  me.x += way * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')));   // in a game sim.ts moves him
  line.move(me.x, me.y);
  brush.clearRect(0, 0, 300, 150);
  for (const { x, y } of [me, ...[...others.values()].map((o) => o.place(last))]) brush.fillRect((x - 35) * 10, (y - 42) * 10, 8, 8);
  const { match, begins, people } = room, name = (s: number) => people.find(([p]) => p === s)?.[1] || `player ${s}`;
  ready.hidden = !!match && match.phase !== 'result';
  text.textContent = [
    match ? `${match.phase} ${match.round} of ${match.rounds}, ${left(match.until)} s` : begins ? `begins in ${left(begins)} s` : `${room.ready.length} of ${people.length} are ready`,
    ...(match ? match.table.map(([s, points]) => `${name(s)}: ${points}`) : people.map(([s]) => name(s))),
  ].join('\n');
});
```

- What the players see of the game is `room.match.you`: with `coins` the coins and your own wish. This page does not draw it.
- **The host** (`room.host === seat`) chooses, always with all five fields: `line.set({ title, seats, listed, late, game: 'lamps' }, 'sesame')`. Never pass the whole `room`: a message above 300 characters throws the player out.
- **The hall:** `joinHall(name, ...)` hears the open `rooms`, each with its `code`, and the `people`. `call(id, code)` asks one of them in, who hears `call` and joins with that code. The list has 50 rooms, and the second one of an address stands behind the first of all others.
- **A name** has one alphabet, any, and up to 28 characters. Rude ones, and those that speak for the game (`Admin`), count as none: the hall then ends the line with `no name`, and in a room the name is empty.
- **The starter around it:** the room holds places, points and time, so keep them out of the saved round. Its pause menu stops only your own picture, and `advance()` and a replay do not move the room. The starter joined to a room was not built here.

## Five questions for each rule and each limit

What happens when a player...

1. **leaves and comes back?** A limit on the connection would be new each time. Here distance, messages and tries hang on the person or the room. A seat is kept for 15 s.
2. **hides the tab?** It gets its timers once a minute. The room goes on without it: 30 s after enough are ready the match begins.
3. **is the last to go, and the room sleeps?** The clock of the match stands, or who returns in the morning has won the night. All that counts is stored: a server restarts too.
4. **opens a second window?** The first one ends with "opened elsewhere".
5. **uses another browser?** That is another guest. Only an account changes it, so a second limit hangs on the address, smaller than the one that all share. Try that one with thirty honest people behind one address.

## Who knows what

- The room sends each player only `see()` of the game. What only the picture hides can be read in the browser. Points that move during a round tell a secret too.
- Never draw a secret from the seed that also placed what all may see: a computer tries all 2^32 seeds. The room asks `crypto` each time.
- The room decides hits, points and time. Ask of each message: what if it is false, or never comes, or comes with all of the last 20 s at once?
- Both sides import the same walls (`canMove`). If the page has walls from models, let a test ask both at random points.
- A room has 128 MB. Measure your rules before you plan to run them there. In one game the ground took 223 MB, and a table with a height every 3 m took 4.4 MB and gave 96 percent of the same answers.

## Friends in one world

Do not write the rules twice. Each browser runs the game for one, and after every step `client/coop.ts` writes the shared part over it: lamps, doors, weather.
What the room does not know must be `closed`, or the world splits in two without an error. So friends need the same switches in the address: let the invitation carry them.
`trusts` lets the page say where it is. Never use it for rivals.

## Staying free

- Nothing ticks: a round ends by an alarm. Moves go out ten times a second and are passed on in bundles.
- With three or more in a room the daily requests end first (20 messages count as one). Each stored row, alarm and call to another object counts too.
- **One person can use up the day of all.** The template stops floods, not a patient one. Two addresses can use up the wrong words of a minute at a locked room: who was in before or is asked in still gets in. Before many play, let the hall keep a daily share for each person and address, and put a WAF rule in front: a call that the Worker refuses is already counted.

## Your own server

When: `cloudflare.md`, or your rules need more memory. `src/` moves as it is, but write `room.ts`, `hall.ts` and `worker.ts` anew: sockets, a small store and an alarm for each room.

## Not here

Scores (`cloudflare-publish.md`, Trust), chat, blocking or throwing somebody out: a password that is set later does not shut out who was in the room before.
Names are held against a short English list: "Names and levels" in `accounts.md`. Two guests may have the same one, and an invitation shows nothing else: anybody can call himself like a friend. Blows rewound for a slow line: "Several players" in `combat.md`. Not tried: real lines, phones, many rooms at once.

## What was run

2027-01-01, Linux, wrangler 4.177.0: `npm run check` with Node 24 and 26, `node test-rules.mjs` with Node 22 too. The page above in headless Chromium through Vite, with `friend.mjs`: ready, countdown, one round, the table.
