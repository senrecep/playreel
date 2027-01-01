# Publish on Cloudflare and grow

Use this when the person has no server and wants a link, saves on every device, scores or rooms to play together.
Start with the first row of the table that is true today. Each later part is added to the same Worker, so nothing is thrown away.

Limits, prices and product status were read in the Cloudflare docs on 2026-12-24. They change: open the page of a product
before you promise a number. An address on developers.cloudflare.com with /index.md at its end gives plain text.

## What does the game need?

| The game needs | Use | Why this one | Not yet when |
|---|---|---|---|
| Only a link to play | Workers static assets | Requests for files are free and without a limit | A claude.ai artifact or itch.io is enough. See `ship.md` |
| Saves in the browser | Nothing. `localStorage` | Works offline and costs nothing | |
| Saves on every device, accounts | D1 | SQL, and the state of an earlier minute can be brought back | Nobody has asked to go on playing on another device |
| Scores | D1, and a Worker that plays the round again | A score sent by the page can be any number | Everybody plays alone. Show the own record |
| Feedback | A form, D1, Turnstile | One table you can read and sort | You know the players. Let them write to you |
| Play statistics | Workers Analytics Engine | Made for many small events. D1 would count each one as a written row | Fewer than about 100 players. Watch five of them instead |
| Playing together | One Durable Object per room | One place holds the truth and all connections | The game is not fun alone, or taking turns by link would do |
| Player pictures or levels | R2 | Files of any size, no charge for downloads | Levels are short text. Keep them in D1 |
| An admin page | Access in front of it | Login at the door, before your code runs | You can run one SQL command yourself |
| Protection from bots | Turnstile on forms, rate limits on the API | Both are free to start | There is no form and no API |

## Four stages

| Stage | You add | Free until | Then it costs | Measure before you pay |
|---|---|---|---|---|
| 1. Alone | The built game as static files | No limit on requests for files | Nothing | Size of the first download, seconds until play |
| 2. Small API | One Worker and D1: saves, scores, feedback | 100,000 Worker requests a day and 10 ms of processor time for each. D1: 100,000 written rows a day, 5 GB | Workers Paid, 5 USD a month for the account | Requests and written rows per player and hour |
| 3. Rooms | One Durable Object per room | 100,000 requests and 13,000 GB-s a day | The same 5 USD, then by use | Messages a second per player, hours in which rooms are awake |
| 4. Many players | A smaller send area, more rooms, a daily share for each person | Not free any more | Time awake and messages | Cost per 1,000 player hours, players per room at the slowest step |

- When a free limit is reached the API stops until 00:00 UTC. Files that do not run the Worker still load. So the game must stay playable
  without the API, with its save in the browser.
- On the paid plan set a spending limit and an e-mail alert for Workers and for Durable Objects. They are separate settings.
- Move to the next stage because players ask for it, not because it is there.

## Start from the template

`templates/cloudflare` is a small tested server: the built game as files, a guest save in D1 and rooms. Put it next to the game:

```
cp -R "<this skill>/templates/cloudflare/." server
cd server && npm install && npm run check
```

It holds saves, rooms with a lobby and matches, and a hall with open rooms and invitations: `online.md`. Accounts and feedback stay shut until you give them their keys: `accounts.md`.
Scores and statistics are for you to add when the table above says so.

`check` starts the server on this computer, without an account, and plays against it. Then `npm run build` in the game,
`npm run dev` in `server`, and open `http://127.0.0.1:8787`.

**While you work on the game** Vite serves the page, and Vite has no `/api`: it answers with the HTML of the page, and no room opens. Hand those calls on in `vite.config.ts`, beside `plugins`:

```ts
server: { proxy: { '/api': { target: 'http://127.0.0.1:8787', ws: true } } },
```

Leave `npm run dev` running in `server` too (it wants one build in `dist` first). `npm run dev` and `npm run play` of the game then reach it, with `window.__GAME__`, which the build on port 8787 does not have.

