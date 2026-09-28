import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../src/types/brand';

/**
 * The weekly content plan: what the brand posts each day of a week, and why. The editor agent writes it
 * with the social skills in server/skills/social/ (content-matrix, niche-research, hook-generator,
 * post-formatter from charlie947/social-media-skills, copied as they are, plus Postbly's hashtag-seo),
 * reading the brand as the about-me.md / voice.md those skills expect, and searching the web for the
 * week's stories. Plans are kept per brand, one file per week.
 */

const SKILLS_DIR = path.resolve('server', 'skills', 'social');

// ---------- skills ----------

export function listSkills(): Array<{ name: string; description: string }> {
  return fs
    .readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(SKILLS_DIR, d.name, 'SKILL.md')))
    .map((d) => {
      const text = fs.readFileSync(path.join(SKILLS_DIR, d.name, 'SKILL.md'), 'utf8');
      const m = /description:\s*>?\s*\n?([\s\S]*?)\n---/.exec(text);
      return { name: d.name, description: (m?.[1] || '').replace(/\s+/g, ' ').trim() };
    });
}

export function readSkill(name: string): string | null {
  const file = path.join(SKILLS_DIR, name.replace(/[^\w-]/g, ''), 'SKILL.md');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

// ---------- the brand, as the skills' about-me.md and voice.md ----------

export function brandFile(brand: BrandProfile, name: string): string | null {
  const list = (xs?: string[]) => (xs && xs.length ? xs.map((x) => `- ${x}`).join('\n') : '- (none recorded)');
  if (name === 'about-me.md')
    return `# About ${brand.brandName}

This is a company brand, not a person: posts speak as ${brand.brandName}, never as "I" with a personal story.

- Name: ${brand.brandName}
- Website: ${brand.url}
- Tagline: ${brand.tagline}
- Industry / niche: ${brand.industry}
- What it does: ${brand.description}
- Audience: ${brand.audience}

## Products
${(brand.products || []).map((p) => `- ${p.name}: ${p.description}`).join('\n') || '- (none recorded)'}

## Value
${list(brand.valueProps)}

## Proof (facts from the site)
${list(brand.proofPoints)}

## Competitors
${list(brand.competitors)}
`;
  if (name === 'voice.md')
    return `# ${brand.brandName} voice

- Voice: ${brand.voice}
- Archetype: ${brand.archetype}
- Speaks as the company ("we"), to the audience above.
- Facts only from the site (about-me.md): no invented numbers, customers or results.
- Hashtags: used at the end of posts, chosen by the hashtag-seo skill.
`;
  return null;
}

// ---------- the web, last days ----------

export async function webSearch(query: string, days = 7): Promise<Array<{ title: string; url: string; published: string | null; text: string }> | { error: string }> {
  const key = process.env.EXA_API_KEY;
  if (!key) return { error: 'web search is not configured (EXA_API_KEY)' };
  const res = await fetch('https://api.exa.ai/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key },
    body: JSON.stringify({
      query,
      numResults: 10,
      startPublishedDate: new Date(Date.now() - days * 86400_000).toISOString(),
      contents: { text: { maxCharacters: 1500 } },
    }),
    signal: AbortSignal.timeout(30000),
  }).catch((err: Error) => ({ ok: false, status: 0, text: async () => err.message }) as unknown as Response);
  if (!res.ok) return { error: `web search failed: ${res.status} ${(await res.text()).slice(0, 200)}` };
  const data = (await res.json()) as { results?: Array<{ title?: string; url: string; publishedDate?: string; text?: string }> };
  return (data.results || []).map((r) => ({ title: r.title || r.url, url: r.url, published: r.publishedDate || null, text: (r.text || '').slice(0, 1500) }));
}

const PLATFORM_DOMAINS: Record<string, string[]> = {
  linkedin: ['linkedin.com'],
  x: ['x.com', 'twitter.com'],
  instagram: ['instagram.com'],
  facebook: ['facebook.com'],
};

