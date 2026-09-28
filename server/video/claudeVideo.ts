import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../src/types/brand';
import type { CrawlResult } from '../scraper';
import { recordVideo } from '../planner';
import { getBrand } from '../brandStore';
import type { PostRow } from '../db';

/**
 * Videos are made by the video service (video-service/: a coding agent with the HyperFrames skills).
 * The chat agent's request_video sends the user's request and the site; the agent runs the whole
 * HyperFrames workflow itself, and the service calls back: progress lines while it works, then the
 * finished video, which becomes a post.
 */
export const VIDEO_SERVICE_URL = process.env.VIDEO_SERVICE_URL || 'http://localhost:9000';
const CALLBACK_URL = `${process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`}/api/app/video-jobs/callback`;
const JOBS = path.resolve('.data', 'video-jobs');

/** What Postbly keeps about a job, so the callback can deliver it even after a restart. */
type JobMeta = { jobId: string; brandId: string; sessionId: string; dir: string; ask: string };

/** Turns waiting on a job: progress lines and the end. */
const waiters = new Map<string, { progress: (label: string) => void; done: (r: { row?: PostRow; error?: string }) => void }>();

export async function requestVideo(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  sessionId: string;
  ask: string;
  onProgress: (label: string) => void;
}): Promise<{ row?: PostRow; error?: string }> {
  const jobId = `video-${Date.now()}`;
  const dir = path.resolve('.data', 'videos', args.brand.id, jobId);
  // Nothing is prefilled: the agent runs the HyperFrames workflow itself (capture, design system, story,
  // frames, render). It gets the user's request and the site to capture.
  fs.mkdirSync(dir, { recursive: true });
  const ask = args.ask.includes(new URL(args.brand.url).hostname.replace(/^www\./, '')) ? args.ask : `${args.ask}\n\nSite: ${args.brand.url}`;
  fs.mkdirSync(JOBS, { recursive: true });
  const meta: JobMeta = { jobId, brandId: args.brand.id, sessionId: args.sessionId, dir, ask: args.ask };
  fs.writeFileSync(path.join(JOBS, `${jobId}.json`), JSON.stringify(meta, null, 2));

  const finished = new Promise<{ row?: PostRow; error?: string }>((resolve) => waiters.set(jobId, { progress: args.onProgress, done: resolve }));
  let res: Response;
  try {
    res = await fetch(`${VIDEO_SERVICE_URL}/jobs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jobId, brand: args.brand.brandName, site: args.brand.url, ask, callbackUrl: CALLBACK_URL, files: [] }),
    });
  } catch (err) {
    waiters.delete(jobId);
    return { error: `The video service (${VIDEO_SERVICE_URL}) is not reachable: ${(err as Error).message}` };
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; position?: number };
  if (!res.ok) {
    waiters.delete(jobId);
    return { error: `The video service refused the job: ${body.error || res.status}` };
  }
  args.onProgress(body.position ? `Queued (${body.position} ahead of it)` : 'The video agent is making the video');
  return finished;
}

/** The service's callback. Returns the post row when a video was delivered (the caller adds it to the chat). */
export async function handleVideoCallback(b: {
  jobId?: string;
  status?: 'progress' | 'done' | 'error';
  label?: string;
  video?: string;
  poster?: string | null;
  summary?: { summary?: string; hook?: string; concept?: string };
  error?: string;
}): Promise<{ meta: JobMeta; row?: PostRow } | null> {
  const file = path.join(JOBS, `${String(b.jobId).replace(/[^\w.-]/g, '')}.json`);
  if (!b.jobId || !fs.existsSync(file)) return null;
  const meta = JSON.parse(fs.readFileSync(file, 'utf8')) as JobMeta;
  const waiter = waiters.get(meta.jobId);

  if (b.status === 'progress') {
    waiter?.progress(String(b.label || ''));
    return { meta };
  }
  if (b.status === 'error' || !b.video) {
    waiters.delete(meta.jobId);
    waiter?.done({ error: b.error || 'the video service reported no video' });
    return { meta };
  }

  const renders = path.join(meta.dir, 'renders');
  fs.mkdirSync(renders, { recursive: true });
  const video = path.join(renders, 'video.mp4');
  fs.writeFileSync(video, Buffer.from(await (await fetch(b.video)).arrayBuffer()));
  const poster = path.join(renders, 'poster.jpg');
  if (b.poster) fs.writeFileSync(poster, Buffer.from(await (await fetch(b.poster)).arrayBuffer()));

  const rel = (f: string) => path.relative(process.cwd(), f);
  const s = b.summary || {};
  const hook = s.hook || meta.ask;
  const summary = s.summary || meta.ask;
  const row: PostRow = {
    id: meta.jobId,
    brand_id: meta.brandId,
    session_id: meta.sessionId,
    created_at: new Date().toISOString(),
    format: 'video',
    slides: 1,
    platforms: JSON.stringify(['video']),
    caption: summary,
    headlines: JSON.stringify([hook]),
    files: JSON.stringify({ video: [rel(video), ...(fs.existsSync(poster) ? [rel(poster)] : [])] }),
    brief: meta.ask,
    why: null,
    sells: 0,
  };
  const brand = getBrand(meta.brandId);
  if (brand) recordVideo(brand, { id: row.id, angleId: '', twist: '', headlines: [hook, summary], caption: summary, file: rel(video), brief: meta.ask, note: s.concept ? `concept: ${s.concept}` : '', requestedBy: 'planner' });
  waiters.delete(meta.jobId);
  waiter?.done({ row });
  return { meta, row };
}
