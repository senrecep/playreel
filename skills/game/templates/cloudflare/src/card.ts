// Points of a guest: the browser keeps them and the server signs them, so a level needs no account and no row.
// Only for what never goes down: an old card stays true, and spent coins would come back with it.
/** `player` is the id from whoIs in worker.ts, so a card in another browser is worth nothing. */
const words = (player: string, points: number) => new TextEncoder().encode(`points ${player} ${points}`);
const keyOf = (secret: string) => crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

/** Sign only what the server has counted itself. */
export async function signCard(player: string, points: number, secret: string): Promise<string> {
  return `${points}.${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', await keyOf(secret), words(player, points)))))}`;
}
/** 0 for a card that is forged or of somebody else, and without the secret LEVEL_KEY. */
export async function believeCard(card: unknown, player: string, secret: string | undefined): Promise<number> {
  const [, points, mac] = /^(\d{1,15})\.([\w+/]{43}=)$/.exec(String(card)) ?? [];
  return secret && mac && await crypto.subtle.verify('HMAC', await keyOf(secret), Uint8Array.from(atob(mac), (c) => c.charCodeAt(0)), words(player, +points)) ? +points : 0;
}
