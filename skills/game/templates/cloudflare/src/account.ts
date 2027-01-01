// Accounts by passkey or mail code. No library: the browser gives the public key as WebCrypto reads it. See references/accounts.md

const DAY = 86_400_000, SESSION = '__Host-session', STEP = '__Host-step';
/** For the mails and for the list of passkeys on the device. */
const GAME = 'My game';
/** In a day, `...Here` from one address. `mails`: what your mail service gives. Below in milliseconds. */
export const LIMITS = {
  tries: 5, codes: 10, mailsHere: 10, mails: 100, stepsHere: 200, accountsHere: 20,
  step: 600_000, fresh: 900_000, session: 90 * DAY, feedback: 365 * DAY,
};

export interface Bindings {
  DB: D1Database;
  HUMAN_SITE?: string; HUMAN_SECRET?: string;   // the two keys of Turnstile
  MAIL_FROM?: string; MAIL_KEY?: string;   // of Resend. Without them only passkeys are offered
  LOCAL?: string;   // 'yes' only in .dev.vars: codes go to the console, test keys count
}
interface Me { id: string; mail: string | null; born: number; session: string; since: number }
export interface Call { request: Request; env: Bindings; DB: D1Database; url: URL; body: any; now: number; set: string[]; me: Me | null }
export type Way = (c: Call) => Promise<unknown>;

/** Without its bindings this part does not exist. The test keys of Turnstile let every robot in. */
const isOpen = (env: Bindings) => !!(env.DB && env.HUMAN_SITE && env.HUMAN_SECRET && (env.LOCAL === 'yes' || !/^[123]x0{9}/.test(env.HUMAN_SECRET)));
const canMail = (env: Bindings) => !!(env.MAIL_FROM && env.MAIL_KEY) || env.LOCAL === 'yes';

export function no(status: number, why: string): never { throw Object.assign(new Error(why), { status }); }

type Bytes = Uint8Array<ArrayBuffer>;
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
function bytesOf(text: unknown): Bytes {
  if (typeof text !== 'string' || text.length % 4 === 1 || !/^[\w-]{1,6000}$/.test(text)) no(400, 'form');
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
}
export const random = (n: number) => base64(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (data: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', data));
const hashed = async (text: string) => base64(await sha(new TextEncoder().encode(text)));
const cookieOf = (request: Request, name: string) => (request.headers.get('cookie') ?? '').split('; ').find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
const cookie = (name: string, value: string, ms: number) => `${name}=${value}; Path=/; Max-Age=${ms / 1000}; HttpOnly; Secure; SameSite=Strict`;
/** One household has 2^64 IPv6 addresses: the first half counts. */
const placeOf = (ip: string) => (ip.includes(':') ? `${ip.split('::')[0]}:0:0:0`.split(':').slice(0, 4).join(':') : ip);

/** Counts one more, or refuses and writes nothing. With the secret in the hash, who reads the table cannot try out addresses. */
export async function allowed(c: Call, name: string, most: number): Promise<void> {
  const day = Math.floor(c.now / DAY), n = await c.DB.prepare('INSERT INTO counts (id, n, until) VALUES (?, 1, ?) ON CONFLICT (id) DO UPDATE SET n = n + 1 WHERE n < ? RETURNING n')
    .bind(await hashed(`${c.env.HUMAN_SECRET} ${day} ${name}`), (day + 1) * DAY, most).first('n');
  if (!n) no(429, 'many');
}
export const allowedHere = (c: Call, name: string, most: number) => allowed(c, `${name} from ${placeOf(c.request.headers.get('cf-connecting-ip') ?? 'local')}`, most);

const post = (url: string, body: object, headers = {}) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) })
  .then(async (r) => ({ status: r.status, said: await r.json<any>() })).catch(() => ({ status: 0, said: null }));
export async function human(c: Call): Promise<void> {
  const { said } = await post('https://challenges.cloudflare.com/turnstile/v0/siteverify', { secret: c.env.HUMAN_SECRET, response: String(c.body.human) });
  if (said?.success !== true) no(400, 'human');
}
async function send({ MAIL_FROM, MAIL_KEY }: Bindings, to: string, code: string): Promise<void> {
  const text = `Your code: ${code}\n\nIt works once, for ten minutes, where you asked for it. Tell nobody.`;
  if (!MAIL_FROM || !MAIL_KEY) return console.log(`\nmail to ${to}\n${text}\n`);
  const { status } = await post('https://api.resend.com/emails', { from: `${GAME} <${MAIL_FROM}>`, to: [to], subject: `Your ${GAME} code`, text }, { authorization: `Bearer ${MAIL_KEY}`, 'user-agent': 'game-server' });
  if (status !== 200) { console.error(`mail: ${status}`); no(503, 'mail'); }   // its own sentences name the address
}

