import fs from 'fs';
import path from 'path';
import { createHash, randomUUID } from 'crypto';
import type { BrandProfile } from '../../src/types/brand';
import type { PostRow } from '../db';

/**
 * Videos are made by OpenDesign's own pipeline, run from its unchanged copy in opendesign/
 * (the daemon only, headless: `npm run opendesign` sets HYPERFRAMES_BROWSER_PATH so it renders with
 * Chrome instead of the desktop app). This sends the same requests
 * OpenDesign's web app sends when you type a prompt with HyperFrames picked and an OpenRouter
 * key set:
 *   1. POST /api/projects — a video project on the hyperframes-html model (the daemon binds its
 *      Hyperframes plugin to it)
 *   2. PUT the user's message, then POST /api/runs — agent byok-opencode on OpenRouter
 *   3. waits for the run to end; a failed or stalled run is followed by "continue" in the same
 *      conversation (what a person does in the web app); the mp4 it produced becomes the post
 */
const OD_URL = process.env.OPENDESIGN_URL || 'http://127.0.0.1:7470';
// On Fly OpenDesign runs on its own machine (fly.video.toml), which only accepts calls carrying its OD_API_TOKEN;
// Postbly reaches it over HTTP only, never through its disk. Locally the daemon is on this machine and needs none.
const OD_TOKEN = process.env.OPENDESIGN_TOKEN || '';
const odHeaders = (): Record<string, string> => (OD_TOKEN ? { Authorization: `Bearer ${OD_TOKEN}` } : {});
// the video machine is stopped while no video is being made; Fly starts it on the first request
const READY_WAIT_MS = 3 * 60_000;
const OD_MODEL = process.env.OPENDESIGN_MODEL || 'xiaomi/mimo-v2.6-flash';
// retries: a run that fails, or logs nothing new for STALL_MS, is followed by CONTINUE in the same conversation
const STALL_MS = 8 * 60_000; // healthy runs went up to ~200 s without an event (writing the composition)
const MAX_CONTINUES = 25;
const CONTINUE = 'Hey, continue, please';
const BRAND_WAIT_MS = 10 * 60_000;
// OpenDesign's HyperFrames plugin, with its own default inputs except the length: its default is 5 s
const OD_PLUGIN_ID = 'example-hyperframes';
const OD_PLUGIN_INPUTS = {
  format: 'product reveal',
  subject: 'a premium product concept',
  duration: Number(process.env.OPENDESIGN_VIDEO_SECONDS || 30),
  aspect: '16:9',
  style: 'premium product-studio motion',
  audioPlan: 'no audio or captions unless requested',
};

// The HyperFrames entry in OpenDesign's video dropdown, as its web app stores it on the project.
const HYPERFRAMES_TEMPLATE = {
  id: 'hyperframes-html-in-canvas-iphone-device',
  surface: 'video',
  title: 'HyperFrames HTML-in-Canvas: 3D iPhone + MacBook Product Demo',
  prompt:
    'A 15-second product demo where a real GLTF iPhone 15 Pro Max and MacBook Pro float on a clean stage with the actual app UI rendering live on their screens via drawElementImage. Morphing glass lens flare + 360° turntable. Built on the vfx-iphone-device catalog block.',
  summary:
    'A 15-second product demo where a real GLTF iPhone 15 Pro Max and MacBook Pro float on a clean stage with the actual app UI rendering live on their screens via drawElementImage. Morphing glass lens flare + 360° turntable. Built on the vfx-iphone-device catalog block.',
  category: 'VFX / HTML-in-Canvas',
  tags: ['hyperframes', 'html-in-canvas', '3d', 'iphone', 'macbook', 'product-demo'],
  model: 'hyperframes-html',
  aspect: '16:9',
  source: { repo: 'heygen-com/hyperframes', license: 'Apache-2.0', author: 'HeyGen', url: 'https://hyperframes.heygen.com/catalog/blocks/vfx-iphone-device' },
};

