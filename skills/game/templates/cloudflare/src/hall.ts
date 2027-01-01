// One object for all: who is online, which rooms are open, who invites whom.
import { DurableObject } from 'cloudflare:workers';
import { allow, type Book } from './limits.ts';
import { readText, type Setup } from './lobby.ts';

interface Guest { player: string; address: string; id: string; name: string; minute: number; words: number }
export type Open = Pick<Setup, 'title' | 'game' | 'seats'> & { people: number; locked: boolean; open: boolean };

const LISTS_MS = 1000;   // a list that changes all the time keeps the hall awake
const SHOWN = 50, FULL = 500, MAX_WORDS = 30;
const SAME_ADDRESS = 30;   // room for a school, and one computer cannot fill the list
const CALLS = { from: 5, same: 1, to: 3 };   // in a minute: from one person, to the same one, to one from everybody

export class Hall extends DurableObject<Env> {
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request) {
    const { 0: client, 1: ws } = new WebSocketPair(), player = request.headers.get('x-player')!, address = request.headers.get('x-address')!;
    this.ctx.acceptWebSocket(ws);
    for (const [other, guest] of this.#guests()) if (guest.player === player) this.#end(other, 'opened elsewhere');
    const all = this.#guests(), name = readText(new URL(request.url).searchParams.get('name'));
    if (!name) this.#end(ws, 'no name');
    else if (all.length >= FULL || all.filter(([, g]) => g.address === address).length >= SAME_ADDRESS) this.#end(ws, 'full');
    else {
      const id = crypto.randomUUID().slice(0, 8);   // for the others. The one of the tables stays here
      ws.serializeAttachment({ player, address, id, name, minute: 0, words: 0 } satisfies Guest);
      ws.send(JSON.stringify({ t: 'you', id }));
      this.#later();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    const me = ws.deserializeAttachment() as Guest | null, now = Date.now();
    if (!me) return;
    if (now - me.minute >= 60_000) { me.minute = now; me.words = 0; }
    if (++me.words > MAX_WORDS || typeof text !== 'string' || text.length > 200) return this.#end(ws, 'too many messages');
    ws.serializeAttachment(me);
    let m: any;
    try { m = JSON.parse(text); } catch { return this.#end(ws, 'not a message'); }
    if (typeof m?.code !== 'string' || !/^[a-z0-9]{4,20}$/.test(m.code) || typeof m.to !== 'string') return;
    ws.send(JSON.stringify({ t: 'called', to: m.to, ok: await this.#call(me, m.to, m.code, now) }));
  }

  async #call(me: Guest, id: string, code: string, now: number) {
    const find = () => this.#guests().find(([, g]) => g.id === id), to = find()?.[1].player, { kv } = this.ctx.storage;
    if (!to || to === me.player) return false;
    const book = kv.get<Book>('calls') ?? {}, may = (key: string, many: number) => allow(book, key, now, many, 60_000);
    const ok = may(`${me.player}>${to}`, CALLS.same) && may(me.player, CALLS.from) && may(`>${to}`, CALLS.to);
    kv.put('calls', book);   // or a nap of the hall would empty the limits
    if (!ok || !(await this.env.ROOM.getByName(code).invite(me.player, to))) return false;
    find()?.[0].send(JSON.stringify({ t: 'call', from: me.name, code }));
    return true;
  }

  webSocketClose(ws: WebSocket) { this.#end(ws); }
  webSocketError(ws: WebSocket) { this.#end(ws); }
  #end(ws: WebSocket, why?: string) {
    if (ws.deserializeAttachment()) this.#later();
    ws.serializeAttachment(null);
    try {
      if (why) ws.send(JSON.stringify({ t: 'end', why }));
      ws.close();
    } catch { /* the line was already dead */ }
  }

  /** A room says how it stands. Null: not to be seen any more. */
  post(code: string, row: Open | null) {
    const { kv } = this.ctx.storage;
    if (row) kv.put(`r:${code}`, row);
    else kv.delete(`r:${code}`);
    this.#later();
  }

  #guests() {
    return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment()] as [WebSocket, Guest | null]).filter((pair): pair is [WebSocket, Guest] => !!pair[1]);
  }
  #later() {
    this.#timer ??= setTimeout(() => {
      this.#timer = undefined;
      const guests = this.#guests(), rooms = [...this.ctx.storage.kv.list<Open>({ prefix: 'r:' })].map(([key, row]) => ({ code: key.slice(2), ...row }));
      rooms.sort((a, b) => Number(b.open) - Number(a.open) || b.people - a.people);
      const people = guests.slice(-SHOWN).map(([, { id, name }]) => ({ id, name }));
      const text = JSON.stringify({ t: 'hall', online: guests.length, people, rooms: rooms.slice(0, SHOWN) });
      for (const [ws] of guests) try { ws.send(text); } catch { /* it is closing */ }
    }, LISTS_MS);
  }
}
