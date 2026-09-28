import fs from 'fs';
import path from 'path';
import { Composio } from '@composio/core';

/**
 * The brand's social accounts, through Composio (docs.composio.dev). Each brand is one Composio user
 * (`postbly-<brandId>`), so the LinkedIn, X, Instagram and Facebook it connects are its own: a Max account's
 * two brands post from two sets of accounts. Composio holds the OAuth tokens; we keep only the brand's
 * session id. Same shape as ~/personal-agent/server/accounts/composio.ts: one session per user, reused by id,
 * no Composio sandbox and no in-session connection tools — connecting goes through our own settings.
 *
 * Toolkit facts (read 2026-09-27): X has no Composio-managed OAuth app since 2026-02-12, so it needs our own
 * X developer app as a custom auth config (COMPOSIO_TWITTER_AUTH_CONFIG); Instagram takes Business/Creator
 * accounts only; Facebook posts to Pages only.
 */

export const SOCIAL_TOOLKITS = [
  { slug: 'linkedin', name: 'LinkedIn' },
  { slug: 'twitter', name: 'X' },
  { slug: 'instagram', name: 'Instagram' },
  { slug: 'facebook', name: 'Facebook' },
] as const;
export type SocialToolkit = (typeof SOCIAL_TOOLKITS)[number]['slug'];

let client: Composio | null = null;
function composio(): Composio {
  const apiKey = process.env.COMPOSIO_API_KEY;
  if (!apiKey) throw new Error('COMPOSIO_API_KEY is not set: social accounts are unavailable');
  client ??= new Composio({ apiKey });
  return client;
}

/** An error with its cause chain: the SDK wraps the API's own message in `cause`. */
export function describeError(error: unknown): string {
  const parts: string[] = [];
  for (let e: unknown = error, depth = 0; e && depth < 5; e = (e as { cause?: unknown }).cause, depth++) {
    const body = (e as { error?: { error?: { message?: unknown } } }).error?.error?.message;
    const message = typeof body === 'string' ? body : e instanceof Error ? e.message : String(e);
    if (message && !parts.includes(message)) parts.push(message);
  }
  return parts.join(' — ').slice(0, 800);
}

// ---------- the brand's session ----------

type Session = Awaited<ReturnType<Composio['sessions']['create']>>;

export const composioUser = (brandId: string) => `postbly-${brandId}`;
const sessionFile = (brandId: string) => path.resolve('.data', 'brands', brandId, 'composio-session.json');
const sessions = new Map<string, Promise<Session>>();

// our own auth configs, where a toolkit has one (X must; the others use Composio's managed apps)
function authConfigs(): Record<string, string> {
  const twitter = process.env.COMPOSIO_TWITTER_AUTH_CONFIG;
  return twitter ? { twitter } : {};
}

async function openSession(brandId: string): Promise<Session> {
  const file = sessionFile(brandId);
  const saved = fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { id?: string }).id : undefined;
  if (saved) {
    try {
      const session = await composio().sessions.use(saved);
      // our own auth configs set after the session was made (X's, once it exists) are applied to it
      const configs = authConfigs();
      if (Object.keys(configs).length) await session.update({ authConfigs: configs });
      return session;
    } catch (error) {
      // a session Composio no longer has is replaced; anything else is a real failure
      if ((error as { status?: number }).status !== 404) throw new Error(`Composio session: ${describeError(error)}`);
    }
  }
  const configs = authConfigs();
  const session = await composio().sessions.create(composioUser(brandId), {
    manageConnections: false,
    sandbox: { enable: false },
    ...(Object.keys(configs).length ? { authConfigs: configs } : {}),
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ id: session.sessionId, createdAt: new Date().toISOString() }, null, 2));
  return session;
}

function sessionFor(brandId: string): Promise<Session> {
  let pending = sessions.get(brandId);
  if (!pending) {
    pending = openSession(brandId);
    sessions.set(brandId, pending);
    pending.catch(() => sessions.delete(brandId));
  }
  return pending;
}

// ---------- connections ----------

export type Connection = { toolkit: string; connectedAccountId: string; status: string };

/** The brand's connected social accounts, as its session sees them. */
export async function listConnections(brandId: string): Promise<Connection[]> {
  const session = await sessionFor(brandId);
  const out: Connection[] = [];
  let cursor: string | undefined;
  do {
    const page = await session.toolkits({ isConnected: true, cursor });
    for (const item of page.items) {
      const account = item.connection?.connectedAccount;
      if (account) out.push({ toolkit: item.slug.toLowerCase(), connectedAccountId: account.id, status: account.status.toUpperCase() });
    }
    cursor = page.cursor;
  } while (cursor);
  return out;
}

/** A sign-in link for one of the brand's accounts; after signing in the person lands on `callbackUrl`. */
export async function connectLink(toolkit: SocialToolkit, brandId: string, callbackUrl: string): Promise<string> {
  if (toolkit === 'twitter' && !process.env.COMPOSIO_TWITTER_AUTH_CONFIG)
    throw new Error('X needs our own X developer app: Composio no longer provides one (since 12 Feb 2026). Set COMPOSIO_TWITTER_AUTH_CONFIG.');
  const session = await sessionFor(brandId);
  const request = await session.authorize(toolkit, { callbackUrl }).catch((error) => {
    throw new Error(`Connecting ${toolkit} failed: ${describeError(error)}`);
  });
  if (!request.redirectUrl) throw new Error(`Composio returned no sign-in link for ${toolkit}`);
  return request.redirectUrl;
}

export async function disconnect(toolkit: SocialToolkit, brandId: string): Promise<boolean> {
  const conn = (await listConnections(brandId)).find((c) => c.toolkit === toolkit);
  if (!conn) return false;
  await composio().connectedAccounts.delete(conn.connectedAccountId);
  return true;
}

// ---------- running a tool ----------

/** Runs one Composio tool (e.g. LINKEDIN_CREATE_LINKED_IN_POST) with the brand's connected account. */
export async function runTool(slug: string, args: Record<string, unknown>, brandId: string): Promise<unknown> {
  const session = await sessionFor(brandId);
  const result = await session.execute(slug.toUpperCase(), args).catch((error) => {
    throw new Error(describeError(error));
  });
  if (result.error) throw new Error(result.error);
  return result.data;
}
