import fs from 'fs';
import path from 'path';
import { BrandProfile } from '../src/types/brand';
import { CrawlResult } from './scraper';
import { orJson } from './openrouter';
import { siteText } from './pipeline';
import { PostBrief, adaptSlides, renderCarouselSlides, storyAssets, storyboardCarousel, CarouselSlide } from './carousel';

// The content plan turns one crawl into an endless run of posts: a list of
// angles from the site, each told again and again through a different twist
// and format, with a record of what went out so nothing repeats.

export interface Angle {
  id: string;
  kind: string;
  title: string;
  summary: string;
  facts: string[];
  page: string;
  addedAt: string;
}

export interface PostRecord {
  id: string;
  createdAt: string;
  angleId: string;
  twist: string;
  format: PostBrief['format'] | 'video';
  cta: boolean;
  headlines: string[];
  caption: string;
  files: Record<string, string[]>;
  // what was asked for, and by whom — the planner reads these back next time
  brief?: string;
  slides?: number;
  platforms?: string[];
  requestedBy?: 'rotation' | 'person' | 'planner';
  note?: string;
}

export interface ContentPlan {
  brandId: string;
  anglesFromCrawl: string;
  angles: Angle[];
  posts: PostRecord[];
}

export const TWISTS: Array<{ id: string; text: string }> = [
  { id: 'myth', text: 'Myth vs reality: name a belief the audience holds, then show what is actually true, using the facts.' },
  { id: 'day-in-the-life', text: "A moment in the reader's working day: open on something they will recognise, then show what this changes." },
  { id: 'before-after', text: 'Before and after: the same task without the product and with it.' },
  { id: 'mistake', text: 'The mistake to avoid: one thing teams get wrong here, what it costs them, what to do instead.' },
  { id: 'step-by-step', text: 'How it works, step by step, in the order it happens.' },
  { id: 'contrarian', text: 'A contrarian take: challenge a common practice in the industry, backed by the facts.' },
  { id: 'question', text: 'Open on a sharp question the reader cannot answer yet, then answer it with the facts.' },
  { id: 'one-detail', text: 'Zoom into one small, concrete detail and show why it matters more than it looks.' },
  { id: 'checklist', text: 'A short checklist: 3–4 things to check, each tied to what the product does.' },
  { id: 'comparison', text: 'Compare the usual way with this one on 2–3 concrete points.' },
  { id: 'why-it-exists', text: 'Why this exists: the problem that made the team build it, told plainly.' },
  { id: 'objection', text: 'Answer the objection a sceptical buyer would raise about this, directly.' },
];

// The order formats come round in; carousels are the heaviest, so they come less often.
const FORMAT_CYCLE: PostBrief['format'][] = ['story', 'diagram', 'carousel', 'story', 'product', 'diagram', 'story', 'carousel'];
const CTA_EVERY = 4;
const HISTORY_PER_ANGLE = 8;
const HISTORY_RECENT = 12;

function planPath(brand: BrandProfile): string {
  const dir = brand.crawlFile ? path.dirname(brand.crawlFile) : path.join('.data', 'brands', brand.id);
  return path.join(dir, 'content-plan.json');
}

export function loadPlan(brand: BrandProfile): ContentPlan {
  try {
    return JSON.parse(fs.readFileSync(planPath(brand), 'utf-8')) as ContentPlan;
  } catch {
    return { brandId: brand.id, anglesFromCrawl: '', angles: [], posts: [] };
  }
}

export function savePlan(brand: BrandProfile, plan: ContentPlan): void {
  fs.mkdirSync(path.dirname(planPath(brand)), { recursive: true });
  fs.writeFileSync(planPath(brand), JSON.stringify(plan, null, 2));
}