/** This site, somebody was there (1), known by finger, face or lock (4). */
async function check(said: any, type: string, challenge: string, url: URL) {
  const client = bytesOf(said.clientDataJSON), device = bytesOf(said.authenticatorData), site = await sha(new TextEncoder().encode(url.hostname));
  const c: any = await new Response(client).json().catch(() => null);
  if (c?.type !== type || c.challenge !== challenge || c.origin !== url.origin || c.crossOrigin === true) no(400, 'passkey');
  if (device.length < 37 || site.some((byte, i) => byte !== device[i]) || (device[32] & 5) !== 5) no(400, 'passkey');
  return { count: new DataView(device.buffer).getUint32(33), signed: new Uint8Array([...device, ...await sha(client)]) };
}
const KINDS: Record<string, { make: any; check: any }> = {
  '-7': { make: { name: 'ECDSA', namedCurve: 'P-256' }, check: { name: 'ECDSA', hash: 'SHA-256' } },
  '-257': { make: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, check: 'RSASSA-PKCS1-v1_5' },
};
async function keyOf(alg: number, key: unknown): Promise<CryptoKey> {
  return Object.hasOwn(KINDS, alg) && await crypto.subtle.importKey('spki', bytesOf(key), KINDS[alg].make, false, ['verify']).catch(() => null) || no(400, 'passkey');
}
/** From the two DER numbers of an ECDSA signature to the 64 bytes of WebCrypto. */
function plain(der: Bytes): Bytes {
  const out = new Uint8Array(64);
  let at = 2;
  for (const end of [32, 64]) {
    let number = der.subarray(at + 2, at + 2 + der[at + 1]);
    at += 2 + der[at + 1];
    while (number.length > 32 && !number[0]) number = number.subarray(1);
    if (!number.length || number.length > 32) no(400, 'passkey');
    out.set(number, end - number.length);
  }
  return out;
}

/** Once a day, from `scheduled`. */
export async function tidy(env: Bindings, now = Date.now()): Promise<void> {
  const old = (from: string, before: number) => env.DB.prepare(`DELETE FROM ${from} < ?`).bind(before);
  if (isOpen(env)) await env.DB.batch([old('steps WHERE until', now), old('counts WHERE until', now), old('sessions WHERE born', now - LIMITS.session), old('feedback WHERE born', now - LIMITS.feedback)]);
}
/** Its key goes to this browser as a cookie, so a code that is read along opens nothing elsewhere. */
async function begin(c: Call, kind: string, secret: (key: string) => string | Promise<string>, mail: string | null = null) {
  await allowedHere(c, 'steps', LIMITS.stepsHere);
  const key = random(32);
  await c.DB.prepare('INSERT INTO steps (id, kind, account, mail, secret, until) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await hashed(key), kind, c.me?.id ?? null, mail, await secret(key), c.now + LIMITS.step).run();
  c.set.push(cookie(STEP, key, LIMITS.step));
}
/** Out of the table, so a second answer finds nothing. */
async function taken(c: Call, kind: string) {
  return await c.DB.prepare('DELETE FROM steps WHERE id = ? AND kind = ? AND until >= ? RETURNING *').bind(await hashed(cookieOf(c.request, STEP)), kind, c.now).first<{ account: string | null; mail: string; secret: string }>() ?? no(400, 'gone');
}
async function enter(c: Call, account: string) {
  const key = random(32), { DB } = c;
  await DB.batch([DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await hashed(cookieOf(c.request, SESSION))),
    DB.prepare('INSERT INTO sessions (id, account, born) VALUES (?, ?, ?)').bind(await hashed(key), account, c.now)]);
  c.set.push(cookie(SESSION, key, LIMITS.session));
}
/** Null: nobody. It throws when the database is away. */
export async function signedIn(request: Request, env: Bindings, now = Date.now()): Promise<Me | null> {
  const key = cookieOf(request, SESSION);
  if (!key || !isOpen(env)) return null;
  return env.DB.prepare('SELECT a.id, a.mail, a.born, s.id AS session, s.born AS since FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.id = ? AND s.born >= ?')
    .bind(await hashed(key), now - LIMITS.session).first<Me>();
}
const created = (c: Call, id: string, mail: string | null) => c.DB.prepare('INSERT OR IGNORE INTO accounts (id, mail, born) VALUES (?, ?, ?)').bind(id, mail, c.now);
async function ofMe({ DB }: Call, { id, mail, born }: Me) {
  const [keys, sessions] = await DB.batch<any>([DB.prepare('SELECT id, born FROM passkeys WHERE account = ?').bind(id), DB.prepare('SELECT born FROM sessions WHERE account = ?').bind(id)]);
  return { id, mail, born, passkeys: keys.results, sessions: sessions.results };
}
/** Signed in shortly ago: a stolen session cannot take the account over. */
function fresh({ me, now }: Call): Me {
  if (!me) no(401, 'out');
  return now - me.since > LIMITS.fresh ? no(403, 'again') : me;
}

