import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { HttpError } from './httpError';
import { decrypt, encrypt, mask } from './secrets';
import * as claudeOauth from './claudeOauth';
import dotenv from 'dotenv';
import { runPrime } from './runPrime';

dotenv.config({ path: path.resolve(import.meta.dirname, '..', '.env.local') });

/**
 * Postbly's video service: Prime Agent (~/Downloads/prime-agent) makes HyperFrames videos, on an OpenRouter model.
 *
 *   POST /jobs            Postbly sends a video request: the user's ask, the brand, and the prepared
 *                         HyperFrames project (frame.md theme, capture/ with the brand's material and
 *                         assets). Queued; at most MAX_SESSIONS Claude sessions run at once.
 *   → callbackUrl         the service POSTs { jobId, status: 'progress', label } while Claude works and
 *                         { jobId, status: 'done', video, poster } | { status: 'error', error } at the end.
 *   GET  /jobs/:id        the job's state
 *   GET  /jobs/:id/renders/<file>   the rendered files
 *   GET  /auth, POST /auth/start, POST /auth/finish   connect a Claude subscription (Agentline's flow)
 *
 * The HyperFrames skills are installed once in CLAUDE_HOME/skills; every session reads them from there.
 */

const PORT = Number(process.env.VIDEO_SERVICE_PORT || 9000);
const MAX_SESSIONS = Number(process.env.VIDEO_MAX_SESSIONS || 5);
const MODEL = process.env.VIDEO_MODEL || 'xiaomi/mimo-v2.6-flash';
const THINKING = process.env.VIDEO_THINKING || 'low';
const TIMEOUT_MS = Number(process.env.VIDEO_JOB_TIMEOUT_MIN || 60) * 60_000;
const ROOT = path.resolve(import.meta.dirname, '.data');
const JOBS = path.join(ROOT, 'jobs');
const CLAUDE_HOME = path.join(ROOT, 'claude-home');
const SKILLS = path.join(CLAUDE_HOME, 'skills');
const CREDENTIAL = path.join(ROOT, 'claude-credential');
const SKILLS_SOURCE = process.env.HYPERFRAMES_SKILLS_DIR || path.resolve(import.meta.dirname, '..', 'server', 'video', 'agent', '.agents', 'skills');

fs.mkdirSync(JOBS, { recursive: true });

// ---------- the HyperFrames skills, installed once ----------

if (!fs.existsSync(SKILLS)) {
  if (!fs.existsSync(SKILLS_SOURCE)) throw new Error(`HyperFrames skills not found at ${SKILLS_SOURCE} (set HYPERFRAMES_SKILLS_DIR)`);
  fs.cpSync(SKILLS_SOURCE, SKILLS, { recursive: true, dereference: true });
  console.log(`[video-service] installed HyperFrames skills → ${SKILLS}`);
}

// ---------- the Claude credential (Agentline's architecture: subscription OAuth or an API key) ----------

type Credential = { method: 'api-key'; token: string; hint: string } | { method: 'oauth'; tokens: claudeOauth.ClaudeTokens; hint: string };

const readCredential = (): Credential | null => {
  if (!fs.existsSync(CREDENTIAL)) return null;
  const raw = decrypt(fs.readFileSync(CREDENTIAL, 'utf8'));
  try {
    return raw ? (JSON.parse(raw) as Credential) : null;
  } catch {
    return null;
  }
};
const saveCredential = (c: Credential) => fs.writeFileSync(CREDENTIAL, encrypt(JSON.stringify(c)), { mode: 0o600 });

// The env a session needs: the credential in the variable the CLI reads. Refreshes a subscription
// token that expires within a minute and stores the new pair.
async function claudeEnv(): Promise<Record<string, string>> {
  const cred = readCredential();
  if (!cred) {
    if (process.env.VIDEO_ANTHROPIC_API_KEY) return { ANTHROPIC_API_KEY: process.env.VIDEO_ANTHROPIC_API_KEY };
    throw new Error('Claude is not connected to the video service. Run: npm run video-service:login');
  }
  if (cred.method === 'api-key') return { ANTHROPIC_API_KEY: cred.token };
  let tokens = cred.tokens;
  if (tokens.expiresAt - Date.now() < 60_000) {
    tokens = await claudeOauth.refresh(tokens.refreshToken);
    saveCredential({ method: 'oauth', tokens, hint: mask(tokens.accessToken) });
  }
  return { CLAUDE_CODE_OAUTH_TOKEN: tokens.accessToken };
}

