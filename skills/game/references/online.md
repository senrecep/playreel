# Playing together

Read this when two or more play at the same time. Start, prices and publishing: `cloudflare.md`.

`templates/cloudflare` has a hall (who is online, open rooms, invitations), rooms (password, seats, ready wait) and matches (rounds, goal, table).
`node test-rules.mjs` needs no install, `npm run check` plays on a real server.

| To do | Where |
|---|---|
| A new small game | A row in `src/games.ts`. `coins` is for rivals with a secret each, `lamps` for friends |
| Join, invite, draw | `client/online.ts`: `joinRoom`, `joinHall`. `client/smooth.ts` lets the others glide |
| Somebody to play with | `node friend.mjs http://127.0.0.1:8787 room1` |

## Five questions for each rule and each limit

What happens when a player...

1. **leaves and comes back?** A limit on the connection would be new each time. Here distance, messages and tries hang on the person or the room. A seat is kept for 15 s.
2. **hides the tab?** It gets its timers once a minute. The room goes on without it: 30 s after enough are ready the match begins.
3. **is the last to go, and the room sleeps?** The clock of the match stands, or who returns in the morning has won the night. All that counts is stored: a server restarts too.
4. **opens a second window?** The first one ends with "opened elsewhere".
5. **uses another browser?** That is another guest. Only an account changes it, so a second limit hangs on the address. Try that one with thirty honest people behind one address.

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
- **One person can use up the day of all.** The template stops floods, not a patient one. Before many play, let the hall keep a daily share for each person and address, and put a WAF rule in front: a call that the Worker refuses is already counted.

## Your own server

When: `cloudflare.md`, or your rules need more memory. `src/` moves as it is, but write `room.ts`, `hall.ts` and `worker.ts` anew: sockets, a small store and an alarm for each room.

## Not here

Scores (`cloudflare-publish.md`, Trust), chat, blocking or throwing somebody out. Names are held against a short English list: "Names and levels" in `accounts.md`. Blows rewound for a slow line: "Several players" in `combat.md`. Not tried: real lines, phones, many rooms at once.