// Angles are written once per crawl; a newer crawl only adds what is new.
export async function ensureAngles(brand: BrandProfile, crawl: CrawlResult, plan: ContentPlan): Promise<void> {
  if (plan.anglesFromCrawl === crawl.crawledAt && plan.angles.length) return;
  const known = plan.angles.map((a) => `- ${a.title}`).join('\n');
  const out = await orJson<{ angles: Array<Omit<Angle, 'id' | 'addedAt'>> }>({
    system:
      "You are a B2B content strategist. From a company's own website you list every distinct thing worth posting about on social media. Each angle is grounded in what the site says; you never invent features, numbers or customers.",
    prompt: `BRAND: ${brand.brandName} — ${brand.tagline}
WHAT IT IS: ${brand.description}
AUDIENCE: ${brand.audience}

SITE TEXT (every page, as rendered):
${siteText(crawl, 40000)}

${known ? `ANGLES ALREADY IN THE PLAN (do not repeat them; list only what they miss):\n${known}\n\n` : ''}List ${known ? 'the angles still missing' : '15–30 angles'}. Cover every feature, use case, problem the product solves, audience it serves, objection a buyer raises, proof the site states, comparison with the usual way of working, and how it works under the hood. Each angle:
- kind: feature | use-case | problem | audience | objection | proof | comparison | how-it-works | vision
- title: the angle in at most 10 words
- summary: what a post on it would argue, one sentence
- facts: 2–5 short facts from the site text that a post on this angle can use, close to the site's wording
- page: the URL of the page the facts come from`,
    schema: {
      type: 'OBJECT',
      properties: {
        angles: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING' },
              title: { type: 'STRING' },
              summary: { type: 'STRING' },
              facts: { type: 'ARRAY', items: { type: 'STRING' } },
              page: { type: 'STRING' },
            },
            required: ['kind', 'title', 'summary', 'facts', 'page'],
          },
        },
      },
      required: ['angles'],
    },
  });
  const now = new Date().toISOString();
  const seen = new Set(plan.angles.map((a) => a.title.toLowerCase()));
  for (const a of out.angles || []) {
    if (!a.title || seen.has(a.title.toLowerCase()) || !(a.facts || []).length) continue;
    seen.add(a.title.toLowerCase());
    plan.angles.push({ ...a, id: `ang-${plan.angles.length + 1}`, addedAt: now });
  }
  plan.anglesFromCrawl = crawl.crawledAt;
}

// Next post: the angle that has waited longest, the twist it has had least,
// and the format whose turn it is (never the same format twice in a row).
function pickNext(all: ContentPlan, hasProductImages: boolean): { angle: Angle; twist: (typeof TWISTS)[number]; format: PostBrief['format']; cta: boolean } {
  // videos keep their own rotation (videoStory)
  const plan = { ...all, posts: all.posts.filter((p) => p.format !== 'video') };
  const lastUse = new Map<string, number>();
  plan.posts.forEach((p, i) => lastUse.set(p.angleId, i));
  const angle = [...plan.angles].sort((a, b) => (lastUse.get(a.id) ?? -1) - (lastUse.get(b.id) ?? -1))[0];

  const used = plan.posts.filter((p) => p.angleId === angle.id);
  const twistCount = (id: string) => used.filter((p) => p.twist === id).length;
  const fewest = Math.min(...TWISTS.map((t) => twistCount(t.id)));
  const candidates = TWISTS.filter((t) => twistCount(t.id) === fewest);
  const recentTwists = plan.posts.slice(-3).map((p) => p.twist);
  const twist = candidates.find((t) => !recentTwists.includes(t.id)) || candidates[plan.posts.length % candidates.length];

  const lastFormat = plan.posts[plan.posts.length - 1]?.format;
  let format: PostBrief['format'] = 'story';
  for (let k = 0; k < FORMAT_CYCLE.length; k++) {
    const f = FORMAT_CYCLE[(plan.posts.length + k) % FORMAT_CYCLE.length];
    if (f === 'product' && !hasProductImages) continue;
    if (f === lastFormat) continue;
    format = f;
    break;
  }
  return { angle, twist, format, cta: plan.posts.length % CTA_EVERY === CTA_EVERY - 1 };
}

export interface GenerateRequest {
  // what the post must do, in words; the story writer follows it
  brief?: string;
  // an angle from the plan to tell; without one the brief is the whole subject
  angleId?: string;
  // a twist id from TWISTS, or free words; empty lets the writer choose
  twist?: string;
  format: PostBrief['format'];
  slides?: number;
  cta?: boolean;
  requestedBy?: PostRecord['requestedBy'];
  note?: string;
}