const ways: Record<string, Way> = {
  'GET me': async (c) => ({ site: c.env.HUMAN_SITE, mail: canMail(c.env), me: c.me && await ofMe(c, c.me) }),

  'POST code': async (c) => {
    const mail = String(c.body.mail).trim().toLowerCase();
    if (!/^[^\s@"<>(),;:\\]{1,64}@[a-z\d.-]{1,180}\.[a-z\d-]{2,}$/.test(mail)) no(400, 'address');
    if (!canMail(c.env)) no(503, 'mail');
    await human(c);
    // The own share first, or who has none left could burn that of others.
    await allowedHere(c, 'mails', LIMITS.mailsHere);
    const [who, where] = mail.replace(/\+[^@]*/, '').replace('@googlemail.', '@gmail.').split('@');   // one inbox has many spellings
    await allowed(c, `codes ${where === 'gmail.com' ? who.replaceAll('.', '') : who}@${where}`, LIMITS.codes);
    await allowed(c, 'all mails', LIMITS.mails);
    // Six digits with five tries for each mail would open some account in a few years.
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e8).padStart(8, '0');
    await begin(c, 'code', (key) => hashed(`${key} ${code}`), mail);
    await send(c.env, mail, code);
  },
  'POST enter': async (c) => {
    const key = cookieOf(c.request, STEP), code = String(c.body.code).replace(/\s/g, ''), { DB } = c;
    // Counted first, so a hundred tries at once are still five.
    const secret = await DB.prepare("UPDATE steps SET tries = tries + 1 WHERE id = ? AND kind = 'code' AND tries < ? RETURNING secret")
      .bind(await hashed(key), LIMITS.tries).first('secret') ?? no(400, 'gone');
    if (secret !== await hashed(`${key} ${code}`)) no(400, 'code');
    const { mail } = await taken(c, 'code'), find = () => DB.prepare('SELECT id FROM accounts WHERE mail = ?').bind(mail).first<string>('id');
    if (!await find()) { await allowedHere(c, 'accounts', LIMITS.accountsHere); await created(c, random(16), mail).run(); }
    await enter(c, await find() ?? no(503, 'busy'));
  },

  'POST key-ask': async (c) => {
    const challenge = random(32);
    await begin(c, 'get', () => challenge);
    return { challenge, rpId: c.url.hostname, userVerification: 'required' };
  },
  'POST key-enter': async (c) => {
    const { secret } = await taken(c, 'get'), { DB } = c, said = c.body.response ?? {}, id = base64(bytesOf(c.body.id));   // an id has more than one spelling
    const key = await DB.prepare('SELECT account, key, alg FROM passkeys WHERE id = ?').bind(id).first<{ account: string; key: string; alg: number }>();
    if (!key || said.userHandle !== key.account) no(400, 'unknown');
    const { count, signed } = await check(said, 'webauthn.get', secret, c.url), signature = bytesOf(said.signature);
    if (!await crypto.subtle.verify(KINDS[key.alg].check, await keyOf(key.alg, key.key), key.alg === -7 ? plain(signature) : signature, signed)) no(400, 'passkey');
    // A counter that does not go up: the key was copied. Passkeys that live in a cloud always send 0.
    if (!(await DB.prepare('UPDATE passkeys SET count = ?1 WHERE id = ?2 AND (count < ?1 OR (count = 0 AND ?1 = 0))').bind(count, id).run()).meta.changes) no(400, 'passkey');
    await enter(c, key.account);
  },
  /** The limit is asked here: a key refused afterwards would stay on the device and open nothing. */
  'POST key-new-ask': async (c) => {
    if (c.me) fresh(c); else { await human(c); await allowedHere(c, 'accounts', LIMITS.accountsHere); }
    const challenge = random(32), id = c.me?.id ?? random(16), name = `${GAME}, ${new Date(c.now).toISOString().slice(0, 10)}`;
    const { results } = await c.DB.prepare('SELECT id FROM passkeys WHERE account = ?').bind(id).all<{ id: string }>();
    await begin(c, 'create', () => `${challenge} ${id}`);
    return { challenge, rp: { id: c.url.hostname, name: GAME }, user: { id, name, displayName: name }, attestation: 'none', authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      pubKeyCredParams: [-7, -257].map((alg) => ({ type: 'public-key', alg })), excludeCredentials: results.map((k) => ({ type: 'public-key', id: k.id })) };
  },
  'POST key-new': async (c) => {
    const step = await taken(c, 'create'), [challenge, account] = step.secret.split(' '), { DB } = c, said = c.body.response ?? {}, id = base64(bytesOf(c.body.id));
    if ((c.me?.id ?? null) !== step.account) no(401, 'out');
    const { count } = await check(said, 'webauthn.create', challenge, c.url), { publicKey, publicKeyAlgorithm: alg } = said;
    await keyOf(alg, publicKey);
    const row = DB.prepare('INSERT INTO passkeys (id, account, key, alg, count, born) VALUES (?, ?, ?, ?, ?, ?)').bind(id, account, publicKey, alg, count, c.now);
    await DB.batch(c.me ? [row] : [created(c, account, null), row]).catch(() => no(409, 'passkey'));   // somebody has it
    if (!c.me) await enter(c, account);
  },
  'POST key-remove': async (c) => {   // never the last way in
    const { id } = fresh(c), { meta } = await c.DB.prepare(`DELETE FROM passkeys WHERE id = ?1 AND account = ?2
      AND ((SELECT mail FROM accounts WHERE id = ?2) IS NOT NULL OR (SELECT count(*) FROM passkeys WHERE account = ?2) > 1)`).bind(String(c.body.id), id).run();
    if (!meta.changes) no(409, 'last');
  },

  'POST out': async (c) => {
    if (c.me) await c.DB.prepare('DELETE FROM sessions WHERE id = ? OR account = ?').bind(c.me.session, c.body.all === true ? c.me.id : '').run();
    c.set.push(cookie(SESSION, '', 0));
  },

  /** A new table about a player belongs here and into delete: the test reminds you. */
  'GET data': async (c) => {
    const me = fresh(c), save = await c.DB.prepare('SELECT data, updated FROM saves WHERE player = ?').bind(me.id).first<{ data: string; updated: number }>();
    return { account: await ofMe(c, me), save: save && { ...save, data: JSON.parse(save.data) } };
  },
  'POST delete': async (c) => {
    const { id, mail } = fresh(c), { DB } = c;
    if (c.body.sure !== true) no(400, 'form');
    await DB.batch([DB.prepare('DELETE FROM saves WHERE player = ?').bind(id), DB.prepare('DELETE FROM steps WHERE account = ? OR mail = ?').bind(id, mail),
      DB.prepare('DELETE FROM accounts WHERE id = ?').bind(id)]);   // and with it passkeys and sessions
    c.set.push(cookie(SESSION, '', 0));
  },
};

export async function serve(ways: Record<string, Way>, prefix: string, request: Request, env: Bindings, now: number): Promise<Response> {
  const url = new URL(request.url), set: string[] = [], name = `${request.method} ${url.pathname.slice(prefix.length)}`, asks = request.method === 'GET';
  const answer = (data: unknown, status = 200) => Response.json(data, { status, headers: [['cache-control', 'no-store'], ['x-content-type-options', 'nosniff'], ...set.map((c) => ['set-cookie', c])] });
  try {
    if (!isOpen(env)) no(404, 'shut');
    const way = Object.hasOwn(ways, name) ? ways[name] : no(404, 'not found');
    if (!asks && request.headers.get('origin') !== url.origin) no(403, 'origin');
    if (!asks && !(Number(request.headers.get('content-length') ?? NaN) <= 20_000)) no(413, 'too large');
    const body = asks ? {} : await request.json().catch(() => null);
    if (!body || typeof body !== 'object') no(400, 'form');
    const c: Call = { request, env, DB: env.DB, url, body, now, set, me: await signedIn(request, env, now) };
    return answer(await way(c) ?? {});
  } catch (e) {
    const { status, message } = e as Error & { status?: number };
    if (!status) console.error(`${name}: ${message}`);
    return answer({ error: status ? message : 'busy' }, status ?? 503);
  }
}
export const account = (request: Request, env: Bindings, now = Date.now()) => serve(ways, '/api/account/', request, env, now);
