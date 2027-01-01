// The API next to the static files. It runs only for addresses that are not a file of the game.
import { account, signedIn, tidy, type Bindings } from './account.ts';
import { feedback } from './feedback.ts';
import { addressOf } from './limits.ts';
import { RULES, readSave } from './rules.ts';
export { Hall } from './hall.ts';
export { Room } from './room.ts';

const COOKIE = '__Host-player';
const reply = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } });
const cookie = (token: string, days: number) =>
  `${COOKIE}=${token}; Path=/; Max-Age=${days * 86400}; HttpOnly; Secure; SameSite=Strict`;

const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toHex();

/** Who is asking. Only the cookie decides, never an id in the address or the body. */
async function whoIs(request: Request, env: Env) {
  const token = new RegExp(`(?:^|; )${COOKIE}=([0-9a-f]{64})(?:;|$)`).exec(request.headers.get('cookie') ?? '')?.[1];
  const me = await signedIn(request, env);
  if (me) return { token: token ?? crypto.getRandomValues(new Uint8Array(32)).toHex(), id: me.id, account: me.id };
  return token ? { token, id: await hash(token) } : null;
}

async function save(request: Request, env: Env) {
  const player = await whoIs(request, env);
  const read = () => env.DB.prepare('SELECT rev, data FROM saves WHERE player = ?').bind(player!.id).first<{ rev: number; data: string }>();
  const shown = (row: { rev: number; data: string } | null) => ({ who: player?.account, rev: row?.rev ?? 0, data: row && JSON.parse(row.data) });

  if (request.method === 'GET') {   // the first call makes a guest, without an account and without a row
    const token = player?.token ?? crypto.getRandomValues(new Uint8Array(32)).toHex();
    // A link on another site comes without the cookie. A new one would take the old one's place, and the save with it.
    const ours = ['same-origin', null].includes(request.headers.get('sec-fetch-site'));
    return reply(shown(player && await read()), 200, ours ? { 'set-cookie': cookie(token, 400) } : {});
  }
  if (!player) return reply({ error: 'load the save first' }, 401);
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM saves WHERE player = ?').bind(player.id).run();
    return reply({}, 200, { 'set-cookie': cookie('', 0) });
  }
  if (request.method !== 'PUT') return reply({ error: 'method' }, 405);
  const size = Number(request.headers.get('content-length') ?? NaN);
  if (!(size <= 4096)) return reply({ error: 'too large' }, 413);
  const body = await request.json<any>().catch(() => null);
  // The page says whose save it sends: another tab may have signed in, or out, since.
  if (body?.who !== player.account) return reply({ error: 'out' }, 401);
  const data = readSave(body?.data);
  if (!data || !Number.isInteger(body.rev)) return reply({ error: 'not a save' }, 400);
  // One statement, so two devices that save at once cannot overwrite each other unseen.
  const row = await env.DB.prepare(
    `INSERT INTO saves (player, rev, data, updated) VALUES (?1, 1, ?2, ?3)
     ON CONFLICT (player) DO UPDATE SET rev = rev + 1, data = excluded.data, updated = excluded.updated WHERE rev = ?4
     RETURNING rev`).bind(player.id, JSON.stringify(data), Date.now(), body.rev).first<{ rev: number }>();
  return row ? reply({ rev: row.rev }) : reply(shown(await read()), 409);   // ask the player which one to keep
}

/** The door to a room or the hall. It tells them who it is, never the page. */
async function enter(request: Request, env: Env & Bindings, url: URL, address: string, to: { fetch(request: Request): Promise<Response> }) {
  if (request.headers.get('upgrade') !== 'websocket') return reply({ error: 'websocket only' }, 426);
  if (url.searchParams.get('v') !== String(RULES.protocol)) {
    // A page cannot read the status of a refused socket. So open it, say why, and close it.
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    server.send(JSON.stringify({ t: 'end', why: 'new version' }));
    server.close();
    return new Response(null, { status: 101, webSocket: client });
  }
  const player = await whoIs(request, env);
  if (!player) return reply({ error: 'load the save first' }, 401);
  const inside = new Request(request);
  inside.headers.set('x-player', player.id);   // replaces what the client may have sent
  inside.headers.set('x-address', await hash(`${env.HUMAN_SECRET} ${address}`));   // without accounts there is no secret, and who reads it can try out all addresses
  return to.fetch(inside);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    const address = addressOf(request.headers.get('cf-connecting-ip') ?? 'local');
    const { success } = await env.LIMIT.limit({ key: address });   // no binding: this throws, and the door stays shut
    if (!success) return reply({ error: 'slow down' }, 429);
    // Another site must not act with the cookie of our player. Browsers always send Origin with these.
    if ((request.method !== 'GET' || request.headers.has('upgrade')) && request.headers.get('origin') !== url.origin) {
      return reply({ error: 'origin' }, 403);
    }
    if (url.pathname === '/api/save') return save(request, env);
    if (url.pathname.startsWith('/api/account/')) return account(request, env);
    if (url.pathname.startsWith('/api/feedback/')) return feedback(request, env);
    if (url.pathname === '/api/hall') return enter(request, env, url, address, env.HALL.getByName('hall'));
    const code = /^\/api\/room\/([a-z0-9]{4,20})$/.exec(url.pathname)?.[1];
    return code ? enter(request, env, url, address, env.ROOM.getByName(code)) : reply({ error: 'not found' }, 404);
  },
  scheduled: (_, env) => tidy(env),
} satisfies ExportedHandler<Env>;
