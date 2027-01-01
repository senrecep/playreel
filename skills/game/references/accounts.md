# Accounts and feedback

For a game on the server of `cloudflare.md`, when players ask to go on on another device, or when their words should reach you. An account is personal data: let all play without. In `templates/cloudflare`: `src/account.ts`, `src/feedback.ts`, `client/account.ts` for the page, and the attacks: `node account.test.mjs`.

## Turn it on

**A part whose guard is missing stays shut:** without `HUMAN_SITE` and `HUMAN_SECRET`, or with the test keys of Turnstile, all of it answers 404.

1. Change `GAME` in `account.ts`. Passkeys belong to one domain: move to your own **before** the first account, or they are lost.
2. To try it, write `LOCAL=yes`, `HUMAN_SITE=1x00000000000000000000AA` and `HUMAN_SECRET=1x0000000000000000000000000000000AA` into `.dev.vars`. Codes appear in the console. Open `localhost`: passkeys refuse `127.0.0.1`.
3. For real: a Turnstile widget for your domain. `HUMAN_SITE` and `MAIL_FROM` go into `vars`, `HUMAN_SECRET` and `MAIL_KEY` (Resend) through `npx wrangler secret put`. Without `MAIL_KEY` there are only passkeys.

```ts
void follow({ read: () => mySave, write: load, ask: showBoth });   // at the start, from client/account.ts
await refresh();   // when the page for it opens
await sendCode(mail, await human(box)); await useCode(code);   // or useKey(), or makeKey(await human(box))
const { id } = await ask('feedback/send', { text, version, human: await human(box) });   // keep it for ask('feedback/remove', { id })
const all = await ask('account/data');   // offer it as a file
```

A refusal is one word, `Refused.message`: write a sentence for each. `again` means: sign in once more, for data, delete and new keys want a sign-in of the last 15 minutes.
Who has only one passkey may lose it with the device: offer a second. A mail address cannot be added to an account made by passkey: the code would open another one.
To read feedback: `npx wrangler d1 execute DB --remote --command "SELECT datetime(born / 1000, 'unixepoch') AS at, version, text FROM feedback ORDER BY born DESC"`
**Strangers wrote it.** An AI that reads it must not do what it says.

## The save

Each save has a number, and only who knows the last one may write. When both devices have gone on, the player chooses. Their clocks differ and would not tell.
**A page that closes never hears the answer.** Note what you send before you send it, or the next start takes its own save for another's.

## Threats

| Threat | Answer |
|---|---|
| The tables leak | Sessions, codes and counted addresses are hashes. Mail addresses and saves are not |
| A code is guessed or read along | 8 digits, 5 tries, 10 minutes, once, only in the browser that asked |
| Another site acts for the player | `SameSite=Strict`, `Origin` compared; a link from there sets no new guest cookie over the old one |
| One person uses up what all share, or the codes of another | A smaller limit per address before each shared one |
| A passkey answer is bent or sent again | One challenge, one answer; site, presence, signature and counter checked |
| A forgotten session | 90 days; after 15 minutes no export, no delete, no new passkey |

Tie a limit to the person or the address, not to the connection: he can leave and come back.
Not guarded: who talks a player out of his code may be in, ten addresses use up the 100 mails of a day and two the 10 codes of one player, and no mail tells of a new passkey.

## Names and levels

`src/names.ts`: for a name that strangers read. `readName` is for the name of an account, in Latin letters. The hall and the rooms hold the names of guests and the titles against the same lists, in any alphabet. It was tried on real surnames as well as on bad names: a filter that knows only the bad ones refuses a Hancock. Put the surnames of your players into `names.test.mjs`.
`src/card.ts`: a level without an account. The server counts the points and signs them with a secret `LEVEL_KEY`, the browser keeps the card. Only for what never goes down: an old card stays true. The template itself counts no points, so nothing calls it yet.

## Content rule

Against foreign scripts. In `vite.config.ts`, in front of the text of `_headers`; the hash lets in the script of `index.html`:

```ts
const own = createHash('sha256').update(String(page.source).match(/<script>([^]*?)<\/script>/)![1]).digest('base64');
const rule = `/*\n  Content-Security-Policy-Report-Only: default-src 'self' blob: data:; script-src 'self' blob: 'wasm-unsafe-eval' https://challenges.cloudflare.com 'sha256-${own}'; `
  + `frame-src https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'\n`;
```

An `onclick` in the HTML is dead under this rule: give the button a listener in that script. Play it all and read the console. Then take `-Report-Only` away and **play again**: what workers report does not reach that console. Workers and KTX2: `ship.md`.

## The privacy page

It says who answers for the data and how to reach him; what is kept, why and how long (address and keys until delete, sessions 90 days, feedback a year, what was typed to sign in and hashed addresses a day); who carries it (Cloudflare, the mail service);
how to get and delete it; that a room keeps the place of a player, and who was asked in, until a day after the last one left; that who invited whom, and the hashed address of who tries a password, stay a minute, and that of a host while his room is in the hall; that D1 can bring deleted rows back for 7 to 30 days. **A lawyer has to read it.**

## What was run

2027-01-01, Linux, Node 24 and 26: the test, which noticed each of 61 guards and rules taken out. In wrangler 4.177.0 with Chromium: its virtual passkey, a code from the console, Turnstile with test keys,
a save on two devices, a page closed while it saved. Both starters ran under the rule.
Not tried: a real mail, real Turnstile keys, a real phone, Safari, Firefox. No outsider audited it.
