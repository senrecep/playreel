// Feedback that is sent and kept: the text, the version of the game and the time, but not who wrote it.
import { LIMITS, allowed, allowedHere, human, no, random, serve, type Bindings, type Way } from './account.ts';

const ways: Record<string, Way> = {
  'POST send': async (c) => {
    // You read this in a terminal: control characters are commands there.
    const version = String(c.body.version), text = typeof c.body.text === 'string' ? c.body.text.replace(/[^\P{Cc}\n]/gu, '').trim() : '';
    if (!text || text.length > 4000 || !/^[\w.+-]{1,40}$/.test(version)) no(400, 'form');
    await human(c);
    await allowedHere(c, 'feedback', LIMITS.feedbacksHere);
    await allowed(c, 'all feedback', LIMITS.feedbacks);
    const id = random(16);
    await c.DB.prepare('INSERT INTO feedback (id, born, version, text) VALUES (?, ?, ?, ?)').bind(id, c.now, version, text).run();
    return { id };
  },
  /** Only who sent it has the number. */
  'POST remove': async (c) => { await c.DB.prepare('DELETE FROM feedback WHERE id = ?').bind(String(c.body.id)).run(); },
};
export const feedback = (request: Request, env: Bindings, now = Date.now()) => serve(ways, '/api/feedback/', request, env, now);