const od = async <T>(method: string, route: string, body?: unknown): Promise<T> => {
  const res = await fetch(`${OD_URL}${route}`, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-OD-Client': 'web', ...odHeaders() },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`OpenDesign ${method} ${route} → ${res.status}: ${text.slice(0, 600)}`);
  return (text ? JSON.parse(text) : {}) as T;
};

/** Waits until OpenDesign answers /api/ready: on Fly its machine may be starting from stopped. */
async function odReady(): Promise<void> {
  const until = Date.now() + READY_WAIT_MS;
  let last = '';
  while (Date.now() < until) {
    const res = await fetch(`${OD_URL}/api/ready`).catch((err: Error) => ((last = err.message), null));
    if (res?.ok) return;
    if (res) last = `status ${res.status}`;
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error(`not ready after ${READY_WAIT_MS / 1000} s (${last})`);
}

/**
 * Follows a run's events (GET /api/runs/:id/events, OpenDesign's SSE stream with numbered events): keeps the
 * time of the latest event and the latest tool step. A dropped stream is reopened after the last event seen.
 */
function followRun(runId: string) {
  const seen = { at: Date.now(), step: null as string | null, stop: () => {} };
  const ctrl = new AbortController();
  seen.stop = () => ctrl.abort();
  let after = 0;
  (async () => {
    while (!ctrl.signal.aborted) {
      try {
        const res = await fetch(`${OD_URL}/api/runs/${encodeURIComponent(runId)}/events?after=${after}`, {
          headers: { Accept: 'text/event-stream', ...odHeaders() },
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) throw new Error(`status ${res.status}`);
        const decoder = new TextDecoder();
        let buf = '';
        for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
          buf += decoder.decode(chunk, { stream: true });
          let cut: number;
          while ((cut = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, cut);
            buf = buf.slice(cut + 2);
            const id = /^id: *(\d+)/m.exec(block);
            const data = /^data: *(.*)$/m.exec(block);
            if (!id) continue;
            after = Math.max(after, Number(id[1]));
            seen.at = Date.now();
            try {
              const d = data ? JSON.parse(data[1]) : null;
              if (d?.type === 'tool_use') {
                const input = d.input || {};
                const what = input.command || input.filePath || input.url || input.pattern || '';
                seen.step = `${d.name}${what ? `: ${String(what).slice(0, 90)}` : ''}`;
              }
            } catch {
              /* not JSON */
            }
          }
        }
      } catch {
        /* reopened below, unless stopped */
      }
      if (!ctrl.signal.aborted) await new Promise((r) => setTimeout(r, 3000));
    }
  })();
  return seen;
}

/**
 * The brand's OpenDesign design system (OpenDesign's own Brands feature: it reads the site once and
 * registers a design system with its colours, fonts, logo and imagery). Kept per Postbly brand with the
 * URL it was made from, so later videos reuse it instead of fetching the site again; a changed URL gets
 * its own. Returns null when OpenDesign could not make one (the run then goes without, as a plain prompt).
 */
async function brandDesignSystem(brand: BrandProfile, onProgress: (label: string) => void): Promise<string | null> {
  const file = path.resolve('.data', 'brands', brand.id, 'opendesign.json');
  type Saved = { url: string; odBrandId: string; designSystemId: string };
  const saved: Saved | null = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  type Detail = { meta: { status: string; designSystemId?: string; error?: string } };
  if (saved && saved.url === brand.url) {
    const now = await od<Detail>('GET', `/api/brands/${encodeURIComponent(saved.odBrandId)}`).catch(() => null);
    if (now?.meta.status === 'ready' && now.meta.designSystemId) return now.meta.designSystemId;
  }
  onProgress(`Reading ${brand.url} for its design system`);
  const started = await od<{ id: string; designSystemId?: string }>('POST', '/api/brands', { url: brand.url, locale: 'en' });
  const until = Date.now() + BRAND_WAIT_MS;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 5000));
    const d = await od<Detail>('GET', `/api/brands/${encodeURIComponent(started.id)}`).catch(() => null);
    if (d?.meta.status === 'ready' && d.meta.designSystemId) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ url: brand.url, odBrandId: started.id, designSystemId: d.meta.designSystemId } satisfies Saved, null, 2));
      return d.meta.designSystemId;
    }
    if (d?.meta.status === 'failed') {
      onProgress(`OpenDesign could not read ${brand.url}'s design system: ${d.meta.error || 'failed'}`);
      return null;
    }
  }
  onProgress(`OpenDesign's design system for ${brand.url} was not ready in time`);
  return null;
}

