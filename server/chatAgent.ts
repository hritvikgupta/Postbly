import { streamText, stepCountIs, tool, type ModelMessage } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { z } from 'zod';
import { BrandProfile } from '../src/types/brand';
import { CrawlResult } from './scraper';
import { storyAssets } from './carousel';
import { TWISTS, ensureAngles, generatePost, loadPlan, recordVideo, savePlan } from './planner';
import { PLANNER_MODEL, searchSite } from './plannerAgent';
// import { HF_CLI, SKILLS_ROOT, brandAssets, prepareWorkspace, run as runCmd } from './video/hfWorkspace';
// import { requestVideo } from './video/claudeVideo'; // the port-9000 video service (agent + HyperFrames skills)
// import { makeLaunchScenes } from './video/launchScenes'; // the scene-image engine
import { enqueueVideo, queuePosition, sessionJobs } from './video/videoQueue';
import { mainPrompt } from './prompts/mainPrompt';
import { CREDIT_PRICES, charge, creditsAvailable, creditStatus, postCredits } from './credits';
import { brandFile, findPosts, getPlan, markMade, plannedDates, listPlans, listSkills, readPage, readSkill, savePlan as saveContentPlan, webSearch, weekOf } from './contentPlan';
import { visionDataUrl } from './pipeline';
import path from 'path';
import fs from 'fs';
import { addModelMessages, addTimeline, getModelMessages, listScreens, savePost, updateTimeline, type PostRow } from './db';

/**
 * The agent the user talks to in the left sidebar.
 *
 * It is the editor — the same one that plans posts on its own — in a
 * conversation: it reads the feed and the site, answers questions from them, and
 * when asked for posts it writes a brief and hands it to generatePost, the
 * one-shot pipeline, once per post. It never renders anything itself.
 *
 * The conversation is kept twice, as Redline's Ask does it: the timeline the page
 * shows, and the model's own messages verbatim so the next turn knows what this
 * one looked at.
 */

const MAX_STEPS = 200;

export const PLATFORM_LABEL: Record<string, string> = { linkedin: 'LinkedIn', instagram: 'Instagram', twitter: 'X', facebook: 'Facebook', video: 'Video 16:9' };

export type ChatEvent =
  | { type: 'text'; text: string }
  | { type: 'reasoning'; text: string }
  | { type: 'tool'; id: string; name: string; label: string; input: unknown; at: number }
  | { type: 'tool-result'; id: string; output: unknown; state: 'done' | 'error'; at: number }
  | { type: 'progress'; id: string; progress: Progress }
  | { type: 'post'; post: PostCard }
  | { type: 'screens'; note: string }
  | { type: 'error'; text: string }
  | { type: 'done' };

/** A post being made: the story's headlines once written, and each slide's image as it is drawn. */
export interface Progress {
  /** writing/drawing: an image post; video: the video agent at work */
  stage: 'writing' | 'drawing' | 'video';
  /** video: what the video agent is doing now, and the render's percent once it renders */
  videoLabel?: string;
  percent?: number | null;
  headlines: string[];
  platforms: string[];
  images: Record<string, string[]>;
  /** the size chosen in the composer, when one was */
  ratio?: string;
}

export interface PostCard {
  id: string;
  createdAt: string;
  format: string;
  slides: number;
  caption: string;
  headlines: string[];
  sells: boolean;
  brief: string | null;
  why: string | null;
  sessionId: string | null;
  images: Record<string, string[]>;
}

// `.data/campaigns/...png` → the URL the API serves it on
export const mediaUrl = (file: string) => `/api/app/media/${file.replace(/^\.?\/?\.data\//, '').split('/').map(encodeURIComponent).join('/')}`;

export function toCard(row: PostRow): PostCard {
  const files = JSON.parse(row.files) as Record<string, string[]>;
  return {
    id: row.id,
    createdAt: row.created_at,
    format: row.format,
    slides: row.slides,
    caption: row.caption,
    headlines: JSON.parse(row.headlines),
    sells: !!row.sells,
    brief: row.brief,
    why: row.why,
    sessionId: row.session_id,
    images: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.map(mediaUrl)])),
  };
}

// The editor's system prompt is server/prompts/main-prompt.md (server/prompts/mainPrompt.ts).

// Video is made by the video service now (Claude Code + HyperFrames skills, video-service/); the agent's own
// HyperFrames tools and this prompt are switched off.
/*
// Video turns (composer on Video 16:9): the brand, the user's request and the HyperFrames skills — nothing from the post planner.
// Appended to the editor's own prompt when the composer is on Video 16:9: how it makes the video with its HyperFrames tools.
// Appended to the editor's own prompt when the composer is on Video 16:9: how it makes the video with its HyperFrames tools.
const VIDEO_SYSTEM = (brand: BrandProfile) => `<instructions name="making-a-video">
In this turn you make ${brand.brandName}'s video storyboard with request_video: the video studio writes the whole story for the request and draws every scene as an image. Turn the user's message into a clear request (what the video is for, who it is for, what it must show and say — only facts the user gave or the site states; search_site and brand_overview when you need them — and every direction the user gave, kept exactly) and call request_video once. Ask the user nothing first. When the scenes are back, tell them in a line or two what story the scenes tell and ask them to approve the images (or say what to change) before the video is animated.
</instructions>`;
*/