// THE generation tool: one brief in, one finished post out — story writer, fact-check,
// one image call per slide, for exactly the platforms asked for. Every post it makes
// is recorded in the content plan, so the next one can read it.
export async function generatePost(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  platforms: Record<string, { name: string; ratio: string }>;
  request: GenerateRequest;
  /** Where the post is up to: story written (its headlines), then each slide as it is drawn. */
  onProgress?: (e: { stage: 'writing' } | { stage: 'written'; headlines: string[] } | { stage: 'slide'; platform: string; index: number; file: string }) => void;
}): Promise<{ post: PostRecord; angle: Angle; slides: CarouselSlide[]; removedClaims: string[] }> {
  const { brand, crawl, request } = args;
  args.onProgress?.({ stage: 'writing' });
  const plan = loadPlan(brand);
  const planned = plan.angles.find((x) => x.id === request.angleId);
  const angle: Angle = planned || {
    id: 'brief',
    kind: 'brief',
    title: (request.brief || 'Brief').split('\n')[0].slice(0, 100),
    summary: request.brief || '',
    facts: [],
    page: crawl.url,
    addedAt: new Date().toISOString(),
  };
  const twistText = TWISTS.find((t) => t.id === request.twist)?.text ?? request.twist ?? '';
  const history = [
    ...plan.posts
      .filter((p) => planned && p.angleId === angle.id)
      .slice(-HISTORY_PER_ANGLE)
      .map((p) => `[${p.twist}, ${p.format}] ${p.headlines.join(' / ')}`),
    ...plan.posts
      .filter((p) => !planned || p.angleId !== angle.id)
      .slice(-HISTORY_RECENT)
      .map((p) => `[recent post] ${p.headlines[0] || ''}`),
  ];
  const cta = !!request.cta;

  // the story is written for the first platform's shape; any other shape in
  // the request gets the same post re-composed for its own canvas
  const ratios = [...new Set(Object.values(args.platforms).map((p) => p.ratio))];
  const board = await storyboardCarousel({
    brand,
    theme: angle.title,
    crawl,
    canvas: ratios[0],
    post: {
      angleTitle: angle.title,
      angleSummary: angle.summary,
      facts: angle.facts,
      twist: twistText,
      format: request.format,
      cta,
      history,
      direction: request.brief,
      slides: request.slides,
    },
  });

  args.onProgress?.({ stage: 'written', headlines: board.slides.map((s) => [s.headline, s.accentLine].filter(Boolean).join(' ')) });

  const byRatio: Record<string, CarouselSlide[]> = { [ratios[0]]: board.slides };
  for (const ratio of ratios.slice(1)) byRatio[ratio] = await adaptSlides({ brand, slides: board.slides, from: ratios[0], to: ratio, crawl });

  const id = `post-${plan.posts.length + 1}-${Date.now()}`;
  const baseDir = path.join('.data', 'campaigns', brand.id, id);
  fs.mkdirSync(baseDir, { recursive: true });
  fs.writeFileSync(
    path.join(baseDir, 'post.json'),
    JSON.stringify({ request, angle, caption: board.caption, slides: board.slides, byRatio, removedClaims: board.removedClaims }, null, 2)
  );
  const files: Record<string, string[]> = {};
  for (const [name, spec] of Object.entries(args.platforms)) {
    files[name] = await renderCarouselSlides({
      brand,
      slides: byRatio[spec.ratio],
      platform: spec,
      logoDataUrl: brand.logoUrl,
      outputDir: path.join(baseDir, name),
      assets: crawl.assets,
      onSlide: (index, file) => args.onProgress?.({ stage: 'slide', platform: name, index, file }),
    });
  }

  const post: PostRecord = {
    id,
    createdAt: new Date().toISOString(),
    angleId: angle.id,
    twist: TWISTS.find((t) => t.id === request.twist)?.id || request.twist || '',
    format: request.format,
    cta,
    headlines: board.slides.map((s) => [s.headline, s.accentLine].filter(Boolean).join(' ')),
    caption: board.caption,
    files,
    brief: request.brief,
    slides: board.slides.length,
    platforms: Object.keys(args.platforms),
    requestedBy: request.requestedBy,
    note: request.note,
  };
  const latest = loadPlan(brand);
  latest.posts.push(post);
  savePlan(brand, latest);
  return { post, angle, slides: board.slides, removedClaims: board.removedClaims };
}