// ---------- jobs ----------

type JobRequest = {
  jobId: string;
  brand: string;
  site?: string;
  ask: string;
  callbackUrl: string;
  /** the prepared HyperFrames project, file by file (base64) */
  files: Array<{ path: string; data: string }>;
};
type Job = {
  id: string;
  brand: string;
  site?: string;
  ask: string;
  callbackUrl: string;
  dir: string;
  sessionId: string;
  status: 'queued' | 'running' | 'done' | 'error';
  label?: string;
  error?: string;
  queuedAt: number;
  startedAt?: number;
  endedAt?: number;
};

const jobs = new Map<string, Job>();
const queue: string[] = [];
let running = 0;

const saveJob = (j: Job) => fs.writeFileSync(path.join(j.dir, 'job.json'), JSON.stringify(j, null, 2));

async function callback(j: Job, body: Record<string, unknown>) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(j.callbackUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jobId: j.id, ...body }) });
      if (res.ok) return;
    } catch {
      /* retried below */
    }
    if (body.status === 'progress') return; // a missed progress line is not worth waiting for
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  console.error(`[video-service] ${j.id}: callback to ${j.callbackUrl} failed`);
}


async function runJob(j: Job) {
  j.status = 'running';
  j.startedAt = Date.now();
  saveJob(j);
  try {
    if (!process.env.OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY is not set for the video service');
    const result = await runPrime({
      cwd: j.dir,
      prompt: j.ask,
      model: MODEL,
      thinking: THINKING,
      skills: fs.readdirSync(SKILLS).map((d) => path.join(SKILLS, d)).filter((d) => fs.existsSync(path.join(d, 'SKILL.md'))),
      env: { OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY },
      log: path.join(j.dir, 'prime.log'),
      timeoutMs: TIMEOUT_MS,
      onStep: (label) => {
        j.label = label;
        void callback(j, { status: 'progress', label });
      },
    });
    // the video the agent rendered: the newest mp4 in a renders/ folder (the workflow's project may sit in a subfolder)
    const mp4s: string[] = [];
    const walk = (d: string) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
        const f = path.join(d, e.name);
        if (e.isDirectory()) walk(f);
        else if (e.name.endsWith('.mp4') && path.basename(d) === 'renders') mp4s.push(f); // a render, never a captured site video
      }
    };
    walk(j.dir);
    if (!result.ok) throw new Error(result.error || 'the agent stopped');
    const video = mp4s.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0];
    if (!video) throw new Error('the agent finished without rendering a video');
    const mp4 = path.relative(j.dir, video);
    fs.mkdirSync(path.join(j.dir, 'renders'), { recursive: true });
    const poster = path.join(j.dir, 'renders', 'poster.jpg');
    await new Promise<void>((resolve) => {
      spawn('ffmpeg', ['-y', '-ss', '3', '-i', video, '-frames:v', '1', '-q:v', '3', poster], { stdio: 'ignore' }).on('close', () => resolve());
    });
    j.status = 'done';
    j.endedAt = Date.now();
    saveJob(j);
    const base = `http://localhost:${PORT}/jobs/${j.id}/renders`;
    await callback(j, { status: 'done', video: `http://localhost:${PORT}/jobs/${j.id}/file?path=${encodeURIComponent(mp4)}`, poster: fs.existsSync(poster) ? `${base}/poster.jpg` : null });
  } catch (err) {
    j.status = 'error';
    j.error = (err as Error).message.slice(0, 1000);
    j.endedAt = Date.now();
    saveJob(j);
    await callback(j, { status: 'error', error: j.error });
  }
}

function pump() {
  while (running < MAX_SESSIONS && queue.length) {
    const j = jobs.get(queue.shift()!)!;
    running++;
    console.log(`[video-service] ${j.id}: started (${running}/${MAX_SESSIONS} running, ${queue.length} queued)`);
    void runJob(j).finally(() => {
      running--;
      console.log(`[video-service] ${j.id}: ${j.status}${j.error ? ` — ${j.error}` : ''}`);
      pump();
    });
  }
}

function writeFiles(dir: string, files: JobRequest['files']) {
  for (const f of files) {
    const out = path.resolve(dir, f.path);
    if (!out.startsWith(dir + path.sep)) throw new HttpError(400, `file path leaves the project: ${f.path}`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(f.data, 'base64'));
  }
}

