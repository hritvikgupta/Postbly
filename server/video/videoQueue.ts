import fs from 'fs';
import path from 'path';
import { getBrand } from '../brandStore';
import { addTimeline, savePost } from '../db';
import { toCard } from '../chatAgent';
import { requestOpenDesignVideo } from './openDesignVideo';
import { markMade } from '../contentPlan';
import { CREDIT_PRICES, charge } from '../credits';
import { ownerOfBrand } from '../account';

/**
 * Every video request_video asks for is a job in one queue, however many there are; at most
 * VIDEO_MAX_RUNNING of them run in OpenDesign at a time, the rest wait their turn in order.
 * request_video only enqueues and returns the job id, so the chat goes on while the video is made.
 * When a job ends, its video (or what went wrong) is written into the chat it came from.
 * Jobs are kept in .data/video-jobs/, so a restart picks up the ones that had not finished.
 */
const MAX_RUNNING = Number(process.env.VIDEO_MAX_RUNNING || 5);
const DIR = path.resolve('.data', 'video-jobs');

export type VideoJob = {
  jobId: string;
  brandId: string;
  sessionId: string;
  ask: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  /** the latest step of the OpenDesign run */
  step?: string;
  postId?: string;
  error?: string;
  /** the content-plan entry this video makes, marked made when it is done */
  planned?: { date: string; title: string };
};

const file = (id: string) => path.join(DIR, `${id.replace(/[^\w.-]/g, '')}.json`);
const save = (job: VideoJob) => {
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(file(job.jobId), JSON.stringify(job, null, 2));
};
const all = (): VideoJob[] =>
  fs.existsSync(DIR)
    ? fs
        .readdirSync(DIR)
        .filter((f) => f.startsWith('vjob-') && f.endsWith('.json'))
        .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')) as VideoJob)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    : [];

let running = 0;

/** Queues a video; returns the job as it stands (running at once when a slot is free) and how many wait ahead of it. */
export function enqueueVideo(args: { brandId: string; sessionId: string; ask: string; planned?: { date: string; title: string } }): { job: VideoJob; ahead: number } {
  const job: VideoJob = { jobId: `vjob-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...args, status: 'queued', createdAt: new Date().toISOString() };
  save(job);
  pump();
  return { job: readJob(job.jobId) || job, ahead: queuePosition(job.jobId) ?? 0 };
}

export function readJob(id: string): VideoJob | null {
  return fs.existsSync(file(id)) ? (JSON.parse(fs.readFileSync(file(id), 'utf8')) as VideoJob) : null;
}

/** The session's jobs, newest first. */
export function sessionJobs(sessionId: string): VideoJob[] {
  return all()
    .filter((j) => j.sessionId === sessionId)
    .reverse();
}

/** Where a queued job stands: how many queued jobs are ahead of it. */
/** The user's videos asked for and not yet delivered (queued or being made): their credits are spoken for. */
export function openVideoJobs(userId: string): number {
  return all().filter((j) => (j.status === 'queued' || j.status === 'running') && ownerOfBrand(j.brandId) === userId).length;
}

export function queuePosition(id: string): number | null {
  const queued = all().filter((j) => j.status === 'queued');
  const i = queued.findIndex((j) => j.jobId === id);
  return i === -1 ? null : i;
}

function pump() {
  while (running < MAX_RUNNING) {
    const next = all().find((j) => j.status === 'queued');
    if (!next) return;
    next.status = 'running';
    next.startedAt = new Date().toISOString();
    save(next);
    running++;
    run(next).finally(() => {
      running--;
      pump();
    });
  }
}

async function run(job: VideoJob) {
  const brand = getBrand(job.brandId);
  const r = brand
    ? await requestOpenDesignVideo({
        brand,
        sessionId: job.sessionId,
        ask: job.ask,
        onProgress: (label) => save({ ...(readJob(job.jobId) || job), step: label }),
      }).catch((err: Error) => ({ error: err.message, row: undefined }))
    : { error: `brand ${job.brandId} not found`, row: undefined };
  const now = readJob(job.jobId) || job;
  now.endedAt = new Date().toISOString();
  if (r.row) {
    savePost(r.row);
    const card = toCard(r.row);
    addTimeline(job.sessionId, 'post', card);
    addTimeline(job.sessionId, 'assistant', { text: 'Your video is ready.' });
    now.status = 'done';
    now.postId = r.row.id;
    // the credits are the brand owner's, whoever's request started this job running
    const owner = ownerOfBrand(job.brandId);
    if (owner) charge(owner, CREDIT_PRICES.video, 'video', r.row.id);
    if (now.planned && brand) markMade(brand, now.planned.date, now.planned.title, r.row.id);
  } else {
    addTimeline(job.sessionId, 'error', { text: `The video could not be made: ${r.error}` });
    now.status = 'failed';
    now.error = r.error;
  }
  save(now);
}

// a restart: jobs that were running start again, queued ones keep their place
for (const j of all()) {
  if (j.status === 'running') save({ ...j, status: 'queued', step: undefined });
}
setTimeout(pump, 3000);
