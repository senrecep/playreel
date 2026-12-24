// One object per room. It alone knows where everybody is: a client asks to move, the room decides.
import { DurableObject } from 'cloudflare:workers';
import { RULES, canMove, reachNow } from './rules.ts';

/** Kept on the socket, so it survives when the room sleeps with open connections. */
interface Seat { player: string; seat: number; x: number; y: number; left: number; at: number; stored: number; second: number; count: number }
type Row = { seat: number; x: number; y: number };

const SEND_MS = 50;         // moves are collected and sent 20 times a second, and only while somebody moves
const STORE_MS = 5000;      // every written row counts, so a position is stored now and then, not with every step
const MAX_MESSAGES = 40;    // in one second from one client

export class Room extends DurableObject<Env> {
  #moves = new Map<number, [number, number, number]>();
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered without waking the room. The client uses it to notice a dead line.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request: Request) {
    const { 0: client, 1: ws } = new WebSocketPair();
    this.ctx.acceptWebSocket(ws);   // not ws.accept(): that one would keep the room awake and paid for
    await this.#join(ws, request.headers.get('x-player')!);
    return new Response(null, { status: 101, webSocket: client });
  }

  async #join(ws: WebSocket, player: string) {
    for (const [other, seat] of this.#seats()) if (seat.player === player) this.#leave(other, 'opened elsewhere');
    if (this.#seats().length >= RULES.players) return this.#leave(ws, 'full');
    const { sql } = this.ctx.storage;
    sql.exec('CREATE TABLE IF NOT EXISTS players (seat INTEGER PRIMARY KEY, player TEXT UNIQUE, x REAL, y REAL)');
    const row = sql.exec<Row>('SELECT seat, x, y FROM players WHERE player = ?', player).toArray()[0]
      ?? sql.exec<Row>('INSERT INTO players (player, x, y) VALUES (?, ?, ?) RETURNING seat, x, y', player, RULES.start.x, RULES.start.y).one();
    const now = Date.now();
    ws.serializeAttachment({ ...row, player, left: RULES.reach, at: now, stored: now, second: now, count: 0 } satisfies Seat);
    ws.send(JSON.stringify({ t: 'welcome', ...row, others: this.#seats().filter(([o]) => o !== ws).map(([, s]) => [s.seat, s.x, s.y]) }));
    this.#moved(row);
    await this.#cleanLater();   // a safety net: the day without players begins in #leave
  }

  webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    const me = ws.deserializeAttachment() as Seat | null;
    if (!me) return;
    const now = Date.now();
    if (now - me.second >= 1000) { me.second = now; me.count = 0; }
    if (++me.count > MAX_MESSAGES || typeof text !== 'string' || text.length > 200) return this.#leave(ws, 'too many messages');
    let to;
    try { to = JSON.parse(text); } catch { return this.#leave(ws, 'not a message'); }
    me.left = reachNow(me.left, now - me.at);
    me.at = now;
    if (canMove(me, { x: to?.x, y: to?.y }, me.left)) {
      me.left -= Math.hypot(to.x - me.x, to.y - me.y);
      me.x = to.x;
      me.y = to.y;
      this.#moved(me);
      if (now - me.stored > STORE_MS) { me.stored = now; this.#store(me); }
    } else ws.send(JSON.stringify({ t: 'back', x: me.x, y: me.y }));
    ws.serializeAttachment(me);
  }

  webSocketClose(ws: WebSocket) { this.#leave(ws); }
  webSocketError(ws: WebSocket) { this.#leave(ws); }

  /** Alarms can run twice and can come while people play. Both are harmless here. */
  async alarm() {
    if (this.#seats().length) await this.#cleanLater();
    else await this.ctx.storage.deleteAll();   // otherwise every room ever opened is stored for ever
  }
  #cleanLater() { return this.ctx.storage.setAlarm(Date.now() + Number(this.env.KEEP_ROOM_HOURS) * 3_600_000); }

  /** Everybody who is in. A socket without an attachment has been sent away. */
  #seats() {
    return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment() as Seat | null] as const)
      .filter((pair): pair is readonly [WebSocket, Seat] => pair[1] !== null);
  }
  #store(s: Row) { this.ctx.storage.sql.exec('UPDATE players SET x = ?, y = ? WHERE seat = ?', s.x, s.y, s.seat); }

  /** The reason goes as a message: the close event with its code can reach a page many seconds later. */
  #leave(ws: WebSocket, why?: string) {
    const me = ws.deserializeAttachment() as Seat | null;
    if (me) {
      this.#store(me);
      ws.serializeAttachment(null);
      this.#moves.delete(me.seat);
      this.#send({ t: 'left', seat: me.seat });
      if (!this.#seats().length) this.ctx.waitUntil(this.#cleanLater());
    }
    try {
      if (why) ws.send(JSON.stringify({ t: 'end', why }));
      ws.close();
    } catch { /* the line was already dead */ }
  }
  /** A timer only while there is something to send. A running timer or interval keeps the room awake and paid for. */
  #moved({ seat, x, y }: Row) {
    this.#moves.set(seat, [seat, x, y]);
    this.#timer ??= setTimeout(() => {
      this.#timer = undefined;
      this.#send({ t: 'moves', moves: [...this.#moves.values()] });
      this.#moves.clear();
    }, SEND_MS);
  }
  #send(message: unknown) {
    const text = JSON.stringify(message);
    for (const [ws] of this.#seats()) try { ws.send(text); } catch { /* it is closing: webSocketClose follows */ }
  }
}