/** Recent public posts on a platform about a topic, with the hashtags each one uses (as written in the post). */
export async function findPosts(query: string, platform: string, days = 14): Promise<Array<{ url: string; published: string | null; hashtags: string[]; text: string }> | { error: string }> {
  const key = process.env.EXA_API_KEY;
  if (!key) return { error: 'post search is not configured (EXA_API_KEY)' };
  const domains = PLATFORM_DOMAINS[platform.toLowerCase()];
  if (!domains) return { error: `no post search for ${platform}; use one of ${Object.keys(PLATFORM_DOMAINS).join(', ')}` };
  const res = await fetch('https://api.exa.ai/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key },
    body: JSON.stringify({
      query,
      numResults: 20,
      includeDomains: domains,
      startPublishedDate: new Date(Date.now() - days * 86400_000).toISOString(),
      contents: { text: { maxCharacters: 3000 } },
    }),
    signal: AbortSignal.timeout(30000),
  }).catch(() => null);
  if (!res?.ok) return { error: `post search failed: ${res?.status ?? 'no response'}` };
  const data = (await res.json()) as { results?: Array<{ url: string; publishedDate?: string; text?: string }> };
  return (data.results || []).map((r) => ({
    url: r.url,
    published: r.publishedDate || null,
    hashtags: [...new Set((r.text || '').match(/#[A-Za-z][\w]*/g) || [])],
    text: (r.text || '').slice(0, 600),
  }));
}

export async function readPage(url: string): Promise<{ title: string; published: string | null; text: string } | { error: string }> {
  const key = process.env.EXA_API_KEY;
  if (!key) return { error: 'page reading is not configured (EXA_API_KEY)' };
  const res = await fetch('https://api.exa.ai/contents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key },
    body: JSON.stringify({ ids: [url], text: { maxCharacters: 8000 }, livecrawl: 'fallback' }),
    signal: AbortSignal.timeout(30000),
  }).catch(() => null);
  if (!res?.ok) return { error: `could not read ${url}` };
  const r = ((await res.json()) as { results?: Array<{ title?: string; publishedDate?: string; text?: string }> }).results?.[0];
  return r?.text ? { title: r.title || url, published: r.publishedDate || null, text: r.text } : { error: `no text at ${url}` };
}

// ---------- plans ----------

export type PlanItem = {
  platform: string;
  kind: 'image' | 'carousel' | 'video';
  /** a carousel's number of slides */
  slides?: number;
  title: string;
  /** the content-matrix format */
  format: string;
  /** the opening lines (hook-generator) */
  hook: string;
  /** the post-formatter framework */
  framework: string;
  story: string;
  why: string;
  keywords: string[];
  hashtags: string[];
  sources: string[];
  time?: string;
  /** set when the planned post was made: the post it became */
  postId?: string;
  madeAt?: string;
};
export type ContentPlan = {
  weekStart: string;
  createdAt: string;
  updatedAt: string;
  storyline: string;
  why: string;
  pillars: string[];
  research: Array<{ title: string; url: string; date: string; angle: string }>;
  researchNote: string;
  keywords: Record<string, string[]>;
  hashtags: Record<string, string[]>;
  hashtagNote: string;
  days: Array<{ date: string; theme: string; items: PlanItem[] }>;
};

const plansDir = (brand: BrandProfile) => path.resolve('.data', 'brands', brand.id, 'content-plans');

/** Monday of the week a date falls in, as YYYY-MM-DD. */
export function weekOf(date: string | Date = new Date()): string {
  const d = new Date(typeof date === 'string' ? `${date.slice(0, 10)}T12:00:00` : date);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function listPlans(brand: BrandProfile): ContentPlan[] {
  const dir = plansDir(brand);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as ContentPlan)
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
}

export function getPlan(brand: BrandProfile, weekStart: string): ContentPlan | null {
  const file = path.join(plansDir(brand), `${weekOf(weekStart)}.json`);
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as ContentPlan) : null;
}

/**
 * Saves a plan. Its days are filed under the Monday-to-Sunday week each date falls in (a plan for the
 * coming seven days usually spans two), each week keeping the plan's storyline and research.
 */
/** Dates among these that already have planned posts. */
export function plannedDates(brand: BrandProfile, dates: string[]): string[] {
  return dates.filter((date) => (getPlan(brand, weekOf(date))?.days || []).some((d) => d.date === date && d.items.length > 0));
}

export function savePlan(brand: BrandProfile, plan: Omit<ContentPlan, 'createdAt' | 'updatedAt'>): ContentPlan[] {
  const weeks = new Map<string, typeof plan.days>();
  for (const d of plan.days) weeks.set(weekOf(d.date), [...(weeks.get(weekOf(d.date)) || []), d]);
  if (!weeks.size) weeks.set(weekOf(plan.weekStart), []);
  return [...weeks].map(([weekStart, days]) => saveWeek(brand, { ...plan, weekStart, days }));
}

function saveWeek(brand: BrandProfile, plan: Omit<ContentPlan, 'createdAt' | 'updatedAt'>): ContentPlan {
  const weekStart = weekOf(plan.weekStart);
  const before = getPlan(brand, weekStart);
  const now = new Date().toISOString();
  // the days given replace those dates; the week's other days stay
  const given = new Set(plan.days.map((d) => d.date));
  const days = [...(before?.days || []).filter((d) => !given.has(d.date)), ...plan.days].sort((a, b) => a.date.localeCompare(b.date));
  const saved: ContentPlan = { ...plan, days, weekStart, createdAt: before?.createdAt || now, updatedAt: now };
  fs.mkdirSync(plansDir(brand), { recursive: true });
  fs.writeFileSync(path.join(plansDir(brand), `${weekStart}.json`), JSON.stringify(saved, null, 2));
  return saved;
}

/** Marks a planned post as made, with the post it became. Matched by its day and title; false when not found. */
export function markMade(brand: BrandProfile, date: string, title: string, postId: string): boolean {
  const plan = getPlan(brand, weekOf(date));
  const item = plan?.days.find((d) => d.date === date)?.items.find((i) => i.title.trim().toLowerCase() === title.trim().toLowerCase());
  if (!plan || !item) return false;
  item.postId = postId;
  item.madeAt = new Date().toISOString();
  plan.updatedAt = item.madeAt;
  fs.writeFileSync(path.join(plansDir(brand), `${plan.weekStart}.json`), JSON.stringify(plan, null, 2));
  return true;
}