| File | Holds |
|---|---|
| `src/rules.ts` | Speed, world size, what a valid save is. The page and the server read the same file |
| `src/worker.ts` | Who is asking, saves, the door to a room |
| `src/games.ts` | The small games a room can play. **Change this first**, and `goal()` in `friend.mjs` with it |
| `src/match.ts`, `src/lobby.ts`, `src/limits.ts` | Rounds and table, password and ready wait, limits of a person. Plain Node |
| `src/room.ts`, `src/hall.ts` | One room: who is where, which move is allowed, sleep and clean-up. One hall for all: who is online, open rooms, invitations |
| `client/online.ts`, `client/smooth.ts`, `client/coop.ts` | For the page: joins and comes back after a lost line, draws what is between two messages, friends in one world |
| `friend.mjs` | A friend from Node who plays in your room |
| `src/account.ts`, `src/feedback.ts`, `client/account.ts` | Signing in, the save that goes along, a form that sends |
| `src/names.ts`, `src/card.ts` | Rude and false names. Points that a guest keeps and the server signed |
| `migrations/` | The tables. Add a new file for each change and never edit one that was published |
| `wrangler.jsonc` | Name, database, room, rate limit, domain |

For a build with separate files (`npm run release`, see `ship.md`) set `assets.directory` to `../dist-release`.

For stage 1 keep only `name`, `compatibility_date` and `assets` in `wrangler.jsonc` and drop the rest. A Worker without `main` serves files.

Saves from the page:

```ts
const { who, rev, data } = await (await fetch('/api/save')).json();        // the first call also makes the guest. `who`: the account, if one is signed in
const r = await fetch('/api/save', { method: 'PUT', body: JSON.stringify({ who, rev, data: { level: 3, coins: 7 } }) });
// 200 gives the next rev. 409 gives the save of the other device: ask the player which one to keep. 401: signed in or out since, load again.
```

With accounts, `follow()` of `client/account.ts` takes the place of these lines: `accounts.md`.

Keep the save in the browser as well and send it when a level ends or once a minute, not with every coin.

How to publish, and the traps with files, trust, data and people: `cloudflare-publish.md`. Read it before you write a table or a room of your own.

## Decisions and their reasons

- **Workers static assets, not Pages.** Cloudflare itself sends new projects to Workers. API, rooms and files live in one project.
- **D1 for accounts and saves.** One row per player. A database holds 500 MB on the free plan and 10 GB on the paid one. Not KV: it may show an old
  value for a while after a write and allows 1,000 writes a day for free.
- **Guest first.** The first call sets a random secret in a cookie that scripts cannot read, and D1 keeps only its hash. An account comes
  later with a row of its own, and the page sends the save of this browser there, so nobody loses one by signing up.
- **Codes by e-mail or passkeys, no passwords.** You then have no passwords to lose. Keep a code hashed, valid for 10 minutes, for one use and five tries.
  Cloudflare Email Sending is in beta, needs a domain on Cloudflare, and writes to strangers only on Workers Paid (3,000 mails a month
  included, then 0.35 USD per 1,000).
- **One Durable Object per room or world, never one for all.** An object works on one thing at a time, and about 1,000 requests a second is its soft limit.
  It starts near the first player who joins and stays there, so open rooms per region.
- **The room decides.** A client asks to move and the room checks the distance against its own clock. Damage works the same way: the client says "I shot
  there", the room checks reload time, range and walls, and takes the health away.
- **WebSockets with hibernation** (`ctx.acceptWebSocket`). The room sleeps while nobody sends anything and the connections stay open.
- **Statistics: Analytics Engine.** 100,000 points a day are free, data stays three months, and it is not billed yet. Send no names and no e-mail addresses.
  Run every query once on the real data after the release: it refused `if(x, 60, y)` with whole and broken numbers mixed, which a local ClickHouse took. Write `60.0`.
- **R2 for large files.** One static file may have 25 MiB. Larger ones, and everything players upload, go to R2 behind your own domain: the first 10 GB
  are free, then 0.0185 USD per GB and month for new accounts from 2027 on. The `r2.dev` address is not meant for real use.
- **Bots.** Turnstile on the feedback form and the account form; the server must check the token, which is valid once and for five minutes.
  The free plan has one WAF rate limiting rule per domain, counted per address over 10 s: put it on `/api/`. The template also limits calls in
  the Worker. Both are approximate and counted per location, so they stop floods and do not count money.
