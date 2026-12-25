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
| 4. Many players | Lobby, a smaller send area, more rooms | Not free any more | Time awake and messages | Cost per 1,000 player hours, players per room at the slowest step |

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

It holds saves and rooms. Scores, feedback and statistics are for you to add when the table above says so.

`check` starts the server on this computer, without an account, and plays against it. Then `npm run build` in the game,
`npm run dev` in `server`, and open `http://127.0.0.1:8787`.

| File | Holds |
|---|---|
| `src/rules.ts` | Speed, world size, what a valid save is. The page and the server read the same file. **Change this first** |
| `src/worker.ts` | Who is asking, saves, the door to a room |
| `src/room.ts` | One room: who is where, which move is allowed, sleep and clean-up |
| `client/online.ts` | For the page: joins a room and comes back after a lost line |
| `migrations/` | The tables. Add a new file for each change and never edit one that was published |
| `wrangler.jsonc` | Name, database, room, rate limit, domain |

For a build with separate files (`npm run release`, see `ship.md`) set `assets.directory` to `../dist-release`.

For stage 1 keep only `name`, `compatibility_date` and `assets` in `wrangler.jsonc` and drop the rest. A Worker without `main` serves files.

Saves from the page:

```ts
const { rev, data } = await (await fetch('/api/save')).json();        // the first call also makes the guest
const r = await fetch('/api/save', { method: 'PUT', body: JSON.stringify({ rev, data: { level: 3, coins: 7 } }) });
// 200 gives the next rev. 409 gives the save of the other device: ask the player which one to keep.
```

Keep the save in the browser as well and send it when a level ends or once a minute, not with every coin.

## Decisions and their reasons

- **Workers static assets, not Pages.** Cloudflare itself sends new projects to Workers. API, rooms and files live in one project.
- **D1 for accounts and saves.** One row per player. A database holds 500 MB on the free plan and 10 GB on the paid one. Not KV: it may show an old
  value for a while after a write and allows 1,000 writes a day for free.
- **Guest first.** The first call sets a random secret in a cookie that scripts cannot read, and D1 keeps only its hash. An account later
  ties an e-mail address or a passkey to the same row, so nobody loses a save by signing up.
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
in the room and send the state 10 to 20 times. But **a room with a running timer never sleeps**, and time awake is what costs.

The template has no such tick. It collects moves and starts a 50 ms timer only when there is one to send. When you add enemies,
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

## Traps

**Files and versions**
- A single-file game above 25 MiB is refused, and the page itself is asked for again on each visit. Build separate files: `ship.md`.
- A page that is open during a release asks for files the new version no longer has. The version notice in `ship.md` is for that.
- In the first minute after a release a new file can answer 404 or 500, seen on two releases of one game: it is not yet in every place. Load again two or three times with a pause.
- With files only, a missing file also got the header "keep for a year" of `/assets/*` there. So ask again with `fetch(url, { cache: 'reload' })`, or the browser repeats the stored 404.
  In the template the Worker answers for missing files, without that header.
- Static assets answer a `Range` request with the whole file, and the docs name video in Safari as a case that breaks. Put long video and music in R2.
- An old page can meet a new room. `RULES.protocol` is compared at the door, and the page gets the message `end` with "new version".
  A release also restarts the rooms, after up to five minutes, so every client must be able to reconnect.
- A browser cannot read why a WebSocket was refused, and the close event came 2 s late in Chromium and 12 s late in Node here. So the
  room sends its reason as a last message before it closes.

**Trust**
- Never take the player from the address or the body (`?user=12`). Only the cookie or the login says who is asking.
- Never take time or score from the page. For scores the page sends the seed and the inputs, and the Worker plays them with the same `sim.ts`.
  Accept only input steps and a highest number of steps. The entries `tuning` and `scenario` of `replay.ts` would let a player change the rules.
  10 minutes of the small sample game took 10 to 25 ms in Node. The free plan allows 10 ms a request, so measure your game.
- This proves that the score is possible, not that a person played it. Look at the top ten by hand.
- `Access-Control-Allow-Origin: *` does not belong on `/api/`. Page and API share one address, so no such header is needed. WebSockets ignore
  these rules completely: compare `Origin` yourself, as the template does.
- Inside the frame of another site, such as itch.io or an artifact, the cookie of the template is not sent. There the game plays with its local save.

