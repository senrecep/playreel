// One object per room. It alone knows where everybody is: a client asks to move, the room decides.
import { DurableObject } from 'cloudflare:workers';
import { GAMES } from './games.ts';
import { allow, prune, type Book } from './limits.ts';
import { FIRST, TRIES, isWord, lockOf, opens, readPlayer, readSetup, startOf, whoGoes, type Lock, type Row, type Setup, type Start } from './lobby.ts';
import { begin, dueAt, pause, resume, runs, seenBy, step, type Game, type Match } from './match.ts';
import { RULES, canMove, reachNow } from './rules.ts';

/** Kept on the socket while the room sleeps, and stored with its limits when the player goes. Seat 0 waits at the door. The address is known only while the line stands. */
interface Seat { player: string; name: string; seat: number; x: number; y: number; left: number; at: number; stored: number; second: number; count: number; minute: number; words: number; address?: string }
/** The rest, in one stored row. `gone`: when a seat was left. */
interface Kept {
  code: string; setup: Setup; lock: Lock | null; host: number; ready: number[]; start: Start | null; match: Match | null;
  tries: Book; invited: string[]; gone: Record<number, number>; seats: number; empty: number; seen: number; posted: string;
}
const fresh = (): Kept => ({ code: '', setup: FIRST, lock: null, host: 0, ready: [], start: null, match: null, tries: {}, invited: [], gone: {}, seats: 0, empty: 0, seen: 0, posted: 'null' });

const SEND_MS = 50;         // moves are collected and sent 20 times a second, and only while somebody moves
const STORE_MS = 5000;      // every written row counts, so a position is stored now and then, not with every step
const MESSAGES = 20;        // a second from one person in the long run
const AT_ONCE = 300;        // a line that hung for 25 s brings all its moves at once
const MAX_WORDS = 60;       // in one minute: all but a move may write a row
const GRACE_MS = 15_000;    // who loses the line stays so long in the match

