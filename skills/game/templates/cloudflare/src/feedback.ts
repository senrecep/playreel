// Feedback that is sent and kept: the text, the version of the game and the time, but not who wrote it.
import { allowed, allowedHere, human, no, random, serve, type Bindings, type Way } from './account.ts';

const ways: Record<string, Way> = {
  'POST send': async (c) => {
    const version = String(c.body.version), text = typeof c.body.text === 'string' ? c.body.text.trim() : '';
    if (!text || text.length > 4000 || !/^[\w.+-]{1,40}$/.test(version)) no(400, 'form');
    await human(c);
    await allowedHere(c, 'feedback', 20);   // or one person could use up the day of all
    await allowed(c, 'all feedback', 500);
    const id = random(16);
    await c.DB.prepare('INSERT INTO feedback (id, born, version, text) VALUES (?, ?, ?, ?)').bind(id, c.now, version, text).run();
    return { id };
  },
  /** Only who sent it has the number. */
  'POST remove': async (c) => { await c.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(String(c.body.id)).run(); },
};
export const feedback = (request: Request, env: Bindings, now = Date.now()) => serve(ways, '/api/feedback/', request, env, now);
