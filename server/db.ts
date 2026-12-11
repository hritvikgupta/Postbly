import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

// Everything the user makes in the app lives here: the settings chosen at
// onboarding, every chat session, what was said in it (as the page shows it
// and as the model needs it), and every post the pipeline produced.

const DB_PATH = path.join(process.cwd(), '.data', 'native.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
-- what the page shows, in order: the user's messages, the agent's text, its steps, the posts it made
CREATE TABLE IF NOT EXISTS timeline (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS timeline_by_session ON timeline(session_id, id);
-- what the model needs next turn: its own messages verbatim, tool calls and results included
CREATE TABLE IF NOT EXISTS model_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  message    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS model_messages_by_session ON model_messages(session_id, id);
CREATE TABLE IF NOT EXISTS posts (
  id         TEXT PRIMARY KEY,
  brand_id   TEXT NOT NULL,
  session_id TEXT,
  created_at TEXT NOT NULL,
  format     TEXT NOT NULL,
  slides     INTEGER NOT NULL,
  platforms  TEXT NOT NULL,
  caption    TEXT NOT NULL,
  headlines  TEXT NOT NULL,
  files      TEXT NOT NULL,
  brief      TEXT,
  why        TEXT,
  sells      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS posts_by_brand ON posts(brand_id, created_at);
-- screenshots of the brand's own product the user uploaded, for videos; used only once approved
CREATE TABLE IF NOT EXISTS screens (
  id         TEXT PRIMARY KEY,
  brand_id   TEXT NOT NULL,
  file       TEXT NOT NULL,
  label      TEXT NOT NULL,
  width      INTEGER NOT NULL,
  height     INTEGER NOT NULL,
  targets    TEXT NOT NULL,
  approved   INTEGER NOT NULL DEFAULT 0,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS screens_by_brand ON screens(brand_id, position);
-- the account: its plan, the credits left in this month, and which of its brands is open
CREATE TABLE IF NOT EXISTS account (
  id           INTEGER PRIMARY KEY CHECK (id = 1),
  plan         TEXT NOT NULL,
  credits_left INTEGER NOT NULL,
  period_start TEXT NOT NULL,
  period_end   TEXT NOT NULL,
  active_slot  INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL
);
-- the account's brands, one per slot (Pro has one, Max two): the website and the brand learned from it
CREATE TABLE IF NOT EXISTS account_brands (
  slot        INTEGER PRIMARY KEY,
  website_url TEXT NOT NULL DEFAULT '',
  brand_id    TEXT,
  status      TEXT NOT NULL DEFAULT 'none',
  error       TEXT NOT NULL DEFAULT '',
  added_at    TEXT NOT NULL
);
-- every credit taken (negative) or given (positive), with the balance after it
CREATE TABLE IF NOT EXISTS credit_ledger (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL,
  credits INTEGER NOT NULL,
  what    TEXT NOT NULL,
  ref     TEXT NOT NULL,
  balance INTEGER NOT NULL
);
`);

// a chat belongs to the brand it was started for
if (!(db.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>).some((c) => c.name === 'brand_id')) db.exec('ALTER TABLE sessions ADD COLUMN brand_id TEXT');

// People sign in with Google (server/auth.ts). Each user has their own account: plan, credits and brands.
// The `account` and `account_brands` tables above are from before sign-in (one account per app); the first
// user to sign in takes them over (server/account.ts).
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email      TEXT NOT NULL,
  name       TEXT,
  picture    TEXT,
  created_at TEXT NOT NULL
);
-- a signed-in browser: an opaque random token in an HTTP-only cookie
CREATE TABLE IF NOT EXISTS auth_sessions (
  token      TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS user_accounts (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan         TEXT NOT NULL,
  credits_left INTEGER NOT NULL,
  period_start TEXT NOT NULL,
  period_end   TEXT NOT NULL,
  active_slot  INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS user_brands (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot        INTEGER NOT NULL,
  website_url TEXT NOT NULL DEFAULT '',
  brand_id    TEXT,
  status      TEXT NOT NULL DEFAULT 'none',
  error       TEXT NOT NULL DEFAULT '',
  added_at    TEXT NOT NULL,
  PRIMARY KEY (user_id, slot)
);
CREATE INDEX IF NOT EXISTS user_brands_by_brand ON user_brands(brand_id);
`);
if (!(db.prepare('PRAGMA table_info(credit_ledger)').all() as Array<{ name: string }>).some((c) => c.name === 'user_id')) db.exec('ALTER TABLE credit_ledger ADD COLUMN user_id TEXT');

const now = () => new Date().toISOString();

// ---------- settings ----------

export function getSetting(key: string): string {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row?.value ?? '';
}

export function setSetting(key: string, value: string): void {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);
}

// ---------- sessions ----------

export interface SessionRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  brand_id: string | null;
}

export function listSessions(brandId: string): SessionRow[] {
  return db.prepare('SELECT * FROM sessions WHERE brand_id = ? ORDER BY updated_at DESC').all(brandId) as SessionRow[];
}

export function getSession(id: string): SessionRow | undefined {
  return db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as SessionRow | undefined;
}

export function createSession(brandId: string, title = 'New chat'): SessionRow {
  const row = { id: `ses_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, title, created_at: now(), updated_at: now(), brand_id: brandId };
  db.prepare('INSERT INTO sessions (id, title, created_at, updated_at, brand_id) VALUES (@id, @title, @created_at, @updated_at, @brand_id)').run(row);
  return row;
}

export function touchSession(id: string, title?: string): void {
  if (title) db.prepare('UPDATE sessions SET title = ?, updated_at = ? WHERE id = ?').run(title, now(), id);
  else db.prepare('UPDATE sessions SET updated_at = ? WHERE id = ?').run(now(), id);
}

export function deleteSession(id: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
}

// ---------- timeline (what the page shows) ----------

export type TimelineKind = 'user' | 'assistant' | 'tool' | 'post' | 'error' | 'screens';

export function addTimeline(sessionId: string, kind: TimelineKind, data: unknown): number {
  const r = db.prepare('INSERT INTO timeline (session_id, kind, data, created_at) VALUES (?, ?, ?, ?)').run(sessionId, kind, JSON.stringify(data), now());
  return Number(r.lastInsertRowid);
}

// A tool row is written when the call starts and completed when it returns.
export function updateTimeline(id: number, data: unknown): void {
  db.prepare('UPDATE timeline SET data = ? WHERE id = ?').run(JSON.stringify(data), id);
}
export function getTimeline(sessionId: string): Array<{ id: number; kind: TimelineKind; data: unknown; created_at: string }> {
  return (db.prepare('SELECT * FROM timeline WHERE session_id = ? ORDER BY id').all(sessionId) as Array<{ id: number; kind: TimelineKind; data: string; created_at: string }>).map(
    (r) => ({ ...r, data: JSON.parse(r.data) })
  );
}

// ---------- model messages (what the agent reads back) ----------

export function getModelMessages(sessionId: string): unknown[] {
  return (db.prepare('SELECT message FROM model_messages WHERE session_id = ? ORDER BY id').all(sessionId) as Array<{ message: string }>).map((r) =>
    JSON.parse(r.message)
  );
}

export function addModelMessages(sessionId: string, messages: unknown[]): void {
  const insert = db.prepare('INSERT INTO model_messages (session_id, message) VALUES (?, ?)');
  db.transaction((ms: unknown[]) => ms.forEach((m) => insert.run(sessionId, JSON.stringify(m))))(messages);
}

// ---------- posts ----------

export interface PostRow {
  id: string;
  brand_id: string;
  session_id: string | null;
  created_at: string;
  format: string;
  slides: number;
  platforms: string;
  caption: string;
  headlines: string;
  files: string;
  brief: string | null;
  why: string | null;
  sells: number;
}

export function savePost(row: PostRow): void {
  db.prepare(
    `INSERT INTO posts (id, brand_id, session_id, created_at, format, slides, platforms, caption, headlines, files, brief, why, sells)
     VALUES (@id, @brand_id, @session_id, @created_at, @format, @slides, @platforms, @caption, @headlines, @files, @brief, @why, @sells)
     ON CONFLICT(id) DO NOTHING`
  ).run(row);
}

export function listPosts(brandId: string): PostRow[] {
  return db.prepare('SELECT * FROM posts WHERE brand_id = ? ORDER BY created_at DESC').all(brandId) as PostRow[];
}

// ---------- product screens (uploaded screenshots of the brand's own product) ----------

export interface ScreenRow {
  id: string;
  brand_id: string;
  file: string;
  label: string;
  width: number;
  height: number;
  targets: string;
  approved: number;
  position: number;
  created_at: string;
}

export function addScreen(row: ScreenRow): void {
  db.prepare(
    'INSERT INTO screens (id, brand_id, file, label, width, height, targets, approved, position, created_at) VALUES (@id, @brand_id, @file, @label, @width, @height, @targets, @approved, @position, @created_at)'
  ).run(row);
}
export function listScreens(brandId: string): ScreenRow[] {
  return db.prepare('SELECT * FROM screens WHERE brand_id = ? ORDER BY position, created_at').all(brandId) as ScreenRow[];
}
export function getScreen(id: string): ScreenRow | undefined {
  return db.prepare('SELECT * FROM screens WHERE id = ?').get(id) as ScreenRow | undefined;
}
export function updateScreen(id: string, patch: Partial<Pick<ScreenRow, 'label' | 'approved' | 'position'>>): void {
  const cur = getScreen(id);
  if (!cur) return;
  const next = { ...cur, ...patch };
  db.prepare('UPDATE screens SET label = ?, approved = ?, position = ? WHERE id = ?').run(next.label, next.approved, next.position, id);
}
export function deleteScreen(id: string): void {
  db.prepare('DELETE FROM screens WHERE id = ?').run(id);
}