- **Access for the admin page.** It is free for up to 50 users. Let your Worker check the `Cf-Access-Jwt-Assertion` header too.

| Also there | Yes | No |
|---|---|---|
| Queues | Work that may finish later: mails, a check of uploaded levels | Moves, or anything a player waits for |
| KV | Settings read often and changed rarely, such as the message of the day | Saves, scores, coins |
| Containers | A server that already exists as a Docker image, or a Godot or Unity server. Workers Paid only | The rules are TypeScript: the room can run them |
| Realtime | Voice chat. The first 1,000 GB a month are free | Positions of players: a WebSocket does that |

## What a room costs

A fixed tick is needed when something moves without the players: enemies, balls, projectiles. Step the same `sim.ts` 20 times a second
in the room and send the state 10 to 20 times. For blows between players make three steps of 1/60 s each time: "Several players" in `combat.md`. But **a room with a running timer never sleeps**, and time awake is what costs.

The template has no such tick. It collects moves, starts a 50 ms timer only when there is one to send, and ends a round by an alarm. When you add enemies,
start the interval with the first player and stop it when the last one leaves or everybody has been idle for a minute.

These numbers are calculated from the price page, not from a bill:

| | Free, per day | In the 5 USD, per month | After that |
|---|---|---|---|
| Rooms that tick | 28 room hours | 868 room hours | 5.76 USD per 1,000 room hours |
| Messages in, 10 a second per player | 55 player hours | 555 player hours | 0.27 USD per 1,000 player hours |

20 incoming messages count as one request, and outgoing ones are free. The price page does not say
if the free plan counts them the same way; the table assumes it. Stored positions count as written rows: the template stores one every 5 s and when a player leaves, not with every step.

## How the parts connect

```
                         your domain
 browser ── page, code, models ──────────> static assets    free, the Worker does not run
    │
    ├───── /api/save, /api/score ─> Worker ──> D1            accounts, saves, scores
    │                                 ├──────> Analytics Engine   events
    │                                 └──────> R2            large files, uploads
    │
    └═════ WebSocket ═════════════> Worker ══> Durable Object, one per room
                                                 holds the truth, stores the result
 you ───── /admin ──> Access (login) ─────> Worker ──> D1
```

## Your own server instead

A home server or a rented one is better when it already runs and has time to spare, when many rooms tick all day, or when the server is
a Godot, Unity or other program that needs UDP, much memory or a fixed price.

Do not open a port. Cloudflare Tunnel (`cloudflared`) runs on the server and connects outwards: in the dashboard under Networking, Tunnels, create one,
run the shown command **on the server**, and point a hostname to the port of your program. WebSockets go through. UDP from players does not: that
needs an open port or a paid product. You then care for updates, backups and power cuts yourself. The files of the game can stay on Workers.
The template is not for this case: its rooms and its database are Cloudflare's. `rules.ts` moves with you.

## What was run

- **Run** on 2026-12-24, on Linux with Node 26 and wrangler 4.177.0, on one computer without an account: everything `npm run check` prints, the same page in headless
  Chromium with two players, a room that fell asleep after 14 quiet seconds and kept its place, the same room with an interval that did not
  sleep, a score played again in the Worker, and `deploy --dry-run` with and without the preview database.
- **Run again** on 2027-01-01, with what came since (the hall, passwords, small games, a server that falls, one account on two devices): `npm run check` with Node 24 and 26, and a page in Chromium through the proxy of Vite.
- **Seen in one published game,** served as files with a small Worker for statistics: the upload without a key, going back to the last version by one API call,
  and rows in Analytics Engine about a minute after they were sent.
- **Only read:** prices and limits, everything in `cloudflare-publish.md` after the dry run with this template, own domain, `wrangler rollback`, Tunnel, Access, WAF, Turnstile, Email Sending, R2,
  Queues, KV, Containers and Realtime. Passkeys, mail codes and feedback ran on one computer, with test keys: `accounts.md`. No load test was made.