/** The brand's logo from Postbly (a data URL or a web address) as bytes, or null. */
export async function logoBytes(brand: BrandProfile): Promise<{ buf: Buffer; ext: string } | null> {
  const src = brand.logoUrl;
  if (!src) return null;
  const m = /^data:image\/([\w.+-]+);base64,(.*)$/s.exec(src);
  if (m) return { buf: Buffer.from(m[2], 'base64'), ext: m[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg') };
  if (!/^https?:/.test(src)) return null;
  const res = await fetch(src).catch(() => null);
  if (!res?.ok) return null;
  const type = res.headers.get('content-type') || '';
  const ext = /svg/.test(type) ? 'svg' : /png/.test(type) ? 'png' : /webp/.test(type) ? 'webp' : 'jpg';
  return { buf: Buffer.from(await res.arrayBuffer()), ext };
}

/**
 * Postbly's brand panel is the source of the look: its colours, fonts and logo are written into the
 * brand's OpenDesign design system (OpenDesign's own APIs: PATCH /api/design-systems/:id, and its workspace
 * project's DESIGN.md) whenever
 * they change, so every video follows what the user set there. The rest of OpenDesign's DESIGN.md
 * (voice, imagery, layout) is kept.
 */
export async function syncDesignSystem(brand: BrandProfile, designSystemId: string, logoFile: string | null) {
  const current = await od<{ body?: string; projectId?: string }>('GET', `/api/design-systems/${encodeURIComponent(designSystemId)}`);
  const rest = (current.body || '').includes('## Voice & Tone') ? (current.body || '').slice((current.body || '').indexOf('## Voice & Tone')) : '';
  const c = brand.colors;
  // light or dark, from the background colour's luminance
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.background.slice(i, i + 2), 16) || 0);
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
  const row = (role: string, name: string, hex: string, usage: string) => `| ${role} | ${name} | \`${hex}\` | ${usage} |`;
  const next = `---
name: "${brand.brandName.replace(/"/g, '\\"')}"
category: Brands
surface: web
colors:
  background: "${c.background}"
  foreground: "${c.text}"
  primary: "${c.primary}"
  secondary: "${c.secondary}"
  accent: "${c.accent}"
---

# ${brand.brandName}

> Category: Brands

> Surface: web

*${brand.tagline}*

${brand.description}

## Color Palette

| Role | Name | Hex | Usage |
| --- | --- | --- | --- |
${row('background', 'Background', c.background, 'page canvas')}
${row('foreground', 'Foreground', c.text, 'body text')}
${row('primary', 'Primary', c.primary, 'primary brand color')}
${row('secondary', 'Secondary', c.secondary, 'secondary brand color')}
${row('accent', 'Accent', c.accent, 'accent / highlights')}

## Canvas
- Every scene's canvas is \`${c.background}\` (a ${light ? 'light' : 'dark'} canvas) with \`${c.text}\` text: the brand's own choice, set in its brand settings. Use it instead of any default canvas (OpenDesign's HyperFrames guide defaults to a dark canvas).

## Typography
- **Display:** ${brand.fonts.heading}
- **Body:** ${brand.fonts.body}

## Logo
${logoFile ? `- The brand's logo is attached to every request as \`${logoFile}\` (${brand.logoKind === 'mark' ? 'the brand mark' : 'the full logo lockup'}). Use that file wherever the logo appears; never draw or type a stand-in.` : '- (none)'}

${rest}`.trimEnd() + '\n';
  // what OpenDesign actually holds is compared, not a note of our own: anything that rewrote it since
  // (OpenDesign's brand enrichment agent, `od brand finalize`, an edit in its UI) is put back to the panel
  if ((current.body || '') === next) return;
  const body = next;
  await od('PATCH', `/api/design-systems/${encodeURIComponent(designSystemId)}`, { body });
  // a design system OpenDesign made from a site also has a workspace project, and a run reads that
  // project's DESIGN.md before the design system's own (server.ts: workspaceBody ?? registryBody)
  if (current.projectId) await od('POST', `/api/projects/${encodeURIComponent(current.projectId)}/files`, { name: 'DESIGN.md', content: body });
}

/**
 * Syncs the brand's look into OpenDesign as soon as it is saved in the brand panel, when the brand
 * already has a design system for its current site (its first video makes one otherwise).
 */
export async function syncBrandLook(brand: BrandProfile): Promise<void> {
  const file = path.resolve('.data', 'brands', brand.id, 'opendesign.json');
  if (!fs.existsSync(file)) return;
  const saved = JSON.parse(fs.readFileSync(file, 'utf8')) as { url?: string; designSystemId?: string };
  if (saved.url !== brand.url || !saved.designSystemId) return;
  await odReady();
  const logo = await logoBytes(brand);
  await syncDesignSystem(brand, saved.designSystemId, logo ? `brand-logo.${logo.ext}` : null);
}

/**
 * OpenDesign's memory is one store shared by every run: its brand extraction writes the palette and
 * type it found there ("visual direction", "palette only"), and every run's prompt carries them. They
 * outrank the brand's own design system — a run told white by DESIGN.md still made a black video from
 * them — and they would mix one brand's look into another's. The brand panel, synced into each brand's
 * design system, is the one source of the look, so the memory switch is kept off.
 */
let memoryOff = false;
async function keepMemoryOff() {
  if (memoryOff) return;
  const cfg = await od<{ enabled?: boolean }>('GET', '/api/memory');
  if (cfg.enabled !== false) await od('PATCH', '/api/memory/config', { enabled: false });
  memoryOff = true;
}

type RunState = { status: string; error?: string | null; failureDetail?: string | null; artifactPaths?: string[] | null };

export async function requestOpenDesignVideo(args: {
  brand: BrandProfile;
  sessionId: string;
  ask: string;
  onProgress: (label: string) => void;
}): Promise<{ row?: PostRow; error?: string }> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return { error: 'OPENROUTER_API_KEY not configured' };
  const { brand, ask } = args;

  let designSystemId: string | null;
  try {
    await odReady();
    await keepMemoryOff();
    designSystemId = await brandDesignSystem(brand, args.onProgress);
  } catch (err) {
    return { error: `OpenDesign (${OD_URL}) is not reachable: ${(err as Error).message}` };
  }

  let created: { project: { id: string }; conversationId: string };
  try {
    created = await od('POST', '/api/projects', {
      id: randomUUID(),
      name: `${brand.brandName} video`,
      skillId: null,
      designSystemId,
      metadata: { kind: 'video', intent: 'hyperframes', videoModel: 'hyperframes-html', promptTemplate: HYPERFRAMES_TEMPLATE },
    });
  } catch (err) {
    return { error: `OpenDesign (${OD_URL}) is not reachable: ${(err as Error).message}` };
  }
  const projectId = created.project.id;
  const conversationId = created.conversationId;

  // the brand's logo goes into the project as a file, attached to the request as a person attaches it
  const logo = await logoBytes(brand);
  const logoFile = logo ? `brand-logo.${logo.ext}` : null;
  if (logo && logoFile) {
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(logo.buf)]), logoFile);
    form.append('name', logoFile);
    const up = await fetch(`${OD_URL}/api/projects/${encodeURIComponent(projectId)}/files`, { method: 'POST', body: form, headers: odHeaders() });
    if (!up.ok) args.onProgress(`The logo could not be added: ${up.status}`);
  }
  if (designSystemId) await syncDesignSystem(brand, designSystemId, logoFile);
  const convo = `/api/projects/${encodeURIComponent(projectId)}/conversations/${encodeURIComponent(conversationId)}/messages`;

  // One turn, as the web app sends it: the user's message and an empty assistant message are saved,
  // then the run gets the whole conversation as its transcript.
  const turn = async (text: string, first: boolean) => {
    const prior = first
      ? []
      : ((await od<{ messages: Array<{ role: string; content?: string }> }>('GET', convo)).messages || []).filter((m) => m.role === 'user' || m.role === 'assistant');
    const userMessageId = randomUUID();
    const assistantMessageId = randomUUID();
    const now = Date.now();
    await od('PUT', `${convo}/${userMessageId}`, { id: userMessageId, role: 'user', content: text, createdAt: now });
    await od('PUT', `${convo}/${assistantMessageId}`, { id: assistantMessageId, role: 'assistant', content: '', createdAt: now, agentId: 'byok-opencode' });
    const history = [...prior.map((m) => ({ role: m.role, content: (m.content || '').trim() })), { role: 'user', content: text.trim() }];
    const transcript = (h: typeof history) => h.map((m) => `## ${m.role}\n${m.content}`).join('\n\n');
    const run = await od<{ runId?: string; id?: string }>('POST', '/api/runs', {
      agentId: 'byok-opencode',
      message: transcript(history),
      currentPrompt: text,
      priorTranscript: transcript(history.slice(0, -1)),
      projectId,
      conversationId,
      userMessageId,
      assistantMessageId,
      clientRequestId: randomUUID(),
      skillId: null,
      skillIds: [],
      designSystemId,
      attachments: logoFile ? [logoFile] : [],
      commentAttachments: [],
      model: OD_MODEL,
      reasoning: null,
      serviceTier: null,
      byokProvider: { protocol: 'openai', apiKey: key, baseUrl: 'https://openrouter.ai/api/v1', model: OD_MODEL, requiresApiKey: true },
      // what OpenDesign's web app sends for an OpenRouter key (its first image and speech options)
      byokMediaDefaults: { imageModel: 'gpt-image-2', speechModel: 'gpt-4o-mini-tts' },
      locale: 'en',
      mediaExecution: { mode: 'enabled', allowedSurfaces: ['video'], allowedModels: ['hyperframes-html'] },
      pluginId: OD_PLUGIN_ID,
      pluginInputs: OD_PLUGIN_INPUTS,
      ...(first ? { titleGeneration: { enabled: true } } : {}),
    });
    const runId = run.runId || run.id;
    if (!runId) throw new Error(`OpenDesign did not start a run: ${JSON.stringify(run).slice(0, 400)}`);
    return runId;
  };

  // Waits for a run to end. A run that logs nothing new for STALL_MS is cancelled (the provider stopped
  // answering) and counts as ended.
  const wait = async (runId: string): Promise<RunState> => {
    const events = followRun(runId);
    let step: string | null = null;
    try {
      for (;;) {
        await new Promise((r) => setTimeout(r, 5000));
        const got = await od<RunState | { run: RunState }>('GET', `/api/runs/${runId}`);
        const state = 'run' in got ? got.run : got;
        if (['succeeded', 'failed', 'canceled'].includes(state.status)) return state;
        if (events.step && events.step !== step) args.onProgress((step = events.step));
        if (Date.now() - events.at > STALL_MS) {
          await od('POST', `/api/runs/${runId}/cancel`, {}).catch(() => {});
          return { status: 'stalled' };
        }
      }
    } finally {
      events.stop();
    }
  };

  // The first turn is the request; every failed or stalled run is followed by "continue" in the same
  // conversation, as a person would type it, until the video is made.
  let mp4: string | undefined;
  let last = '';
  for (let attempt = 0; attempt <= MAX_CONTINUES; attempt++) {
    let state: RunState;
    try {
      const runId = await turn(attempt === 0 ? ask : CONTINUE, attempt === 0);
      args.onProgress(attempt === 0 ? 'OpenDesign is making the video' : `Continuing (retry ${attempt})`);
      state = await wait(runId);
      last = `run ${runId} ${state.status}: ${state.failureDetail || state.error || ''}`;
    } catch (err) {
      last = (err as Error).message;
      continue;
    }
    mp4 = (state.artifactPaths || []).filter((p) => p.endsWith('.mp4')).pop();
    if (state.status === 'succeeded' && mp4) break;
    mp4 = undefined;
  }
  if (!mp4) return { error: `OpenDesign made no video after ${MAX_CONTINUES} retries (last: ${last})` };

  const jobId = `video-${Date.now()}`;
  const renders = path.resolve('.data', 'videos', brand.id, jobId, 'renders');
  fs.mkdirSync(renders, { recursive: true });
  const video = path.join(renders, 'video.mp4');
  // the mp4 comes over HTTP (OpenDesign's GET /api/projects/:id/raw/*): on Fly it is on the video machine's disk
  const raw = `${OD_URL}/api/projects/${encodeURIComponent(projectId)}/raw/${mp4.split('/').map(encodeURIComponent).join('/')}`;
  const got = await fetch(raw, { headers: odHeaders() }).catch((err: Error) => err);
  if (got instanceof Error || !got.ok) return { error: `OpenDesign made the video but it could not be downloaded: ${got instanceof Error ? got.message : got.status}` };
  fs.writeFileSync(video, Buffer.from(await got.arrayBuffer()));
  const rel = (f: string) => path.relative(process.cwd(), f);
  const row: PostRow = {
    id: jobId,
    brand_id: brand.id,
    session_id: args.sessionId,
    created_at: new Date().toISOString(),
    format: 'video',
    slides: 1,
    platforms: JSON.stringify(['video']),
    caption: ask,
    headlines: JSON.stringify([ask]),
    files: JSON.stringify({ video: [rel(video)] }),
    brief: ask,
    why: null,
    sells: 0,
  };
  return { row };
}
