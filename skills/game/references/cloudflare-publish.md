# Publish on Cloudflare, and the traps

For a game that has the server of `cloudflare.md` or only files. Nothing is published before the person says yes.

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
It is refused when a room class was added, renamed or deleted in between: publish a new class first with the old game, note the number of that version, and only then publish the game. Data goes back with `npx wrangler d1 time-travel restore`, 7 days on
the free plan and 30 on the paid one, and everything saved after that moment is lost.

Cloudflare now recommends its newer tool `cf` for new projects. It wants another configuration file. The template uses wrangler, which is still supported.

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
  template has `DELETE /api/save`, and `account/delete` with accounts. Add every new table there. What the page must say: "The privacy page" in `accounts.md`. Ask before statistics that store something on the device.
- A "no" counts at once in every open tab. Read the answer again before each send and listen to the `storage` event. Test it with two tabs: here the second tab went on
  sending and later turned the "no" back into a "yes".
- D1 databases and objects can be tied to the EU, but only when they are created. Decide before the first deploy:
  `npx wrangler d1 create my-game --jurisdiction eu` for the database, `env.ROOM.jurisdiction('eu')` before `getByName` for the rooms.
- Children need more care. This is not legal advice: with real players or money, ask someone who knows the law of your country.
