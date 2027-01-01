// Names that strangers will read. Only for the server.
// shortcut: English only, and no stretched words (fuuuck). Add the swear words of your players here and their surnames to the test.

/** Rude only as a whole word: inside others they are Hancock, Scunthorpe, Takeshita, Slutskaya, Whitler, Nazir and a therapist. */
const WHOLE = new Set(`arse arsehole ass bitch bitches bullshit cock cocks cocksucker cum cunt cunts dickhead dildo fag fags hitler jizz kike nazi nazis penis
porn porno pussy rape rapist retard shit shithead shitty slut sluts tits twat vagina wank wanker whore whores`.split(/\s+/));
/** Rude wherever it stands in a word. */
const ANYWHERE = /fuck|nigger|nigga|faggot|asshole/;
/** Nobody may speak as if he were the game. Put the name of yours first. */
const OURS = /^(mygame.*|(\d*(admin|administrator|moderator|support|system|staff)\d*)+)$/;
const LETTERS: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
const bare = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i');
/** Keep it UNIQUE beside the name, or "AYSE-ISIK" plays as "Ayşe Işık". It does not tell a small l from a capital I. */
export const foldOf = (name: string) => bare(name).replace(/[ .'-]/g, '');

export function isRude(name: string): boolean {
  const words = bare(name).split(/[ .,!?'-]+/).filter(Boolean);
  if (words.every((word) => word.length === 1)) words.push(words.join(''));   // s.h.i.t, but not Stef Uckermann
  return words.flatMap((w) => [w, w.replace(/\d/g, (d) => LETTERS[d] ?? d), w.replace(/^\d+|\d+$/g, '')]).some((w) => WHOLE.has(w) || ANYWHERE.test(w));
}
/** One alphabet only, or a Cyrillic letter makes a second name that looks the same. */
export function readName(said: unknown): { name: string; wrong?: 'name' | 'rude' | 'taken' } {
  const name = String(said).normalize('NFKC').trim().replace(/ +/g, ' ').replaceAll('’', "'");
  if (!/^[\p{Script=Latin}\d][\p{Script=Latin}\d .'-]{1,15}$/u.test(name) || !/^[a-z\dßæøœłđðþ]{2,}$/.test(foldOf(name))) return { name, wrong: 'name' };
  return isRude(name) ? { name, wrong: 'rude' } : OURS.test(foldOf(name)) ? { name, wrong: 'taken' } : { name };
}
