// The accounts under attack, with SQLite as D1 and passkeys with real keys. Run: node account.test.mjs
import assert, { deepEqual, equal } from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { account as page, deleteAll, follow, leave, refresh, sync } from './client/account.ts';
import { LIMITS, account, signedIn, tidy } from './src/account.ts';
import { feedback } from './src/feedback.ts';

const HOME = 'https://game.example', DAY = 86_400_000, db = new DatabaseSync(':memory:');
for (const file of ['0001_saves', '0002_accounts']) db.exec(readFileSync(new URL(`migrations/${file}.sql`, import.meta.url), 'utf8'));
const rows = (sql, ...args) => db.prepare(sql).all(...args).map((row) => ({ ...row })), all = (tables) => JSON.stringify(tables.map((t) => rows(`SELECT * FROM ${t}`)));
const made = (sql, args = []) => {
  const run = async () => ({ results: rows(sql, ...args), meta: { changes: rows('SELECT changes() AS n')[0].n } });
  return { bind: (...a) => made(sql, a), all: run, run, first: async (name) => { const [row] = (await run()).results; return (name ? row?.[name] : row) ?? null; } };
};
const env = { DB: { prepare: made, batch: async (list) => { const said = []; for (const one of list) said.push(await one.run()); return said; } }, HUMAN_SITE: 'site', HUMAN_SECRET: '0xsecret', MAIL_FROM: 'game@game.example', MAIL_KEY: 'key' };
let now = Date.UTC(2027, 0, 1), mailWorks = true, logged = '', homes = 0;
const mails = [];
console.error = (line) => { logged += line; };
globalThis.fetch = async (url, { body }) => {
  const { response, text } = JSON.parse(body);
  if (url.includes('siteverify')) return Response.json({ success: response === 'yes' });
  if (mailWorks) mails.push(text);
  return Response.json({ message: body }, { status: mailWorks ? 200 : 500 });
};

/** A browser with its own address and cookies. */
function browser(ip = `203.0.113.${++homes}`, jar = new Map()) {
  const ask = async (path, body, origin = HOME) => {
    const text = body && JSON.stringify(body), headers = { cookie: [...jar].map((c) => c.join('=')).join('; '), origin, 'cf-connecting-ip': ip, 'content-length': String(text?.length) };
    const r = await (path.startsWith('feedback') ? feedback : account)(new Request(`${HOME}/api/${path.includes('/') ? path : `account/${path}`}`, { method: body ? 'POST' : 'GET', body: text, headers }), env, now);
    for (const c of r.headers.getSetCookie()) {
      const [, name, value] = /^(__Host-\w+)=([\w-]*); Path=\/; Max-Age=\d+; HttpOnly; Secure; SameSite=Strict$/.exec(c);
      if (value) jar.set(name, value); else jar.delete(name);
    }
    return r.json();
  };
  return { jar, ask, me: async () => (await ask('me')).me, enter: (code) => ask('enter', { code }), code: (mail) => ask('code', { mail, human: 'yes' }) };
}
const is = async (said, error) => equal((await said).error, error);
const code = () => /: (\d{8})\n/.exec(mails.at(-1))[1], wrong = () => String((+code() + 1) % 1e8).padStart(8, '0');
async function byMail(mail, b = browser()) { await is(b.code(mail)); await is(b.enter(code())); return b; }

