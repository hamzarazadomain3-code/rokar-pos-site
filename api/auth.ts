import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyPassword, signSession } from './_helpers.js';

export const config = { runtime: 'nodejs' };

type Req = IncomingMessage & { body?: { password?: string } };

/**
 * A small, best-effort throttle on the admin login.
 *
 * Serverless instances are ephemeral, so this map resets on a cold start and is
 * per-instance rather than global — it cannot replace a real rate limiter. What
 * it does buy is that a single warm instance refuses to answer an unlimited
 * stream of guesses, and every failure also costs the attacker a 350 ms pause,
 * which turns a fast offline dictionary into a slow, noisy one.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (first || '').split(',')[0].trim() || 'unknown';
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }

  const body = (req as Req).body;
  if (!body || typeof body.password !== 'string') {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'password required' }));
    return;
  }

  const ip = clientIp(req);
  const now = Date.now();
  const entry = attempts.get(ip);

  if (entry && now < entry.resetAt && entry.count >= MAX_ATTEMPTS) {
    res.statusCode = 429;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
    res.end(JSON.stringify({ error: 'Too many attempts. Try again later.' }));
    return;
  }

  if (!verifyPassword(body.password)) {
    attempts.set(
      ip,
      entry && now < entry.resetAt
        ? { count: entry.count + 1, resetAt: entry.resetAt }
        : { count: 1, resetAt: now + WINDOW_MS },
    );
    // Keep the map bounded on a long-lived instance.
    if (attempts.size > 1000) attempts.clear();

    await new Promise((resolve) => setTimeout(resolve, 350));
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Wrong password' }));
    return;
  }

  attempts.delete(ip);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ ok: true, token: signSession() }));
}