**Data**
- Secrets go in with `npx wrangler secret put NAME`, on this computer into `.dev.vars`. Never into `wrangler.jsonc`, `vars` or the code of the page.
- A test version needs its own database. Under `"env": { "preview": { ... } }` repeat `d1_databases` with another name,
  `durable_objects`, `ratelimits`, `vars` and an empty `routes`: they are not inherited. Then add `--env preview` to every command.
- `wrangler d1` works on the local database unless you write `--remote`.
- An object has one alarm, a second `setAlarm` replaces the first, and an alarm can run twice. Write it so that twice does no harm.
- Rooms are stored until you delete them. The template deletes a room a day after the last player left.
- The free plan holds 5 GB in Durable Objects, and D1 refuses to write when it is full. Delete guests who have not come back for a year.

**People**
- An e-mail address, an IP address and an id that follows a player are personal data. Collect the least, write a short privacy page, and offer "delete my data": the
  template has `DELETE /api/save`, add every new table there. Ask before statistics that store something on the device.
- A "no" counts at once in every open tab. Read the answer again before each send and listen to the `storage` event. Test it with two tabs: here the second tab went on
  sending and later turned the "no" back into a "yes".
- D1 databases and objects can be tied to the EU, but only when they are created. Decide before the first deploy:
  `npx wrangler d1 create my-game --jurisdiction eu` for the database, `env.ROOM.jurisdiction('eu')` before `getByName` for the rooms.
- Children need more care. This is not legal advice: with real players or money, ask someone who knows the law of your country.

## Publish

The person logs in and approves each publish, because it is visible to others. Never run
`login`, `deploy`, `rollback` or anything with `--remote` without a yes. All commands run in `server`, where `npm install` put wrangler 4.177.0.

1. `npm run check`, then the tests and the build of the game.
2. `npx wrangler deploy --dry-run` shows the files and the parts it would create. It needs no login.
3. `npx wrangler login`. The person does this in the browser.
4. `npx wrangler deploy`. The first time it creates the database, writes its id into `wrangler.jsonc` and prints an address ending in
   `workers.dev`. Commit that file.
5. `npx wrangler d1 migrations apply DB --remote` creates the tables. In later releases run this **before** `deploy`, and only add tables
   and columns, so that the old version still works.
6. Open the address on a phone. Save, reload, join a room from two devices.

**Own domain.** Add the domain to Cloudflare, take the comment away from `routes` in `wrangler.jsonc`, set `"workers_dev": false` and deploy. The certificate comes by itself.
The old address must close, because a WAF rule or an Access login on your domain does not cover it.

**Without a key on this computer.** `wrangler login` keeps a login here. When the person does not want that, somebody who is signed in, or a Cloudflare connector of the session, can open and close the
upload, and this computer gets only a key that is valid for one hour. The [direct upload page](https://developers.cloudflare.com/workers/static-assets/direct-upload/) has the calls:
1. Signed in: `POST .../assets-upload-session` with the list of files, each with size and hash. The answer has a `jwt` and the groups of files that are missing.
2. Here: send each group with that `jwt`. The last answer has the closing `jwt`.
3. Signed in: `PUT .../workers/scripts/NAME` with the closing `jwt`, the text of `_headers` and the bindings.

This suits a game of files with a small Worker. The template needs a database and rooms too, so use `wrangler` for it.

**Back to the last version.** `npx wrangler deployments list`, then `npx wrangler rollback`. The code and the files go back, the data does not.
Try it once before you need it, with the person's yes. When a release is broken, **go back first and search afterwards**: the players wait. Pages that are already open
may then ask for files that the older version does not have, and the older game leaves a save with a higher `version` alone and starts without it.
It is refused when a room class was added, renamed or deleted in between. Data goes back with `npx wrangler d1 time-travel restore`, 7 days on
the free plan and 30 on the paid one, and everything saved after that moment is lost.

Cloudflare now recommends its newer tool `cf` for new projects. It wants another configuration file. The template uses wrangler, which is still supported.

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
- **Seen in one published game,** served as files with a small Worker for statistics: the upload without a key, going back to the last version by one API call,
  and rows in Analytics Engine about a minute after they were sent.
- **Only read:** prices and limits, everything under Publish after the dry run with this template, own domain, `wrangler rollback`, Tunnel, Access, WAF, Turnstile, Email Sending, R2,
  Queues, KV, Containers and Realtime. Passkeys and e-mail codes are advice, not code from here. No load test was made.