// What a tool returns when the account cannot pay for what was asked.
function noCredits(userId: string, needed: number, then: string): string {
  const c = creditStatus(userId);
  return c.left <= 0
    ? `No credits left: the ${c.plan} plan's ${c.monthlyCredits} credits for this month are used up; they renew on ${c.renews}. Tell them, in one line: "Sorry, no credits left. You can't make more until they renew on ${c.renews}${c.plan === 'Max' ? '' : ', or on the Max plan'}." — and ${then}.`
    : `Not enough credits: this needs ${needed} and ${c.left} are left (renew on ${c.renews}). Tell them in one line, offer what fits in ${c.left}, and ${then}.`;
}

export async function runChatTurn(args: {
  sessionId: string;
  text: string;
  platform: string;
  /** a size chosen in the composer ('4:5', '1:1', ...); '' keeps each platform's own */
  size?: string;
  brand: BrandProfile;
  crawl: CrawlResult;
  /** the signed-in user whose brand this is: their credits pay for what the turn makes */
  userId: string;
  emit: (e: ChatEvent) => void;
}): Promise<void> {
  const { brand, crawl, sessionId, emit, userId } = args;
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY not configured');
  // video turns (composer on Video 16:9) run on their own model; posts keep PLANNER_MODEL
  const isVideo = args.platform === 'video';
  const model = createOpenRouter({ apiKey: key })(isVideo ? process.env.VIDEO_AGENT_MODEL || 'deepseek/deepseek-v4-flash-vision-exp' : PLANNER_MODEL);

  if (!isVideo) {
    const plan = loadPlan(brand);
    await ensureAngles(brand, crawl, plan);
    savePlan(brand, plan);
  }
  const hasProductImages = storyAssets(crawl).some((a) => a.category === 'product-ui');
  const platformEnum = z.enum(['linkedin', 'instagram', 'twitter', 'facebook']);

  // A post in the making, per call: kept on the call's timeline row so a
  // reopened chat shows it too, and streamed as it changes.
  const progress = new Map<string, Progress>();
  let calls = new Map<string, { row: number; data: Record<string, unknown> }>();
  const report = (id: string, now: Progress) => {
    progress.set(id, now);
    const call = calls.get(id);
    if (call) {
      call.data.progress = now;
      updateTimeline(call.row, call.data);
    }
    emit({ type: 'progress', id, progress: now });
  };

  // What each call is doing, in words, from its arguments.
  const label = (name: string, input: Record<string, unknown>) => {
    if (name === 'brand_overview') return 'Reading the brand';
    if (name === 'list_angles') return 'Looking at the content plan';
    if (name === 'past_posts') return 'Reading past posts';
    if (name === 'search_site') return `Searching the site: ${String(input.query ?? '').slice(0, 60)}`;
    if (name === 'brand_assets') return 'Reading the brand assets';
    if (name === 'start_video') return 'Starting a HyperFrames video';
    if (name === 'read_skill') return `Reading ${String(input.path ?? '')}`;
    if (name === 'read_file') return `Reading ${String(input.path ?? '')}`;
    if (name === 'write_file') return `Writing ${String(input.path ?? '')}`;
    if (name === 'edit_file') return `Editing ${String(input.path ?? '')}`;
    if (name === 'run') return String(input.command ?? '').slice(0, 90);
    if (name === 'look') return `Looking at ${String(input.path ?? '')}`;
    if (name === 'finish_video') return 'Delivering the video';
    if (name === 'request_video') return 'Making the video in the video studio';
    if (name === 'generate_post') {
      const platforms = ((input.platforms as string[]) || []).map((p) => PLATFORM_LABEL[p] || p).join(', ');
      const n = Math.max(3, Number(input.slides) || 3);
      return `Making ${input.format === 'carousel' ? `a ${n}-slide carousel` : `a ${String(input.format)} post`} for ${platforms}`;
    }
    return name;
  };
  // a tool's result as the page keeps it: whole, unless it is very long
  const clip = (value: unknown) => {
    const text = JSON.stringify(value ?? null);
    return text.length > 12000 ? `${text.slice(0, 12000)}…` : value;
  };

  // the video being made in this turn (start_video → … → finish_video) — video service now
  // let video: { dir: string; brief: string } | null = null;
  // const inProject = (rel: string) => {
  //   if (!video) return null;
  //   const f = path.resolve(video.dir, rel);
  //   return f.startsWith(video.dir) ? f : null;
  // };
  const approvedScreens = () => listScreens(brand.id).filter((s) => s.approved);
  // images `look` returned, shown to the model as a user message before its next
  // step: Google rejects a request whose images sit inside a tool result
  const seen: Array<{ path: string; image: string }> = [];
  const tools = {
    /* video: made by the video service now
    brand_assets: tool({
      description: `${brand.brandName}'s stored brand assets: its colour roles (background, text, primary, secondary, accent) and the site's colours with where the site uses them, its heading/body fonts, its logo, and every image captured from the site with a description of what it shows. Each file is named as it sits in the video project after start_video (capture/assets/…), so you can look at it and use it.`,
      inputSchema: z.object({}),
      execute: async () => brandAssets(brand, crawl),
    }),
    */
    ask_for_product_screens: tool({
      description:
        "Puts an upload box in the chat for screenshots of the brand's own product (its dashboard, the screens a customer uses), where the user uploads, names and approves them. The video can then show them as one of its beats. Returns what is already uploaded and approved.",
      inputSchema: z.object({ note: z.string().describe('One line: which screens the video needs, in the product\'s own terms (e.g. "the sessions list and one session opened").') }),
      execute: async ({ note }) => {
        addTimeline(sessionId, 'screens', { note });
        emit({ type: 'screens', note });
        const all = listScreens(brand.id);
        return {
          shown: true,
          uploaded: all.map((s) => ({ label: s.label, approved: !!s.approved })),
          next: 'Tell the user in one line what to upload, then stop. They press Continue when the screens are approved; make the video then.',
        };
      },
    }),
    /* video: made by the video service now
    start_video: tool({
      description:
        `Starts the 16:9 video of ${brand.brandName}: creates its HyperFrames project and fills capture/ from the brand's crawl (colours, fonts, images, the site's text). One video at a time.`,
      inputSchema: z.object({
        goal: z.string().describe("What the user asked the video to be, in their words (e.g. an introductory video for the product)."),
      }),
      execute: async ({ goal }) => {
        const dir = path.resolve('.data', 'videos', brand.id, `video-${Date.now()}`);
        await prepareWorkspace(brand, crawl, dir);
        video = { dir, brief: goal };
        return { project: dir, goal, theme: 'frame.md', files: fs.readdirSync(path.join(dir, 'capture', 'extracted')).map((f) => `capture/extracted/${f}`), next: 'read_skill hyperframes/SKILL.md' };
      },
    }),
    read_skill: tool({
      description: 'Reads a file (or lists a directory) from the installed HyperFrames skills, by path relative to the skills root, e.g. "hyperframes/SKILL.md", "product-launch-video/references/story-design.md", "hyperframes-animation/blueprints".',
      inputSchema: z.object({ path: z.string() }),
      execute: async ({ path: rel }) => {
        const f = path.resolve(SKILLS_ROOT, rel);
        if (!f.startsWith(SKILLS_ROOT)) return { error: 'outside the skills root' };
        if (!fs.existsSync(f)) return { error: `no such file: ${rel}` };
        if (fs.statSync(f).isDirectory()) return { entries: fs.readdirSync(f) };
        return { content: fs.readFileSync(f, 'utf8') };
      },
    }),
    read_file: tool({
      description: 'Reads a text file inside the current video project (path relative to the project folder).',
      inputSchema: z.object({ path: z.string(), offset: z.number().default(0).describe('character offset'), length: z.number().default(60000) }),
      execute: async ({ path: rel, offset, length }) => {
        const f = inProject(rel);
        if (!f) return { error: 'no video project started, or the path leaves it' };
        if (!fs.existsSync(f)) return { error: `no such file: ${rel}` };
        if (fs.statSync(f).isDirectory()) return { entries: fs.readdirSync(f) };
        const text = fs.readFileSync(f, 'utf8');
        return { content: text.slice(offset, offset + length), total: text.length };
      },
    }),
    write_file: tool({
      description: 'Writes (replaces) a text file inside the current video project (path relative to the project folder), e.g. BRIEF.md, STORYBOARD.md, compositions/frames/01-hook.html.',
      inputSchema: z.object({ path: z.string(), content: z.string() }),
      execute: async ({ path: rel, content }) => {
        const f = inProject(rel);
        if (!f) return { error: 'no video project started, or the path leaves it' };
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, content);
        return { written: rel, bytes: Buffer.byteLength(content) };
      },
    }),
    edit_file: tool({
      description: 'Changes one part of a text file inside the current video project: replaces the exact text `old` (which must appear exactly once) with `new`. Use it to fix a file instead of rewriting it.',
      inputSchema: z.object({ path: z.string(), old: z.string(), new: z.string() }),
      execute: async ({ path: rel, old, new: next }) => {
        const f = inProject(rel);
        if (!f) return { error: 'no video project started, or the path leaves it' };
        if (!fs.existsSync(f)) return { error: `no such file: ${rel}` };
        const text = fs.readFileSync(f, 'utf8');
        const n = text.split(old).length - 1;
        if (n !== 1) return { error: n === 0 ? '`old` is not in the file' : `\`old\` appears ${n} times — include more of the surrounding text` };
        fs.writeFileSync(f, text.replace(old, () => next));
        return { edited: rel };
      },
    }),
    run: tool({
      description: 'Runs one command in the video project folder: `npx hyperframes <subcommand> …` (init is done; use add, catalog, lint, check, snapshot, render, auth) or `node skills/<skill>/scripts/<script>.mjs …` (the workflow scripts). No pipes, redirects or chaining.',
      inputSchema: z.object({ command: z.string() }),
      execute: async ({ command }) => {
        if (!video) return { error: 'call start_video first' };
        if (/[;&|`$<>\n]/.test(command)) return { error: 'one plain command only — no pipes, redirects or chaining' };
        const argv = command.trim().split(/\s+/).map((a) => a.replace(/^["']|["']$/g, ''));
        let cmd: string;
        let args: string[];
        if (argv[0] === 'npx' && /^hyperframes(@[\w.]+)?$/.test(argv[1] || '')) {
          cmd = 'npx';
          args = ['--yes', HF_CLI, ...argv.slice(2)];
        } else if (argv[0] === 'node' && /^skills\/[\w-]+\/scripts\/[\w.-]+\.mjs$/.test(argv[1] || '')) {
          cmd = process.execPath;
          args = [path.join(SKILLS_ROOT, argv[1].slice('skills/'.length)), ...argv.slice(2)];
        } else return { error: 'only `npx hyperframes …` or `node skills/<skill>/scripts/<script>.mjs …`' };
        const r = await runCmd(cmd, args, video.dir, 20 * 60_000);
        // eslint-disable-next-line no-control-regex
        const out = r.out.replace(/\x1b\[[0-9;]*m/g, '');
        return { exit: r.code, output: out.length > 12000 ? `${out.slice(0, 4000)}\n…\n${out.slice(-8000)}` : out };
      },
    }),
    look: tool({
      description: 'Shows you an image from the video project — a snapshot or contact sheet (e.g. "snapshots/contact-sheet.jpg"), the logo or a captured image (capture/assets/…). The image arrives right after this call.',
      inputSchema: z.object({ path: z.string() }),
      execute: async ({ path: rel }) => {
        const f = inProject(rel);
        if (!f || !fs.existsSync(f)) return { error: `no such image: ${rel}` };
        seen.push({ path: rel, image: visionDataUrl(f, 1600) });
        return { path: rel, shown: 'the image follows as the next message' };
      },
    }),
    finish_video: tool({
      description: 'Delivers the rendered video (renders/video.mp4 in the project) to the user as a post card. Call once, after the render.',
      inputSchema: z.object({
        summary: z.string().describe('One sentence: what the film argues.'),
        hook: z.string().describe('The opening line on screen.'),
        concept: z.string().describe('The concept the film tells, in a few words.'),
      }),
      execute: async ({ summary, hook, concept }) => {
        if (!video) return { error: 'call start_video first' };
        const file = path.join(video.dir, 'renders', 'video.mp4');
        if (!fs.existsSync(file)) return { error: 'renders/video.mp4 does not exist yet — render it first' };
        const poster = path.join(video.dir, 'renders', 'poster.jpg');
        await runCmd('ffmpeg', ['-y', '-ss', '3', '-i', file, '-frames:v', '1', '-q:v', '3', poster], video.dir, 60_000);
        const rel = (f: string) => path.relative(process.cwd(), f);
        const row: PostRow = {
          id: `video-${Date.now()}`,
          brand_id: brand.id,
          session_id: sessionId,
          created_at: new Date().toISOString(),
          format: 'video',
          slides: 1,
          platforms: JSON.stringify(['video']),
          caption: summary,
          headlines: JSON.stringify([hook]),
          files: JSON.stringify({ video: [rel(file), ...(fs.existsSync(poster) ? [rel(poster)] : [])] }),
          brief: video.brief,
          why: null,
          sells: 0,
        };
        savePost(row);
        recordVideo(brand, { id: row.id, angleId: '', twist: '', headlines: [hook, summary], caption: summary, file: rel(file), brief: video.brief, note: `concept: ${concept}`, requestedBy: 'planner' });
        const card = toCard(row);
        addTimeline(sessionId, 'post', card);
        emit({ type: 'post', post: card });
        video = null;
        return { id: card.id, file: rel(file) };
      },
    }),
    */
    request_video: tool({
      description: `Queues ${brand.brandName}'s video, made by OpenDesign's HyperFrames pipeline from the user's own message and the site. Returns at once with the job id; the video takes 5–10 minutes and appears in this chat by itself when it is done. One call per video.`,
      inputSchema: z.object({ planned: z.object({ date: z.string(), title: z.string() }).optional().describe('When this makes a post from the content plan: its day (YYYY-MM-DD) and title as in the plan, so the plan marks it made.'), }),
      execute: async ({ planned }) => {
        // OpenDesign gets what the user typed and the site, as a person types it into OpenDesign
        const site = brand.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
        const ask = args.text.includes(site.replace(/^www\./, '')) ? args.text.trim() : `${args.text.trim()} of this ${site}`;
        const balance = creditsAvailable(userId);
        if (balance < CREDIT_PRICES.video) return { error: noCredits(userId, CREDIT_PRICES.video, 'queue nothing') };
        const { job, ahead } = enqueueVideo({ brandId: brand.id, sessionId, ask, ...(planned ? { planned } : {}) });
        return { jobId: job.jobId, status: job.status, waitingAhead: ahead, expected: '5–10 minutes once it starts', delivery: 'The video appears in this chat by itself when it is done.' };
      },
    }),
    credits_left: tool({
      description: "The account's credits right now: its plan, credits a month, credits left to spend (after those held for videos still being made), when they renew, and what things cost (1 per image or carousel slide on each platform, 2 per video).",
      inputSchema: z.object({}),
      execute: async () => creditStatus(userId),
    }),
    video_status: tool({
      description: "Where this chat's videos stand: each job's id, status (queued, running, done, failed), its latest step, and the post it became.",
      inputSchema: z.object({}),
      execute: async () =>
        sessionJobs(sessionId).map((j) => ({ jobId: j.jobId, ask: j.ask, status: j.status, waitingAhead: j.status === 'queued' ? queuePosition(j.jobId) : undefined, step: j.step, post: j.postId, error: j.error })),
    }),
    brand_overview: tool({
      description: 'Who the brand is, what the pipeline can make for it, and the twists available.',
      inputSchema: z.object({}),
      execute: async () => {
        return {
          brand: brand.brandName,
          tagline: brand.tagline,
          what_it_is: brand.description,
          audience: brand.audience,
          voice: brand.voice,
          products: brand.products,
          value_props: brand.valueProps,
          proof_points: brand.proofPoints || [],
          site: crawl.domain,
          formats: {
            story: 'one text-led image: headline, a turn in the brand colour, one or two short paragraphs, a background band',
            diagram: 'one image built around a diagram of how something works',
            product: hasProductImages ? 'one image built around a real screenshot of the product from the site' : 'NOT AVAILABLE — the site has no usable product screenshots',
            carousel: '3–6 slides that make one argument, mixing the layouts above',
          },
          twists: TWISTS,
        };
      },
    }),
    list_angles: tool({
      description: 'Every subject the site supports, with how many times each has been posted and when last.',
      inputSchema: z.object({}),
      execute: async () => {
        const current = loadPlan(brand);
        return current.angles.map((a) => {
          const on = current.posts.filter((p) => p.angleId === a.id);
          return { id: a.id, kind: a.kind, title: a.title, summary: a.summary, posted: on.length, last_posted: on[on.length - 1]?.createdAt || null };
        });
      },
    }),
    past_posts: tool({
      description: 'The feed so far, newest first: what each post was asked to do, its format, platforms, headlines and caption.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(60).default(20) }),
      execute: async ({ limit }) => {
        const current = loadPlan(brand);
        const angleTitle = (id: string) => current.angles.find((a) => a.id === id)?.title || id;
        return current.posts
          .slice(-limit)
          .reverse()
          .map((p) => ({
            when: p.createdAt,
            angle: angleTitle(p.angleId),
            twist: p.twist,
            format: p.format,
            slides: p.slides ?? p.headlines.length,
            platforms: p.platforms ?? Object.keys(p.files),
            sold: p.cta,
            brief: p.brief,
            headlines: p.headlines,
            caption: p.caption.slice(0, 300),
            why: p.note,
          }));
      },
    }),
    search_site: tool({
      description: "Passages from the brand's site that match a query, with the page each came from.",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        return searchSite(crawl, query);
      },
    }),
    // ---- the weekly content plan (server/contentPlan.ts) ----
    read_skill: tool({
      description: `Reads one of the social skills in full (its SKILL.md). Skills: ${listSkills().map((k) => `${k.name} — ${k.description.slice(0, 160)}`).join(' | ')}`,
      inputSchema: z.object({ name: z.string() }),
      execute: async ({ name }) => readSkill(name) ?? { error: `no skill named ${name}`, skills: listSkills().map((k) => k.name) },
    }),
    read_brand_file: tool({
      description: "Reads the brand's about-me.md or voice.md — the project files the social skills read before they write.",
      inputSchema: z.object({ name: z.enum(['about-me.md', 'voice.md']) }),
      execute: async ({ name }) => brandFile(brand, name),
    }),
    web_search: tool({
      description: 'Searches the web for pages published in the last days (7 by default): title, link, publish date and the start of the text. For the week\'s stories in the brand\'s field, and the words and hashtags people use.',
      inputSchema: z.object({ query: z.string(), days: z.number().int().min(1).max(30).optional() }),
      execute: async ({ query, days }) => webSearch(query, days ?? 7),
    }),
    read_page: tool({
      description: 'Reads one web page (title, publish date, text), to check a story and its date.',
      inputSchema: z.object({ url: z.string() }),
      execute: async ({ url }) => readPage(url),
    }),
    find_posts: tool({
      description: 'Finds recent public posts on a platform (linkedin, x, instagram, facebook) about a topic — each with its link, date and the hashtags it uses. For the hashtags and words people in the field use this week.',
      inputSchema: z.object({ query: z.string(), platform: z.enum(['linkedin', 'x', 'instagram', 'facebook']), days: z.number().int().min(1).max(30).optional() }),
      execute: async ({ query, platform, days }) => findPosts(query, platform, days ?? 14),
    }),
    content_plans: tool({
      description: "The brand's weekly content plans, newest first: each week's storyline, pillars, formats, hooks, keywords and hashtags — what earlier weeks already did.",
      inputSchema: z.object({}),
      execute: async () =>
        listPlans(brand).map((p) => ({
          weekStart: p.weekStart,
          storyline: p.storyline,
          pillars: p.pillars,
          keywords: p.keywords,
          hashtags: p.hashtags,
          items: p.days.flatMap((d) => d.items.map((i) => ({ date: d.date, platform: i.platform, kind: i.kind, title: i.title, format: i.format, framework: i.framework }))),
        })),
    }),
    get_content_plan: tool({
      description: 'One week\'s content plan in full (any date in the week; this week when left out).',
      inputSchema: z.object({ date: z.string().optional() }),
      execute: async ({ date }) => getPlan(brand, weekOf(date || new Date())) ?? { error: 'no plan for that week yet' },
    }),
    save_content_plan: tool({
      description: 'Saves a content plan into its week: new days are added, days already planned are refused unless listed in replace, and the other days stay. The week-level fields (storyline, why, pillars, research, keywords, hashtags) replace the week\'s. It shows in the Contents tab.',
      inputSchema: z.object({
        replace: z.array(z.string()).optional().describe('Dates (YYYY-MM-DD) that already have a plan and that they asked you to change. Any other already-planned date is refused.'),
        weekStart: z.string().describe('The first day of the plan, YYYY-MM-DD. Each day is filed under its own Monday-to-Sunday week.'),
        storyline: z.string().describe("The week's one storyline, in a sentence or two."),
        why: z.string().describe('Why this storyline this week: the stories, the audience, what it builds on and what it avoids repeating.'),
        pillars: z.array(z.string()),
        research: z.array(z.object({ title: z.string(), url: z.string(), date: z.string(), angle: z.string() })).describe('The dated stories the storyline rests on, as found (niche-research).'),
        researchNote: z.string().describe("niche-research's coverage note: what was searched, the date window, what could not be reached."),
        keywords: z.record(z.string(), z.array(z.string())).describe('Per platform (hashtag-seo).'),
        hashtags: z.record(z.string(), z.array(z.string())).describe('Per platform (hashtag-seo).'),
        hashtagNote: z.string().describe('Where the keywords and hashtags came from and what changed from last week.'),
        days: z.array(
          z.object({
            date: z.string().describe('YYYY-MM-DD'),
            theme: z.string().describe("The day's part of the storyline."),
            items: z.array(
              z.object({
                platform: z.string(),
                kind: z.enum(['image', 'carousel', 'video']),
                slides: z.number().int().min(3).max(6).optional().describe('For a carousel: its number of slides (each slide is an image and costs a credit).'),
                title: z.string(),
                format: z.string().describe('The content-matrix format.'),
                hook: z.string().describe('The opening lines (hook-generator).'),
                framework: z.string().describe('The post-formatter framework.'),
                story: z.string().describe('What the post says and shows.'),
                why: z.string().describe('Why this post, this day, this platform.'),
                keywords: z.array(z.string()),
                hashtags: z.array(z.string()),
                sources: z.array(z.string()).describe('The research links or site pages its facts come from.'),
                time: z.string().optional().describe('Suggested time, HH:MM.'),
              })
            ),
          })
        ),
      }),
      execute: async ({ replace, ...plan }) => {
        // a plan is made to be made: what it will cost has to fit the credits left
        const items = plan.days.flatMap((d) => d.items);
        const unsized = items.filter((i) => i.kind === 'carousel' && !i.slides);
        if (unsized.length) return { error: `Not saved: give each carousel its number of slides (${unsized.map((i) => i.title).join('; ')}).` };
        const needed = items.reduce((n, i) => n + (i.kind === 'video' ? CREDIT_PRICES.video : CREDIT_PRICES.image * (i.kind === 'carousel' ? i.slides! : 1)), 0);
        if (creditsAvailable(userId) < needed) return { error: noCredits(userId, needed, 'save no plan; plan only what fits, or nothing when none are left') };
        // a day that already has a plan is kept unless they asked to change it
        const taken = plannedDates(brand, plan.days.map((d) => d.date));
        const clash = taken.filter((d) => !(replace || []).includes(d));
        if (clash.length)
          return {
            error: `Not saved: ${clash.join(', ')} already have a plan. Keep those days (leave them out and plan only the empty ones), or — only when they asked to change those days — list them in replace.`,
          };
        const saved = saveContentPlan(brand, plan);
        return { savedWeeks: saved.map((w) => w.weekStart), days: plan.days.length, posts: plan.days.reduce((n, d) => n + d.items.length, 0), shownIn: 'the Contents tab' };
      },
    }),
    generate_post: tool({
      description:
        'Makes one finished post from your brief with the production pipeline (writing, fact-check, images) for the platforms given, and adds it to the feed. Takes a minute or two.',
      inputSchema: z.object({
        brief: z.string().describe('The full brief, as described in your instructions.'),
        platforms: z.array(platformEnum).min(1),
        format: z.enum(['story', 'diagram', 'product', 'carousel']),
        slides: z.number().int().min(1).max(6),
        sells: z.boolean().describe('true when the post ends with a call to action'),
        angle_id: z.string().default('').describe('An id from list_angles, when the post tells one of them.'),
        twist: z.string().default('').describe('A twist id from brand_overview, or your own words.'),
        why: z.string().describe('One sentence: why this post, now.'),
        planned: z.object({ date: z.string(), title: z.string() }).optional().describe('When this makes a post from the content plan: its day (YYYY-MM-DD) and title as in the plan, so the plan marks it made.'),
      }),
      execute: async (input, { toolCallId }) => {
        if (input.format === 'product' && !hasProductImages) return { error: 'The site has no product screenshots; choose another format.' };
        const slides = input.format === 'carousel' ? Math.max(3, input.slides) : input.slides;
        // credits: one per image, on every platform
        const needed = postCredits(slides, input.platforms.length);
        if (creditsAvailable(userId) < needed) return { error: noCredits(userId, needed, 'make nothing') };
        const { PLATFORM_SPECS } = await import('./platforms');
        // the size chosen in the composer wins over the platform's own
        const specs = Object.fromEntries(input.platforms.map((p) => [p, args.size ? { ...PLATFORM_SPECS[p], ratio: args.size } : PLATFORM_SPECS[p]]));
        const result = await generatePost({
          brand,
          crawl,
          platforms: specs,
          request: {
            brief: input.brief,
            angleId: input.angle_id || undefined,
            twist: input.twist,
            format: input.format,
            slides,
            cta: input.sells,
            requestedBy: 'planner',
            note: input.why,
          },
          onProgress: (e) => {
            const now = progress.get(toolCallId) || { stage: 'writing', headlines: [], platforms: input.platforms, images: {}, ratio: args.size || undefined };
            if (e.stage === 'written') Object.assign(now, { stage: 'drawing', headlines: e.headlines });
            if (e.stage === 'slide') now.images[e.platform] = [...(now.images[e.platform] || []), mediaUrl(e.file)];
            report(toolCallId, now);
          },
        });
        const row: PostRow = {
          id: result.post.id,
          brand_id: brand.id,
          session_id: sessionId,
          created_at: result.post.createdAt,
          format: result.post.format,
          slides: result.post.slides ?? result.slides.length,
          platforms: JSON.stringify(Object.keys(result.post.files)),
          caption: result.post.caption,
          headlines: JSON.stringify(result.post.headlines),
          files: JSON.stringify(result.post.files),
          brief: input.brief,
          why: input.why,
          sells: input.sells ? 1 : 0,
        };
        savePost(row);
        const images = Object.values(result.post.files).reduce((n, list) => n + list.length, 0);
        const left = charge(userId, postCredits(images, 1), `${result.post.format} post, ${images} image${images === 1 ? '' : 's'}`, row.id);
        const card = toCard(row);
        addTimeline(sessionId, 'post', card);
        emit({ type: 'post', post: card });
        // a planned post: the plan records it as made, with its post
        const marked = input.planned ? markMade(brand, input.planned.date, input.planned.title, card.id) : undefined;
        return { id: card.id, platforms: input.platforms, headlines: card.headlines, caption: card.caption, credits: { charged: images * CREDIT_PRICES.image, left }, ...(input.planned ? { markedInPlan: marked } : {}) };
      },
    }),
  };

  // a video turn sees the brand, the project and HyperFrames only; a post turn never makes a video
  // const { brand_assets, start_video, read_skill, read_file, write_file, edit_file, run, look, finish_video, ...postTools } = tools;
  // const videoTools = { brand_assets, start_video, read_skill, read_file, write_file, edit_file, run, look, finish_video };
  const { request_video, ...postTools } = tools;
  const videoTools = { request_video, video_status: tools.video_status, credits_left: tools.credits_left, brand_overview: tools.brand_overview, search_site: tools.search_site };

  const chosen = [
    args.platform && PLATFORM_LABEL[args.platform] ? `Platform chosen in the composer: ${PLATFORM_LABEL[args.platform]}` : '',
    args.size ? `Size chosen in the composer: ${args.size} (applied to every post automatically)` : '',
  ].filter(Boolean);
  const content = chosen.length ? `${args.text}\n\n[${chosen.join('. ')}]` : args.text;
  const userMessage: ModelMessage = { role: 'user', content };
  const messages: ModelMessage[] = [...(getModelMessages(sessionId) as ModelMessage[]), userMessage];

  let pending = '';
  // tool call id → its timeline row, completed when the call returns
  calls = new Map<string, { row: number; data: Record<string, unknown> }>();
  const finish = (id: string, output: unknown, state: 'done' | 'error') => {
    const at = Date.now();
    const call = calls.get(id);
    if (call) {
      Object.assign(call.data, { output: clip(output), state, endedAt: at });
      updateTimeline(call.row, call.data);
    }
    emit({ type: 'tool-result', id, output: clip(output), state, at });
  };
  const flush = () => {
    if (pending.trim()) addTimeline(sessionId, 'assistant', { text: pending });
    pending = '';
  };

  try {
    const result = streamText({
      model,
      system: mainPrompt(brand, crawl.domain, creditStatus(userId)),
      messages,
      tools: isVideo ? videoTools : postTools,
      stopWhen: stepCountIs(MAX_STEPS),
      // the images `look` just returned, as a user message after the tool results (carried forward to later steps)
      prepareStep: ({ messages: now, stepNumber }) => {
        // in video mode the first step must be a tool call (request_video, or video_status for a question
        // about videos): a reply alone once told the user a video was being made when none was queued
        if (isVideo && stepNumber === 0) return { toolChoice: 'required' as const };
        if (!seen.length) return undefined;
        const shown = seen.splice(0);
        const content = shown.flatMap((s) => {
          const [head, data] = s.image.split(',', 2);
          return [
            { type: 'text' as const, text: `image ${s.path}` },
            { type: 'image' as const, image: data, mediaType: head.slice(5, head.indexOf(';')) },
          ];
        });
        return { messages: [...now, { role: 'user' as const, content }] };
      },
    });
    for await (const part of result.fullStream) {
      const p = part as Record<string, unknown>;
      if (p.type === 'text-delta') {
        const piece = String(p.text ?? '');
        pending += piece;
        emit({ type: 'text', text: piece });
      } else if (p.type === 'reasoning-delta') {
        const piece = String(p.text ?? '');
        if (piece) emit({ type: 'reasoning', text: piece });
      } else if (p.type === 'tool-call') {
        flush();
        const id = String(p.toolCallId);
        const name = String(p.toolName);
        const input = (p.input ?? {}) as Record<string, unknown>;
        const at = Date.now();
        const data: Record<string, unknown> = { callId: id, name, label: label(name, input), input, state: 'running', startedAt: at, progress: progress.get(id) };
        calls.set(id, { row: addTimeline(sessionId, 'tool', data), data });
        emit({ type: 'tool', id, name, label: String(data.label), input, at });
      } else if (p.type === 'tool-result') {
        const output = p.output;
        const failed = typeof output === 'object' && output !== null && typeof (output as { error?: unknown }).error === 'string';
        finish(String(p.toolCallId), output, failed ? 'error' : 'done');
      } else if (p.type === 'tool-error') {
        finish(String(p.toolCallId), { error: String((p as { error?: unknown }).error).slice(0, 500) }, 'error');
      } else if (p.type === 'error') {
        throw new Error(String((p as { error?: unknown }).error ?? 'agent stream error'));
      }
    }
    flush();
    addModelMessages(sessionId, [userMessage, ...((await result.response).messages as unknown[])]);
  } catch (err) {
    flush();
    const text = (err as Error).message.slice(0, 500);
    addTimeline(sessionId, 'error', { text });
    emit({ type: 'error', text });
    // keep the user's message in the model's history so the next turn still has it
    addModelMessages(sessionId, [userMessage]);
  }
  emit({ type: 'done' });
}