export class Room extends DurableObject<Env> {
  #moves = new Map<number, [number, number, number]>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  #kept: Kept;
  #news = false;
  #told = new WeakMap<WebSocket, string>();
  #alarm = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#kept = ctx.storage.kv.get<Kept>('room') ?? fresh();
    // Answered without waking the room. The client uses it to notice a dead line.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  fetch(request: Request) {
    const { 0: client, 1: ws } = new WebSocketPair(), k = this.#kept, now = Date.now(), url = new URL(request.url);
    this.ctx.acceptWebSocket(ws);   // not ws.accept(): that one would keep the room awake and paid for
    const player = request.headers.get('x-player')!, old = this.#stored(player);
    const me: Seat = { player, name: readPlayer(url.searchParams.get('name')), seat: 0, ...RULES.start, left: RULES.reach, at: now, stored: now, second: 0, count: 0, minute: 0, words: 0, address: request.headers.get('x-address')! };
    k.code = url.pathname.split('/').pop()!;
    if (!k.lock || old || k.invited.includes(player)) this.#join(ws, me);   // who was in before needs no password
    else {
      const door = this.#all().filter(([, s]) => !s.seat).map(([other, s]) => ({ ...s, other }));
      for (const { other, player: who } of whoGoes(door, { ...me, other: ws })) this.#leave(other, who === player ? 'opened elsewhere' : 'full');
      ws.serializeAttachment(me);
      ws.send('{"t":"word"}');
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  #stored(player: string) { return this.ctx.storage.kv.get<Seat>(`p:${player}`); }

  #join(ws: WebSocket, me: Seat) {
    const k = this.#kept, now = Date.now();
    if (k.match && !this.#seats().length) this.#settle(now);   // the server fell and nobody saw them go
    for (const [other, s] of this.#seats()) if (s.player === me.player) this.#leave(other, 'opened elsewhere', false);
    const old = this.#stored(me.player), here = this.#here(now);
    if (!(old && here.includes(old.seat)) && here.length >= k.setup.seats) return this.#leave(ws, 'full');
    if (!old && !k.setup.late && runs(k.match)) return this.#leave(ws, 'begun');
    me = old ? { ...old, name: me.name, left: reachNow(old.left, now - old.at), at: now, stored: now, address: me.address } : { ...me, seat: ++k.seats };
    delete k.gone[me.seat];
    ws.serializeAttachment(me);
    this.#store(me);
    ws.send(JSON.stringify({ t: 'welcome', seat: me.seat, x: me.x, y: me.y, others: this.#seats().filter(([o]) => o !== ws).map(([, s]) => [s.seat, s.x, s.y]) }));
    this.#moved(me);
    this.#settle(now);
  }

  webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    const me = ws.deserializeAttachment() as Seat | null, now = Date.now();
    if (!me) return;
    me.count = Math.max(0, me.count - (now - me.second) / 1000 * MESSAGES) + 1;
    me.second = now;
    if (me.count > AT_ONCE || typeof text !== 'string' || text.length > 300) return this.#leave(ws, 'too many messages');
    let m: any;
    try { m = JSON.parse(text); } catch { return this.#leave(ws, 'not a message'); }
    if (m?.t !== undefined) {
      if (now - me.minute >= 60_000) { me.minute = now; me.words = 0; }
      if (++me.words > MAX_WORDS) return this.#leave(ws, 'too many messages');
    }
    ws.serializeAttachment(me);
    if (!me.seat) return m?.t === 'word' ? this.#knock(ws, me, m.word, now) : undefined;   // a move at the door is no try
    return m?.t === undefined ? this.#move(ws, me, m, now) : this.#hear(me, m, now);
  }

  async #knock(ws: WebSocket, me: Seat, word: unknown, now: number) {
    const k = this.#kept;
    if (!allow(k.tries, me.player, now, TRIES.own, 60_000) || !allow(k.tries, me.address!, now, TRIES.home, 60_000) || !allow(k.tries, 'all', now, TRIES.all, 60_000)) return this.#leave(ws, 'too many tries');
    this.#settle(now);   // it stores the tries, and wakes up to forget them
    const open = !k.lock || await opens(k.lock, word);
    if (ws.deserializeAttachment()?.seat !== 0) return;   // gone meanwhile, or in by a second click
    if (open) this.#join(ws, me);
    else ws.send('{"t":"word"}');
  }

  #move(ws: WebSocket, me: Seat, m: any, now: number) {
    const { match } = this.#kept, to = { x: m?.x, y: m?.y }, game: Game | null = match?.phase === 'round' && match.seats.includes(me.seat) ? GAMES[match.game] : null;
    me.left = reachNow(me.left, now - me.at);
    me.at = now;
    if (!canMove(me, to, game?.trusts ? Infinity : me.left)) {
      ws.send(JSON.stringify({ t: 'back', x: me.x, y: me.y }));
      return ws.serializeAttachment(me);
    }
    me.left = Math.max(0, me.left - Math.hypot(to.x - me.x, to.y - me.y));
    Object.assign(me, to);
    this.#moved(me);
    if (now - me.stored > STORE_MS) { me.stored = now; this.#store(me); }
    ws.serializeAttachment(me);
    if (game?.moved?.(match!.state, me.seat, me)) this.#settle(now);
  }

  async #hear(me: Seat, m: any, now: number) {
    const k = this.#kept;
    if (m.t === 'act' && k.match?.phase === 'round' && k.match.seats.includes(me.seat)) (GAMES[k.match.game] as Game).act?.(k.match.state, me.seat, m.what, me);
    else if (m.t === 'ready') k.ready = [...k.ready.filter((s) => s !== me.seat), ...(m.on === true ? [me.seat] : [])];
    else if (m.t === 'set' && me.seat === k.host) {
      const setup = readSetup(m), lock = isWord(m.word) ? await lockOf(m.word) : m.word === null ? null : k.lock;
      if (m.word != null && !isWord(m.word)) return;   // or the host believes in a lock that is not there
      if (!setup || runs(k.match)) return;   // it may have begun meanwhile
      Object.assign(k, { setup, lock, ready: [], start: null });
    } else return;
    this.#settle(now);
  }

  /** From the hall: this friend needs no password. Only who is inside may say so. */
  invite(from: string, to: string): boolean {
    const k = this.#kept, inside = this.#seats().some(([, s]) => s.player === from);
    if (inside) { k.invited = [...k.invited.slice(-49), to]; this.ctx.storage.kv.put('room', k); }
    return inside;
  }

  webSocketClose(ws: WebSocket) { this.#leave(ws); }
  webSocketError(ws: WebSocket) { this.#leave(ws); }

  /** Alarms can run twice and can come while people play. Both are harmless here. */
  async alarm() {
    const now = Date.now(), { empty, code } = this.#kept;
    this.#alarm = 0;
    if (this.#seats().length || !empty || now < empty + this.#keep()) return this.#settle(now);
    await this.env.HALL.getByName('hall').post(code, null);   // if the last word to the hall was lost
    await this.ctx.storage.deleteAll();   // otherwise every room ever opened is stored for ever
    this.#kept = { ...fresh(), code };
  }
  #keep() { return Number(this.env.KEEP_ROOM_HOURS) * 3_600_000; }

  /** Does it begin, is it over, what is stored, when to wake up. */
  #settle(now: number) {
    const k = this.#kept, seats = this.#seats().map(([, s]) => s.seat).sort((a, b) => a - b), here = this.#here(now);
    if (!here.includes(k.host)) k.host = seats[0] ?? 0;
    if (seats.length) {
      k.empty = 0;
      if (k.match) {
        // The first one back waits for the others.
        if (k.match.left !== undefined) for (const s of k.match.seats) if (!here.includes(s)) { k.gone[s] = now; here.push(s); }
        resume(k.match, now);
        step(k.match, here, now);
      }
    } else {
      if (k.match) pause(k.match, k.seen);
      k.empty ||= now;
    }
    k.ready = runs(k.match) ? [] : k.ready.filter((s) => seats.includes(s));
    k.start = startOf(k.start, k.ready, seats, GAMES[k.setup.game].least, now);
    if (k.start && now >= k.start.at) {
      k.match = begin(k.setup.game, seats, now);
      Object.assign(k, { ready: [], start: null });
    }
    const due = Math.min(k.start?.at ?? Infinity, dueAt(k.match), ...Object.values(k.gone).map((at) => at + GRACE_MS).filter((at) => at > now));
    prune(k.tries, now, 60_000);
    const forget = Math.min(...Object.values(k.tries).flat()) + 60_000;   // who tried a word, and from where
    const wake = Math.min(forget, k.empty ? k.empty + this.#keep() : due < Infinity ? due : now + this.#keep());   // the last: all lines lost without a word
    if (wake !== this.#alarm) void this.ctx.storage.setAlarm(this.#alarm = wake);
    k.seen = now;
    this.#post();
    this.ctx.storage.kv.put('room', k);
    this.#news = true;
    this.#later();
  }

  /** The row in the hall. Each call is counted, so only when it changed. */
  #post() {
    const k = this.#kept, all = this.#seats(), people = all.length, [, host] = all.find(([, s]) => s.seat === k.host) ?? all[0] ?? [], { title, seats, game, listed, late } = k.setup;
    const row: Row | null = listed && people ? { title, game, people, seats, locked: !!k.lock, open: people < seats && (late || !runs(k.match)), from: host?.address } : null, text = JSON.stringify(row);
    if (text === k.posted) return;
    k.posted = text;
    this.ctx.waitUntil(this.env.HALL.getByName('hall').post(k.code, row).catch(() => { k.posted = ''; }));
  }

  /** A socket without an attachment has been sent away. */
  #all() { return this.ctx.getWebSockets().map((ws) => [ws, ws.deserializeAttachment()] as [WebSocket, Seat | null]).filter((pair): pair is [WebSocket, Seat] => !!pair[1]); }
  #seats() { return this.#all().filter(([, s]) => s.seat); }
  /** With those who lost the line a moment ago. */
  #here(now: number) {
    return [...this.#seats().map(([, s]) => s.seat), ...Object.entries(this.#kept.gone).filter(([, at]) => now - at < GRACE_MS).map(([seat]) => +seat)];
  }
  #store(s: Seat) { this.ctx.storage.kv.put(`p:${s.player}`, { ...s, address: undefined }); }

  /** The reason goes as a message: the close event with its code can reach a page many seconds later. */
  #leave(ws: WebSocket, why?: string, settle = true) {
    const me = ws.deserializeAttachment() as Seat | null, now = Date.now();
    ws.serializeAttachment(null);
    if (me?.seat) {
      this.#store(me);
      this.#kept.gone[me.seat] = this.#kept.seen = now;
      this.#moves.delete(me.seat);
      this.#send({ t: 'left', seat: me.seat });
      if (settle) this.#settle(now);
    }
    try {
      if (why) ws.send(JSON.stringify({ t: 'end', why }));
      ws.close();
    } catch { /* the line was already dead */ }
  }

  #moved({ seat, x, y }: Seat) {
    this.#moves.set(seat, [seat, x, y]);
    this.#later();
  }
  /** A timer only while there is something to send. A running timer or interval keeps the room awake and paid for. */
  #later() {
    this.#timer ??= setTimeout(() => {
      this.#timer = undefined;
      const now = Date.now();
      if (this.#moves.size) this.#send({ t: 'moves', at: now, moves: [...this.#moves.values()] });
      this.#moves.clear();
      if (this.#news) this.#tell(now);
      this.#news = false;
    }, SEND_MS);
  }
  /** A letter for each, and only when it is a new one. */
  #tell(now: number) {
    const { setup, lock, host, ready, start, match } = this.#kept, all = this.#seats(), people = all.map(([, s]) => [s.seat, s.name]);
    for (const [ws, me] of all) {
      const text = JSON.stringify({ ...setup, locked: !!lock, host, ready, begins: start?.at ?? 0, people, match: match && seenBy(match, me.seat) });
      if (this.#told.get(ws) === text) continue;
      this.#told.set(ws, text);
      try { ws.send(`{"t":"room","now":${now},${text.slice(1)}`); } catch { /* it is closing: webSocketClose follows */ }
    }
  }
  #send(message: unknown) {
    const text = JSON.stringify(message);
    for (const [ws] of this.#seats()) try { ws.send(text); } catch { /* it is closing: webSocketClose follows */ }
  }
}