// ---------- HTTP ----------

const app = new Hono();

app.onError((err, c) => {
  const status = err instanceof HttpError ? err.status : 500;
  return c.json({ error: err.message }, status as 400);
});

app.get('/health', (c) => c.json({ ok: true, running, queued: queue.length, maxSessions: MAX_SESSIONS, model: MODEL, thinking: THINKING, openrouter: !!process.env.OPENROUTER_API_KEY }));

app.post('/jobs', async (c) => {
  const b = await c.req.json<JobRequest>();
  if (!b.ask?.trim() || !b.brand || !b.callbackUrl || !Array.isArray(b.files)) throw new HttpError(400, 'ask, brand, callbackUrl and files are required');
  const id = (b.jobId || `job-${Date.now()}`).replace(/[^\w.-]/g, '');
  if (jobs.has(id)) throw new HttpError(409, `job ${id} exists`);
  const dir = path.join(JOBS, id);
  fs.mkdirSync(dir, { recursive: true });
  writeFiles(dir, b.files);
  const j: Job = { id, brand: b.brand, site: b.site, ask: b.ask.trim(), callbackUrl: b.callbackUrl, dir, sessionId: crypto.randomUUID(), status: 'queued', queuedAt: Date.now() };
  jobs.set(id, j);
  queue.push(id);
  saveJob(j);
  const position = queue.length;
  pump();
  return c.json({ jobId: id, status: j.status, position: j.status === 'queued' ? position : 0 }, 202);
});

app.get('/jobs/:id', (c) => {
  const j = jobs.get(c.req.param('id'));
  if (!j) throw new HttpError(404, 'no such job');
  const { dir, callbackUrl, ...rest } = j;
  return c.json({ ...rest, position: j.status === 'queued' ? queue.indexOf(j.id) + 1 : 0 });
});

app.get('/jobs/:id/file', (c) => {
  const j = jobs.get(c.req.param('id'));
  const rel = c.req.query('path') || '';
  if (!j || !rel.endsWith('.mp4')) throw new HttpError(404, 'not found');
  const f = path.resolve(j.dir, rel);
  if (!f.startsWith(j.dir + path.sep) || !fs.existsSync(f)) throw new HttpError(404, 'not found');
  return new Response(fs.readFileSync(f), { headers: { 'content-type': 'video/mp4' } });
});

app.get('/jobs/:id/renders/:file', (c) => {
  const j = jobs.get(c.req.param('id'));
  const file = c.req.param('file');
  if (!j || !/^[\w.-]+$/.test(file)) throw new HttpError(404, 'not found');
  const f = path.join(j.dir, 'renders', file);
  if (!fs.existsSync(f)) throw new HttpError(404, 'not found');
  const type = file.endsWith('.mp4') ? 'video/mp4' : file.endsWith('.jpg') ? 'image/jpeg' : 'application/octet-stream';
  return new Response(fs.readFileSync(f), { headers: { 'content-type': type } });
});

app.get('/auth', (c) => {
  const cred = readCredential();
  return c.json({ connected: !!cred, method: cred?.method ?? null, hint: cred?.hint ?? null });
});

// Subscription, step 1: the approval page to open.
app.post('/auth/start', (c) => c.json(claudeOauth.startFlow()));

// Subscription, step 2: the code the approval page showed. Or a pasted API key.
app.post('/auth/finish', async (c) => {
  const b = await c.req.json<{ flowId?: string; code?: string; apiKey?: string }>();
  if (b.apiKey) {
    const token = b.apiKey.trim();
    if (!token.startsWith('sk-ant-')) throw new HttpError(400, 'an Anthropic API key starts with sk-ant-');
    saveCredential({ method: 'api-key', token, hint: mask(token) });
  } else {
    if (!b.flowId || !b.code) throw new HttpError(400, 'flowId and code are required');
    const tokens = await claudeOauth.finishFlow(b.flowId, b.code);
    saveCredential({ method: 'oauth', tokens, hint: mask(tokens.accessToken) });
  }
  const cred = readCredential()!;
  return c.json({ connected: true, method: cred.method, hint: cred.hint });
});

serve({ fetch: app.fetch, port: PORT }, () => console.log(`[video-service] http://localhost:${PORT} — Prime Agent on ${MODEL} (thinking ${THINKING}), ${MAX_SESSIONS} sessions at a time`));