/** A browser and a device with a passkey. `lie` bends one part of the answer. */
function device(kind = 'ec') {
  const { publicKey, privateKey } = generateKeyPairSync(kind, { namedCurve: 'P-256', modulusLength: 2048 }), id = randomBytes(20).toString('base64url'), sha = (data) => createHash('sha256').update(data).digest();
  let count = 0, userHandle;
  const says = (type, { challenge }, lie) => [Buffer.from(JSON.stringify({ type: lie.type ?? type, challenge, origin: lie.origin ?? HOME, crossOrigin: !!lie.cross })), Buffer.from([...sha(lie.host ?? 'game.example'), lie.flags ?? 5, 0, 0, 0, count])];
  const answer = (client, data, more) => ({ id, response: { clientDataJSON: client.toString('base64url'), authenticatorData: data.toString('base64url'), ...more } });
  return {
    async join(b, lie = {}) {
      const o = await b.ask('key-new-ask', { human: 'yes' }), _ = await lie.between?.(), key = publicKey.export({ type: 'spki', format: 'der' }).toString('base64url');
      const said = await b.ask('key-new', answer(...says('webauthn.create', o, lie), { publicKey: key, publicKeyAlgorithm: kind === 'ec' ? -7 : -257 }));
      if (!said.error) userHandle = o.user.id;
      return said;
    },
    async sign(b, lie = {}) {
      count += lie.up ?? 1;
      const [client, data] = says('webauthn.get', await b.ask('key-ask', {}), lie), signature = sign('sha256', Buffer.concat([data, sha(client)]), privateKey);
      if (lie.broken) signature[signature.length - 1] ^= 1;
      return answer(client, data, { signature: signature.toString('base64url'), userHandle: lie.user ?? userHandle });
    },
    async enter(b, lie) { return b.ask('key-enter', await this.sign(b, lie)); },
  };
}

