// For the page: signing in, and the save that goes along to the next device.
import { readSave, type Save } from '../src/rules.ts';

/** `message` is the server's word. Have a sentence for each. */
export class Refused extends Error {}
/** Not `open`: show no button. */
export const account = { open: false, site: '', mail: false, me: null as null | { id: string; mail: string | null; passkeys: { id: string; born: number }[] } };

export async function ask(path: string, body?: object): Promise<any> {
  const r = await fetch(`/api/${path}`, body && { method: 'POST', body: JSON.stringify(body) }).catch(() => null), said = await r?.json().catch(() => null);
  if (!r?.ok || !said) throw new Refused(said?.error ?? 'busy');
  return said;
}
export const refresh = () => ask('account/me').then((said) => { Object.assign(account, { open: true }, said); }, (e) => { if (e.message !== 'shut') throw e; });

/** What both had last, and what was sent since without an answer. */
export interface Base { who: string; rev: number; same: string | null; sent: string[] }
export interface Game {
  /** Null while there is nothing to lose. Leave out what runs by itself, such as a clock. */
  read(): Save | null;
  write(save: Save): void;
  /** Both have gone on. Show both and call `choose`. */
  ask(mine: Save, theirs: Save, choose: (mine: boolean) => Promise<unknown>): void;
}
const textOf = (save: unknown) => { const known = readSave(save); return known && JSON.stringify(known); };

/** The save that grew out of the other goes on. */
function decide(base: Base | null, here: string | null, there: { rev: number; text: string } | null): 'same' | 'up' | 'down' | 'ask' {
  if (!there) return here ? 'up' : 'same';
  if (here === there.text) return 'same';
  if (!here) return 'down';
  const moved = base?.same !== here, grown = !base || (base.rev !== there.rev && !base.sent.includes(there.text));
  return moved ? (grown ? 'ask' : 'up') : grown ? 'down' : 'same';
}

// Each tab has its own, or a second one would write over the first unseen.
let game: Game, base: Base | null = null, asking = 0, line = Promise.resolve('');
const remember = (b: Base | null) => { base = b; try { localStorage.setItem('account', JSON.stringify(b)); } catch { /* then the player is asked once more */ } };
const mine = () => (base?.who === account.me!.id ? base : null);
const agree = (rev: number, same: string) => { remember({ who: account.me!.id, rev, same, sent: [] }); asking = 0; return 'same'; };

async function up(rev: number): Promise<string> {
  const who = account.me!.id, text = textOf(game.read())!, old = mine() ?? { who, rev, same: null, sent: [] };
  remember({ ...old, sent: [...old.sent, text].slice(-20) });
  const r = await fetch('/api/save', { method: 'PUT', keepalive: true, body: JSON.stringify({ who, rev, data: JSON.parse(text) }) });
  if (r.status === 409) return meet(await r.json());
  if (r.status === 401) return out();
  if (!r.ok) throw new Refused('busy');
  return agree((await r.json()).rev, text);
}
const out = () => { account.me = null; asking = 0; return 'out'; };
async function meet({ who, rev, data }: { who?: string; rev: number; data: unknown }): Promise<string> {
  if (who !== account.me!.id) return out();   // another tab is somebody else now
  const theirs = readSave(data), here = game.read();
  if (rev && !theirs) return 'newer';
  const text = textOf(theirs)!, what = decide(mine(), here && textOf(here), theirs && { rev, text }), take = () => { game.write(theirs!); return agree(rev, text); };
  if (what === 'up') return up(rev);
  if (what === 'down') return take();
  if (what === 'same') return theirs ? agree(rev, text) : what;
  if (asking !== rev) game.ask(here!, theirs!, (my) => inLine(async () => (account.me?.id !== who ? 'out' : my ? up(rev) : take())));
  asking = rev;
  return what;
}
const inLine = (run: () => Promise<string>) => (line = line.then(run).catch(() => 'late'));
/** 'late': tried again later. 'newer': a newer version of the game wrote the other save, ask for a reload. `look`: also when nothing has happened here. */
export const sync = (look = false): Promise<string> => inLine(async () => {
  if (!account.me) return 'out';
  const b = mine(), here = textOf(game.read());
  if (b && !asking && !look) return here && here !== b.same ? up(b.rev) : 'same';   // the server refuses an old number
  const r = await fetch('/api/save');
  if (!r.ok) throw new Refused('busy');
  return meet(await r.json());
});
export async function follow(of: Game): Promise<void> {
  game = of;
  try { base = JSON.parse(localStorage.getItem('account') ?? 'null'); } catch { /* no memory */ }
  setInterval(() => { if (account.me) void sync(); }, 120_000);
  document.addEventListener('visibilitychange', () => { if (account.me) void sync(!document.hidden); });   // the last moment a phone gives
  const start = (): Promise<unknown> => refresh().then(() => account.me && sync(true), () => setTimeout(start, 60_000));   // no line yet
  if (base) await start();
}

const entered = async () => { await refresh(); await sync(true); };
/** An old browser does not know these calls at all. */
const device = (run: () => Promise<Credential | null>) => run().then((c) => (c as PublicKeyCredential).toJSON())
  .catch((e) => { throw new Refused(e.name === 'InvalidStateError' ? 'have' : e.name === 'NotAllowedError' ? 'cancelled' : 'passkey'); });

export async function human(box: HTMLElement): Promise<string> {
  const page = globalThis as any, src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  try {
    if (!page.turnstile) await new Promise((onload, onerror) => document.head.append(Object.assign(document.createElement('script'), { src, onload, onerror })));
    box.replaceChildren();
    return await new Promise((callback, no) => page.turnstile.render(box, { sitekey: account.site, callback, 'error-callback': no }));
  } catch { throw new Refused('human'); }
}
export const sendCode = (mail: string, human: string) => ask('account/code', { mail, human });
export const useCode = (code: string) => ask('account/enter', { code }).then(entered);
export async function useKey(): Promise<void> {
  const options = await ask('account/key-ask', {});
  await ask('account/key-enter', await device(async () => navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) })));
  await entered();
}
/** Signed in: one more passkey. A stranger, with `human`: a new account. */
export async function makeKey(human?: string): Promise<void> {
  const options = await ask('account/key-new-ask', { human });
  await ask('account/key-new', await device(async () => navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })));
  await entered();
}
const gone = () => { out(); remember(null); };
export async function leave(): Promise<void> { await sync(); await ask('account/out', {}); gone(); }
/** And what this browser had on the server as a guest. Its own copy is yours to clear. */
export const deleteAll = () => ask('account/delete', { sure: true }).then(gone).then(() => fetch('/api/save', { method: 'DELETE' }));
