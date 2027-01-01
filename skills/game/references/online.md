# Playing together

Read this when two or more play at the same time. Start, prices and publishing: `cloudflare.md`.

`templates/cloudflare` has a hall (who is online, open rooms, invitations), rooms with password, seats and ready wait, and matches with rounds, goal and table.
`node test-rules.mjs` needs no install, `npm run check` plays on a real server.

| To do | Where |
|---|---|
| A new small game | A row in `src/games.ts`. `coins` is for rivals with a secret each, `lamps` for friends |
| Join, invite, draw | `client/online.ts`: `joinRoom`, `joinHall`. `client/smooth.ts` glides: on the made-up bad line of the test 1.5 steps in one picture at most, instead of 18 |
| Somebody to play with | `node friend.mjs http://127.0.0.1:8787 room1` |

## Five questions for each rule and each limit

What happens when a player...

1. **leaves and comes back?** A limit on the connection is new each time. Here distance, messages and tries hang on the person or the room. A seat is kept for 15 s.
2. **hides the tab?** It gets its timers once a minute. The room must go on without it: 30 s after enough are ready the match begins.
3. **is the last to go, and the room sleeps?** The clock of the match stands, or who returns in the morning has won the night. All that counts is stored, for the server restarts too.
4. **opens a second window?** The first one ends with "opened elsewhere".
5. **uses another browser?** That is another guest here. Only an account changes it, so a second limit hangs on the address. Try it with thirty honest people behind one address too.

## Who knows what

- The room sends each player only `see()` of the game. What is hidden only in the picture is read in the browser. Points that move during a round tell a secret too.
- The room decides hits, points and time. Ask of each message: what if it is false, or never comes?
- Both sides import the same walls (`canMove`). If the page has walls from models, let a test ask both at random points.
- Big land does not fit: a room has 128 MB. Measure your rules before you plan to run them there. In one game the ground took 223 MB, and a table with a height every 3 m took 4.4 MB and gave 96 percent of the same answers.

## Friends in one world

Do not write the rules twice. Each browser runs the game for one, and `client/coop.ts` writes the shared part over it after every step: lamps, doors, weather.
A part that the room does not know must be `closed`, or the world splits in two without an error. So two people with different switches in the address may not meet either: the invitation carries them.
`trusts` lets the page say where it is. Never use it against rivals.

## Staying free

- Nothing ticks: a round ends by an alarm. Moves go out ten times a second and are sent on in bundles.
- By the limits there, requests end first when three or more play: 20 messages are one request. Each stored row, alarm and call to another object counts as well.
- **One person can use up the day of all.** The template stops floods, not a patient one. Before many play, let the hall keep a share of the day for each person and address, and put a WAF rule in front: a call that the Worker refuses is already counted.
- The hall is awake for a second after each change.

## Your own server

Take it when rooms tick all day, need more memory, or the free day is too short. `src/` moves as it is, without `room.ts`, `hall.ts` and `worker.ts`: these need sockets with an attachment, a small store and an alarm for each room.

## Not here

Scores (`cloudflare-publish.md`, Trust), chat, blocking somebody, rude names, shots rewound for a slow line. Not tried: real lines, phones, many rooms at once.