const checks = {
  async 'without its bindings it is shut'() {
    for (const less of [{ HUMAN_SITE: '' }, { HUMAN_SECRET: '' }, { DB: undefined }, { HUMAN_SECRET: '1x0000000000000000000000000000000AA' }]) {
      const shut = { ...env, ...less }, request = new Request(`${HOME}/api/account/me`, { headers: { cookie: '__Host-session=x' } });
      deepEqual([(await account(request, shut)).status, (await feedback(request, shut)).status, await signedIn(request, shut)], [404, 404, null]);
    }
    env.MAIL_KEY = ''; equal((await browser().ask('me')).mail, false); await is(browser().code('a@example.com'), 'mail'); env.MAIL_KEY = 'key';
  },
  async 'a code works once, where it was asked for'() {
    const a = browser();
    for (const mail of ['a@b', 'a@example.com\nBcc: x@example.com', 'a@example.com,b@example.com', null]) await is(a.code(mail), 'address');
    for (const [path, body] of [['code', { mail: 'a@example.com' }], ['key-new-ask', {}]]) await is(a.ask(path, { ...body, human: 'no' }), 'human'); await is(a.code(' A@Example.com '));
    const thief = browser('192.0.2.1', new Map(a.jar));
    assert(!all(['steps']).includes(code()) && !all(['steps']).includes(a.jar.get('__Host-step')));
    await is(browser().enter(code()), 'gone'); await is(a.enter(wrong()), 'code');
    await is(a.ask('enter', { code: code() }, 'https://evil.example'), 'origin'); await is(a.ask('enter', { code: ' '.repeat(2e4) }), 'too large');
    equal((await Promise.all([1, 2, 3].map(() => a.enter(code())))).filter((r) => !r.error).length, 1);
    await is(thief.enter(code()), 'gone');
    const me = await a.me(); equal(me.mail, 'a@example.com'); equal((await (await byMail('a@example.com')).me()).id, me.id);
    await thief.code('b@example.com'); for (let i = 0; i < LIMITS.tries; i++) await is(thief.enter(wrong()), 'code'); await is(thief.enter(code()), 'gone');
    await thief.code('b@example.com'); now += LIMITS.step + 1; await is(thief.enter(code()), 'gone');
    mailWorks = false; await is(thief.code('b@example.com'), 'mail'); mailWorks = true; assert(logged.includes('500') && !logged.includes('example.com'));
  },
  async 'each limit holds until tomorrow'() {
    const was = { ...LIMITS }, mail = (b, to = `y${++homes}`) => b.code(`${to}@example.com`), note = (b) => b.ask('feedback/send', { text: 'x', version: '1', human: 'yes' });
    for (const [limit, call] of [['mails', mail], ['mailsHere', mail], ['codes', (b) => mail(b, `v+${++homes}`)], ['codesHere', (b) => mail(b, 'v')], ['feedbacks', note], ['feedbacksHere', note],
      ['stepsHere', (b) => b.ask('key-ask', {})], ['accountsHere', (b) => b.ask('key-new-ask', { human: 'yes' })], ['accountsHere', async (b) => { await mail(b); return b.enter(code()); }]]) {
      const house = `2001:db8:${++homes}:2:`, here = limit.endsWith('Here'), a = browser(`${house}:1`), b = browser(`${house}f::9`), far = browser();
      now += DAY; if (here) LIMITS[limit.slice(0, -4)] = 2; LIMITS[limit] = 1; await is(call(a)); await is(call(b), 'many'); await is(call(far), here ? undefined : 'many');
      env.HUMAN_SECRET = '0xother'; await is(call(b)); env.HUMAN_SECRET = '0xsecret'; now += DAY; await is(call(b)); Object.assign(LIMITS, was);
    }
  },
  async 'a passkey opens its account, and nothing bent does'() {
    const evil = [{ origin: 'https://evil.example' }, { host: 'evil.example' }, { cross: true }];
    for (const kind of ['ec', 'rsa']) {
      const key = device(kind), a = browser(), b = browser();
      for (const lie of [...evil, { type: 'webauthn.get' }]) await is(device(kind).join(browser(), lie), 'passkey');
      await is(key.join(a)); await is(key.join(browser()), 'passkey');
      const { id, passkeys } = await a.me(), said = await key.sign(b, { up: 0 });
      await is(b.ask('key-enter', said)); equal((await b.me()).id, id);
      await is(b.ask('key-enter', said), 'gone'); await b.ask('key-ask', {}); await is(b.ask('key-enter', said), 'passkey');
      await is(key.enter(a)); for (const lie of [{ up: 0 }, ...evil, { broken: true }, { flags: 1 }, { flags: 4 }]) await is(key.enter(browser(), lie), 'passkey');
      await is(key.enter(browser(), { user: 'x' }), 'unknown'); await is(a.ask('key-remove', { id: passkeys[0].id }), 'last');
    }
  },
  async 'a stolen session takes no account over'() {
    const a = await byMail('owner@example.com'), b = await byMail('owner@example.com'), other = await byMail('other@example.com'), key = device();
    assert(!all(['sessions']).includes(a.jar.get('__Host-session')));
    await is(key.join(a)); await is(other.ask('key-remove', { id: (await a.me()).passkeys[0].id }), 'last');
    now += LIMITS.fresh + 1;
    for (const [path, body] of [['key-new-ask', {}], ['key-remove', {}], ['delete', { sure: true }], ['data']]) await is(a.ask(path, body), 'again');
    const old = browser('192.0.2.3', new Map(a.jar)); await is(key.enter(a)); equal(await old.me(), null);
    const stolen = browser('192.0.2.2', new Map(a.jar));
    await a.ask('out', {}); equal(await stolen.me(), null); await key.enter(a); await a.ask('out', { all: true }); equal(await b.me(), null);
    await key.enter(a); await is(device().join(a, { between: () => a.ask('out', {}) }), 'out');   // the next one at this computer
    await key.enter(a); now += LIMITS.session + 1; equal(await a.me(), null);
    await tidy({ DB: env.DB }, now); equal(all(['sessions', 'steps', 'counts']), '[[],[],[]]');
  },
  async 'all data comes out, and nothing stays behind'() {
    const a = await byMail('gone@example.com'), { id } = await a.me(); await is(device().join(a));
    rows('INSERT INTO saves VALUES (?, 1, ?, 0)', id, '{"level":3}');
    const data = await a.ask('data'); deepEqual([data.account.id, data.account.passkeys.length, data.save.data], [id, 1, { level: 3 }]);
    const tables = rows("SELECT name, sql FROM sqlite_schema WHERE type = 'table'");
    deepEqual(tables.filter((t) => /\b(account|player)\b +TEXT/.test(t.sql)).map((t) => t.name).sort(), ['passkeys', 'saves', 'sessions', 'steps'], 'add the new table to data and delete');
    await a.ask('key-new-ask', {}); await a.code('gone@example.com'); await is(a.ask('delete', {}), 'form'); await is(a.ask('delete', { sure: true }));
    const left = all(tables.map((t) => t.name)); assert(!left.includes(id) && !left.includes('gone@'));
  },
  async 'feedback is kept without its sender'() {
    const a = await byMail('f@example.com'), send = (b, text = 'The boat sinks', human = 'yes') => b.ask('feedback/send', { text, version: '1.2.0', human }), kept = () => rows('SELECT * FROM feedback');
    rows('DELETE FROM feedback');
    for (const bad of [' ', 'x'.repeat(4001), 5]) await is(send(a, bad), 'form'); await is(send(a, 'x', ''), 'human');
    const { id } = await send(a, '\x07The boat sinks\x1b'); deepEqual(kept(), [{ id, born: now, version: '1.2.0', text: 'The boat sinks' }]);
    await a.ask('feedback/remove', { id: 'x' }); equal(kept().length, 1); await a.ask('feedback/remove', { id }); equal(kept().length, 0);
    await send(a); await tidy(env, now + LIMITS.feedback + 1); equal(kept().length, 0);
  },
  async 'the save goes along'() {
    const store = new Map(), save = (coins) => ({ level: 1, coins }), play = (coins) => { own = save(coins); };
    let own = save(1), asked, there = { rev: 0, data: null }, deaf = false, who = 'ann';
    const other = (data) => { there = { rev: there.rev + 1, data }; }, game = { read: () => own, write: (s) => { own = s; }, ask: (...a) => { asked = a; } };
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    globalThis.document = { addEventListener() {} }; globalThis.setInterval = () => 0;
    globalThis.fetch = async (url, { method, body } = {}) => {
      if (url !== '/api/save') return Response.json({ me: { id: who } });
      if (method !== 'PUT') return Response.json({ who, ...there });
      const said = JSON.parse(body);
      if (said.who !== who) return Response.json({}, { status: 401 });
      if (there.rev && said.rev !== there.rev) return Response.json({ who, ...there }, { status: 409 });
      other(said.data);
      return deaf ? Promise.reject(new Error()) : Response.json({ rev: there.rev });
    };
    await follow(game); equal(page.me, null);
    await refresh(); equal(await sync(true), 'same'); equal(there.rev, 1);
    deaf = true; for (const coins of [2, 3]) { play(coins); equal(await sync(), 'late'); } deaf = false;
    play(4); await follow(game); deepEqual([there.data.coins, asked], [4, undefined]);
    play(6); equal(await sync(true), 'same');
    for (const mine of [save(6), null]) { own = mine; store.set('account', '{}'); await follow(game); deepEqual([own.coins, asked], [6, undefined]); }   // a new device
    other(save(9)); await sync(true); equal(own.coins, 9);
    other(save(5)); play(10); equal(await sync(), 'ask'); deepEqual([own.coins, there.data.coins, asked[1].coins], [10, 5, 5]);
    await asked[2](true); equal(there.data.coins, 10);
    other({ level: 'new' }); play(11); equal(await sync(), 'newer'); equal(there.data.level, 'new');
    there.data = save(50); who = 'bob';   // in another tab
    for (const look of [false, true]) { await sync(look); deepEqual([page.me, own.coins, there.data.coins], [null, 11, 50]); page.me = { id: 'ann' }; }
    await leave(); equal(store.get('account'), 'null');
    await refresh(); await sync(true); const late = asked[2]; asked = null; await leave(); who = 'eve'; await refresh();
    await late(true); equal(there.data.coins, 50); await sync(true); assert(asked);   // that question was for bob
    const up = globalThis.fetch, calls = []; let again;
    globalThis.fetch = async (url, { method = 'GET' } = {}) => { calls.push(`${method} ${url}`); return Response.json({}); };
    await deleteAll(); deepEqual(calls, ['POST /api/account/delete', 'DELETE /api/save']);
    globalThis.fetch = async () => { throw new Error('no line'); }; globalThis.setTimeout = (run) => { again = run; };
    store.set('account', '{}'); await follow(game); equal(page.me, null); globalThis.fetch = up; await again(); equal(page.me.id, 'eve');
  },
};
for (const [name, check] of Object.entries(checks)) { await check(); console.log(`ok   ${name}`); }