// The fixed rotation: the angle that waited longest, the twist it had least, the format whose turn it is.
export async function makeNextPost(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  platforms: Record<string, { name: string; ratio: string }>;
}): Promise<{ post: PostRecord; angle: Angle; slides: CarouselSlide[]; removedClaims: string[] }> {
  const plan = loadPlan(args.brand);
  await ensureAngles(args.brand, args.crawl, plan);
  if (!plan.angles.length) throw new Error('No post angles could be drawn from the site.');
  savePlan(args.brand, plan);
  const hasProductImages = storyAssets(args.crawl).some((a) => a.category === 'product-ui');
  const { angle, twist, format, cta } = pickNext(plan, hasProductImages);
  return generatePost({ ...args, request: { angleId: angle.id, twist: twist.id, format, cta, requestedBy: 'rotation' } });
}

/**
 * What the next video is about — the same rotation the posts use, kept apart
 * from them: the angle that has waited longest for a VIDEO, the twist it has had
 * least, and everything already said (past videos in full, recent posts by
 * their headlines) so the new film tells a different story.
 */
export async function videoStory(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  angleId?: string;
  twist?: string;
}): Promise<{ angle: Angle; twistId: string; twistText: string; history: string[] }> {
  const plan = loadPlan(args.brand);
  await ensureAngles(args.brand, args.crawl, plan);
  savePlan(args.brand, plan);
  const videos = plan.posts.filter((p) => p.format === 'video');
  let angle = plan.angles.find((a) => a.id === args.angleId);
  if (!angle) {
    const lastUse = new Map<string, number>();
    videos.forEach((p, i) => lastUse.set(p.angleId, i));
    angle = [...plan.angles].sort((a, b) => (lastUse.get(a.id) ?? -1) - (lastUse.get(b.id) ?? -1))[0];
  }
  if (!angle) throw new Error('No angles could be drawn from the site.');
  let twist = TWISTS.find((t) => t.id === args.twist);
  if (!twist && !args.twist) {
    const onAngle = videos.filter((p) => p.angleId === angle!.id);
    const count = (id: string) => onAngle.filter((p) => p.twist === id).length;
    const fewest = Math.min(...TWISTS.map((t) => count(t.id)));
    const recent = videos.slice(-3).map((p) => p.twist);
    const candidates = TWISTS.filter((t) => count(t.id) === fewest);
    twist = candidates.find((t) => !recent.includes(t.id)) || candidates[videos.length % candidates.length];
  }
  const history = [
    ...videos.slice(-HISTORY_PER_ANGLE).map((p) => `[past video, ${p.twist}] ${p.headlines.join(' / ')}${p.note ? ` — ${p.note}` : ''}`),
    ...plan.posts.filter((p) => p.format !== 'video').slice(-HISTORY_RECENT).map((p) => `[recent post] ${p.headlines[0] || ''}`),
  ];
  return { angle, twistId: twist?.id || args.twist || '', twistText: twist?.text || args.twist || '', history };
}

/** A finished video joins the plan, so the next one knows what it said. */
export function recordVideo(brand: BrandProfile, v: { id: string; angleId: string; twist: string; headlines: string[]; caption: string; file: string; brief?: string; note?: string; requestedBy?: PostRecord['requestedBy'] }): void {
  const plan = loadPlan(brand);
  plan.posts.push({
    id: v.id,
    createdAt: new Date().toISOString(),
    angleId: v.angleId,
    twist: v.twist,
    format: 'video',
    cta: false,
    headlines: v.headlines,
    caption: v.caption,
    files: { video: [v.file] },
    brief: v.brief,
    platforms: ['video'],
    requestedBy: v.requestedBy,
    note: v.note,
  });
  savePlan(brand, plan);
}
