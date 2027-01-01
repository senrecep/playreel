// Names that strangers will read. Only for the server.
// shortcut: English only, no stretched words (fuuuck), no small capitals in titles, no word of another alphabet that looks like Admin. Add the swear words of your players here and their surnames to the test.

/** Rude only as a whole word: inside others they are Hancock, Scunthorpe, Takeshita, Slutskaya, Whitler, Nazir and a therapist. */
const WHOLE = new Set(`arse arsehole ass bitch bitches bullshit cock cocks cocksucker cum cunt cunts dickhead dildo fag fags hitler jizz kike nazi nazis penis
porn porno pussy rape rapist retard shit shithead shitty slut sluts tits twat vagina wank wanker whore whores`.split(/\s+/));
/** Rude wherever it stands in a word. */
const ANYWHERE = /fuck|nigger|nigga|faggot|asshole/;
/** No name may speak as if it were the game. Titles are not held against it. Put the name of yours first. */
const OURS = /^(mygame.*|(?=.*(admin|moderator|support|system|staff))(\d*(the|team|game|official|admin|administrator|moderator|support|system|staff)\d*)+)$/;
const LETTERS: Record<string, string> = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };
const unmasked = (word: string) => word.replace(/\d/g, (d) => LETTERS[d] ?? d);
const bare = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i').replaceAll('ə', 'e');
/** Keep it UNIQUE beside the name of an account, or "AYSE-ISIK" plays as "Ayşe Işık". The hall and the rooms know only guests and allow the same name twice. It does not tell a small l from a capital I. */
export const foldOf = (name: string) => bare(name).replace(/[ .'-]/g, '');

export function isRude(name: string): boolean {
  const words = bare(name).split(/[ .,!?'-]+/).filter(Boolean);
  if (words.every((word) => word.length === 1)) words.push(words.join(''));   // s.h.i.t, but not Stef Uckermann
  return words.flatMap((w) => [w, unmasked(w), w.replace(/^\d+|\d+$/g, '')]).some((w) => WHOLE.has(w) || ANYWHERE.test(w));
}
/** As if it were the game, or in Latin letters that hide it, such as small capitals. */
export const isOurs = (name: string) => /(?![a-zßæøœłđðþ])\p{Script=Latin}/u.test(foldOf(name)) || [foldOf(name), unmasked(foldOf(name))].some((w) => OURS.test(w));
/** For an account. One alphabet only, or a Cyrillic letter makes a second name that looks the same. */
export function readName(said: unknown): { name: string; wrong?: 'name' | 'rude' | 'taken' } {
  const name = String(said).normalize('NFKC').trim().replace(/ +/g, ' ').replaceAll('’', "'");
  if (!/^[\p{Script=Latin}\d][\p{Script=Latin}\d .'-]{1,15}$/u.test(name) || !/^[a-z\dßæøœłđðþ]{2,}$/.test(foldOf(name))) return { name, wrong: 'name' };
  return isRude(name) ? { name, wrong: 'rude' } : isOurs(name) ? { name, wrong: 'taken' } : { name };
}
