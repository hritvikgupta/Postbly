import { randomBytes } from 'crypto';
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { OAuth2Client } from 'google-auth-library';
import { db } from './db';

/**
 * Sign-in with Google, and the signed-in user of each request. Ported from ~/geo-console/server/auth.ts:
 * the server-side authorization-code flow. The browser is sent to Google; Google sends it back to
 * /api/auth/google/callback with a one-time code; the server trades that code for Google's signed ID token
 * and verifies it (signature, audience, expiry) before believing any of it. A one-time state value, held in
 * a short-lived cookie, ties the callback to the browser that started it, so a forged callback cannot sign
 * anyone in. A user is matched on their Google account id (`sub`), which never changes.
 *
 * Sessions are opaque random tokens in an HTTP-only cookie, kept 30 days and extended while used. Logging
 * out deletes the row.
 *
 * Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, and <origin>/api/auth/google/callback registered as a
 * redirect URI on that Google OAuth client. The origin is PUBLIC_URL when set (on Fly, where the proxy ends
 * HTTPS), otherwise the request's own.
 */

export type User = { id: string; google_sub: string; email: string; name: string | null; picture: string | null; created_at: string };

export const SESSION_COOKIE = 'postbly_sid';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const STATE_COOKIE = 'postbly_g_state';
const NEXT_COOKIE = 'postbly_g_next';
const secure = () => process.env.NODE_ENV === 'production';

const uid = () => `u_${randomBytes(9).toString('base64url')}`;

/** The user signed in with this session token, or null. Using a session extends it. */
export function userForToken(token: string | undefined | null): User | null {
  if (!token) return null;
  const sess = db.prepare('SELECT user_id, expires_at FROM auth_sessions WHERE token = ?').get(token) as { user_id: string; expires_at: number } | undefined;
  if (!sess) return null;
  if (sess.expires_at < Date.now()) {
    db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
    return null;
  }
  db.prepare('UPDATE auth_sessions SET expires_at = ? WHERE token = ?').run(Date.now() + SESSION_TTL_MS, token);
  return (db.prepare('SELECT * FROM users WHERE id = ?').get(sess.user_id) as User | undefined) ?? null;
}

/** The session token in a raw Cookie header (for the Express routes in server.ts). */
export function tokenFromCookieHeader(header: string | undefined): string | null {
  for (const part of (header || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === SESSION_COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, picture: u.picture });

const origin = (requestUrl: string) => (process.env.PUBLIC_URL || new URL(requestUrl).origin).replace(/\/+$/, '');

function googleClient(requestUrl: string): OAuth2Client | null {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return new OAuth2Client({ clientId, clientSecret, redirectUri: `${origin(requestUrl)}/api/auth/google/callback` });
}

/** Only a path on this site, never an absolute URL someone could slip in. */
const safeNext = (raw: unknown) => {
  const next = typeof raw === 'string' ? raw : '';
  return next.startsWith('/') && !next.startsWith('//') ? next : '/app';
};

export const auth = new Hono().basePath('/api/auth');

auth.get('/google/start', (c) => {
  const client = googleClient(c.req.url);
  if (!client) return c.json({ error: 'Google sign-in is not set up on this server (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET).' }, 500);
  const state = randomBytes(24).toString('base64url');
  const short = { httpOnly: true, sameSite: 'Lax' as const, secure: secure(), path: '/', maxAge: 10 * 60 };
  setCookie(c, STATE_COOKIE, state, short);
  setCookie(c, NEXT_COOKIE, safeNext(c.req.query('next')), short);
  return c.redirect(client.generateAuthUrl({ scope: ['openid', 'email', 'profile'], state, prompt: 'select_account' }));
});

auth.get('/google/callback', async (c) => {
  const back = (reason: string) => c.redirect(`${origin(c.req.url)}/app?auth_error=${encodeURIComponent(reason)}`);
  const client = googleClient(c.req.url);
  if (!client) return back('Google sign-in is not set up on this server');
  const state = getCookie(c, STATE_COOKIE);
  const next = safeNext(getCookie(c, NEXT_COOKIE));
  deleteCookie(c, STATE_COOKIE, { path: '/' });
  deleteCookie(c, NEXT_COOKIE, { path: '/' });
  const q = c.req.query();
  if (q.error) return back(q.error === 'access_denied' ? 'Google sign-in was cancelled' : `Google said: ${q.error}`);
  if (!state || q.state !== state) return back('That sign-in link expired. Try again.');
  if (!q.code) return back('Google did not return a sign-in code');
  try {
    const { tokens } = await client.getToken(q.code);
    if (!tokens.id_token) return back('Google did not return an identity');
    const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: process.env.GOOGLE_CLIENT_ID });
    const p = ticket.getPayload();
    if (!p?.sub || !p.email || !p.email_verified) return back('Your Google account has no verified email');
    const email = p.email.trim().toLowerCase();
    let user = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(p.sub) as User | undefined;
    if (user) {
      db.prepare('UPDATE users SET email = ?, name = ?, picture = ? WHERE id = ?').run(email, p.name?.trim() || null, p.picture || null, user.id);
    } else {
      const id = uid();
      db.prepare('INSERT INTO users (id, google_sub, email, name, picture, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        id, p.sub, email, p.name?.trim() || null, p.picture || null, new Date().toISOString()
      );
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User;
      console.log(`[auth] google: created ${id} (${email})`);
    }
    const token = randomBytes(32).toString('base64url');
    db.prepare('INSERT INTO auth_sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, user.id, Date.now() + SESSION_TTL_MS);
    setCookie(c, SESSION_COOKIE, token, { httpOnly: true, sameSite: 'Lax', secure: secure(), path: '/', maxAge: SESSION_TTL_MS / 1000 });
    return c.redirect(`${origin(c.req.url)}${next}`);
  } catch (err) {
    console.warn(`[auth] google callback failed: ${(err as Error).message}`);
    return back('Google sign-in failed. Try again.');
  }
});

auth.get('/me', (c) => {
  const user = userForToken(getCookie(c, SESSION_COOKIE));
  return user ? c.json({ user: publicUser(user) }) : c.json({ error: 'Not signed in' }, 401);
});

auth.post('/logout', (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) db.prepare('DELETE FROM auth_sessions WHERE token = ?').run(token);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// expired sessions are cleared hourly; unref'd so it never holds the process open
setInterval(() => {
  try {
    db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').run(Date.now());
  } catch (err) {
    console.error('[auth] session prune failed:', err);
  }
}, 60 * 60 * 1000).unref();
