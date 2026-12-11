import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import type { Browser } from 'puppeteer';
import { BrandProfile, ClarifyQuestion } from '../src/types/brand';
import { CrawlResult, crawlSite, normalizeSiteUrl } from './scraper';
import { orJson } from './openrouter';
import { listBrands, saveBrand } from './brandStore';
import { contrast, normalizeHex, saturation } from './color';

export const CRAWL_VERSION = 2;

export function hexToBgTheme(hex?: string): string {
  if (!hex) return 'dark';
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum < 60) return 'dark';
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 40) return lum > 180 ? 'light' : 'slate';
  if (r > g && r > b) return 'crimson';
  if (g > r) return 'emerald';
  return 'warm-amber';
}

// ---------- looking at the site's images ----------

export function visionDataUrl(file: string, max = 768): string {
  const ext = path.extname(file).toLowerCase();
  if (fs.statSync(file).size < 350_000 && ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : `image/${ext.slice(1)}`;
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  }
  const out = path.join(os.tmpdir(), `na-vis-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`);
  try {
    execFileSync('sips', ['-Z', String(max), '-s', 'format', 'jpeg', '-s', 'formatOptions', '80', file, '--out', out], { timeout: 20000 });
    return `data:image/jpeg;base64,${fs.readFileSync(out).toString('base64')}`;
  } finally {
    try {
      fs.unlinkSync(out);
    } catch {
      // nothing to clean
    }
  }
}

export const ASSET_CATEGORIES = [
  'logo-mark',
  'logo-lockup',
  'product-ui',
  'photo',
  'illustration',
  'diagram',
  'texture-background',
  'people',
  'icon-set',
  'decorative',
  'other',
];

export async function describeAssets(crawl: CrawlResult): Promise<void> {
  for (let i = 0; i < crawl.assets.length; i += 8) {
    const batch = crawl.assets.slice(i, i + 8);
    const parts = batch.flatMap((a) => [
      `id ${a.id} — ${a.kind}, ${a.width}x${a.height}px, from page ${a.page}${a.alt ? `, alt "${a.alt}"` : ''}${a.context ? `, near heading "${a.context}"` : ''}`,
      { image: visionDataUrl(a.file) },
    ]);
    try {
      const out = await orJson<{
        assets: Array<{ id: string; category: string; description: string; textInImage: string; quality: number }>;
      }>({
        system:
          'You catalogue the images on a company website for the designer who will build its social ads. You describe only what is visible in each image; you never guess what the company does from a picture.',
        prompt: `Website: ${crawl.url} (${crawl.siteName || crawl.title}). ${batch.length} images follow, each after its id line. For each image return:
- id: exactly as given.
- category, exactly one of: ${ASSET_CATEGORIES.join(', ')}.
  logo-mark = a symbol or app icon on its own. logo-lockup = a wordmark, or symbol plus wordmark. product-ui = a screenshot or mock of the product's own interface. texture-background = an abstract surface, gradient, pattern or landscape used as a backdrop.
- description: what it shows, concretely, in 1–2 sentences. For product-ui, name the screen and the data visible on it.
- textInImage: the main readable text, at most 20 words; '' if none.
- quality 1–5: 5 = crisp, would look professional at full width in an ad; 3 = usable as a supporting element; 1 = tiny, blurred, badly cropped or irrelevant.`,
        parts,
        schema: {
          type: 'OBJECT',
          properties: {
            assets: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  id: { type: 'STRING' },
                  category: { type: 'STRING' },
                  description: { type: 'STRING' },
                  textInImage: { type: 'STRING' },
                  quality: { type: 'INTEGER' },
                },
                required: ['id', 'category', 'description', 'textInImage', 'quality'],
              },
            },
          },
          required: ['assets'],
        },
      });
      for (const r of out.assets || []) {
        const a = batch.find((x) => x.id === r.id);
        if (!a) continue;
        a.category = ASSET_CATEGORIES.includes(r.category) ? r.category : 'other';
        a.description = r.description || '';
        a.textInImage = r.textInImage || '';
        a.quality = Math.max(1, Math.min(5, Math.round(Number(r.quality) || 1)));
      }
    } catch (err) {
      console.warn('asset vision batch failed:', (err as Error).message);
    }
  }
}

// ---------- the brand profile ----------

export function siteText(crawl: CrawlResult, budget = 40000): string {
  const homeShare = 12000;
  const per = crawl.pages.length > 1 ? Math.floor((budget - homeShare) / (crawl.pages.length - 1)) : 0;
  return crawl.pages
    .map(
      (p, i) =>
        `### PAGE ${p.url}\nTITLE: ${p.title}${p.description ? `\nMETA DESCRIPTION: ${p.description}` : ''}\n${p.text.slice(0, i === 0 ? homeShare : per)}`
    )
    .join('\n\n');
}

const BRAND_SCHEMA = {
  type: 'OBJECT',
  properties: {
    brandName: { type: 'STRING' },
    tagline: { type: 'STRING' },
    industry: { type: 'STRING' },
    description: { type: 'STRING' },
    audience: { type: 'STRING' },
    voice: { type: 'STRING', description: 'How this brand writes and talks, 1-2 sentences' },
    archetype: { type: 'STRING' },
    colors: {
      type: 'OBJECT',
      properties: {
        primary: { type: 'STRING' },
        secondary: { type: 'STRING' },
        accent: { type: 'STRING' },
        background: { type: 'STRING' },
        text: { type: 'STRING' },
      },
      required: ['primary', 'secondary', 'accent', 'background', 'text'],
    },
    fonts: {
      type: 'OBJECT',
      properties: { heading: { type: 'STRING' }, body: { type: 'STRING' } },
      required: ['heading', 'body'],
    },
    products: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { name: { type: 'STRING' }, description: { type: 'STRING' } },
        required: ['name', 'description'],
      },
    },
    valueProps: { type: 'ARRAY', items: { type: 'STRING' } },
    proofPoints: { type: 'ARRAY', items: { type: 'STRING' } },
    competitors: { type: 'ARRAY', items: { type: 'STRING' } },
    logoMarkId: { type: 'STRING' },
    logoLockupId: { type: 'STRING' },
  },
  required: [
    'brandName',
    'tagline',
    'industry',
    'description',
    'audience',
    'voice',
    'archetype',
    'colors',
    'fonts',
    'products',
    'valueProps',
    'proofPoints',
    'logoMarkId',
    'logoLockupId',
  ],
} as const;

interface ExtractedBrand {
  brandName?: string;
  tagline?: string;
  industry?: string;
  description?: string;
  audience?: string;
  voice?: string;
  archetype?: string;
  colors?: Partial<BrandProfile['colors']>;
  fonts?: Partial<BrandProfile['fonts']>;
  products?: BrandProfile['products'];
  valueProps?: string[];
  proofPoints?: string[];
  competitors?: string[];
  logoMarkId?: string;
  logoLockupId?: string;
}

export async function extractBrandProfile(crawl: CrawlResult, id: string): Promise<BrandProfile> {
  const logoAssets = crawl.assets.filter(
    (a) => a.kind === 'icon' || a.kind === 'header-logo' || a.category === 'logo-mark' || a.category === 'logo-lockup'
  );
  const prompt = `Build the brand profile for ${crawl.url} from the evidence below. Every field must come from this evidence.

SITE TEXT (the rendered pages):
${siteText(crawl)}

COLOR EVIDENCE (computed from the rendered pages; weight = how much of the site uses it):
${crawl.colors.map((c) => `${c.value}  weight ${c.weight}  used as: ${c.roles.join(', ')}`).join('\n') || 'none'}
theme-color meta: ${crawl.themeColor || 'none'}
page background: ${crawl.pageBackground || 'unknown'}

FONT EVIDENCE (computed):
${crawl.fonts.map((f) => `${f.value}  weight ${f.weight}  used for: ${f.roles.join(', ')}`).join('\n') || 'none'}

LOGO CANDIDATES (images taken from the site):
${logoAssets.map((a) => `${a.id}: ${a.kind}, category ${a.category || 'unknown'}, ${a.width}x${a.height}px — ${a.description || a.alt}`).join('\n') || 'none'}

Rules:
- brandName: as the site writes it. tagline: the site's own headline or tagline, verbatim.
- description: what the product is and does, in the site's own terms, 1–2 sentences. The page text and meta descriptions are the authority.
- colors: copy hex values exactly from COLOR EVIDENCE or theme-color. primary = the colour of the main buttons and calls to action, or the most used saturated colour. background = the page ground. text = the main body text colour. secondary and accent = the next most used brand colours. Never propose a colour that is not in the evidence.
- fonts: copy family names exactly from FONT EVIDENCE.
- products: at most 6, only products the site names. valueProps: at most 8 claims the site itself makes, close to its wording. proofPoints: numbers, customer names, quotes and awards the site states, verbatim; [] if there are none.
- archetype: one of Jung's 12 (Innocent, Everyman, Hero, Outlaw, Explorer, Creator, Ruler, Magician, Lover, Caregiver, Jester, Sage).
- logoMarkId: the id of the best square symbol or app icon; '' if none. logoLockupId: the id of the best wordmark or symbol+wordmark; '' if none.`;

  const parsed = await orJson<ExtractedBrand>({
    system: 'You are a precise brand analyst. You report what the evidence shows and nothing else.',
    prompt,
    schema: BRAND_SCHEMA as unknown as Record<string, unknown>,
  });

  // Colours and fonts are held to the evidence: anything else falls back to the measured values.
  const colors = crawl.colors.flatMap((color) => {
    const value = normalizeHex(color.value);
    return value ? [{ ...color, value }] : [];
  });
  const themeColor = normalizeHex(crawl.themeColor);
  const pageBackground = normalizeHex(crawl.pageBackground);
  const evidence = new Set(
    [...colors.map((c) => c.value), themeColor, pageBackground].filter((value) => value !== undefined)
  );
  const fromEvidence = (v: string | undefined, fallback: string) => {
    const value = normalizeHex(v);
    return value && evidence.has(value) ? value : fallback;
  };
  const byRole = (role: string) => colors.find((c) => c.roles.includes(role))?.value;
  const background = fromEvidence(parsed.colors?.background, pageBackground || byRole('surface') || '#ffffff');
  const text = fromEvidence(parsed.colors?.text, byRole('text') || '#111111');
  const brandish = colors.filter((c) => saturation(c.value) > 0.25 && contrast(c.value, background) > 1.4);
  const primary = fromEvidence(
    parsed.colors?.primary,
    brandish.find((c) => c.roles[0] === 'button')?.value || themeColor || brandish[0]?.value || text
  );
  const secondary = fromEvidence(parsed.colors?.secondary, brandish.find((c) => c.value !== primary)?.value || primary);
  const accent = fromEvidence(parsed.colors?.accent, brandish.find((c) => c.value !== primary && c.value !== secondary)?.value || primary);

  const fontNames = crawl.fonts.map((f) => f.value);
  const fontFrom = (v: string | undefined, role: string) =>
    fontNames.find((f) => f.toLowerCase() === (v || '').trim().toLowerCase()) ||
    crawl.fonts.find((f) => f.roles[0] === role)?.value ||
    fontNames[0] ||
    'Inter';

  const assetFile = (assetId: string | undefined) => crawl.assets.find((a) => a.id === assetId)?.file;
  const largestIcon = crawl.assets
    .filter((a) => a.kind === 'icon' || a.category === 'logo-mark')
    .sort((a, b) => b.width * b.height - a.width * a.height)[0]?.file;
  const logoMarkFile = assetFile(parsed.logoMarkId) || largestIcon;
  const logoLockupFile =
    assetFile(parsed.logoLockupId) || crawl.assets.find((a) => a.kind === 'header-logo' && a.category === 'logo-lockup')?.file;
  const logoFile = logoMarkFile || logoLockupFile;

  return {
    id,
    url: crawl.url,
    brandName: parsed.brandName || crawl.siteName || crawl.title,
    tagline: parsed.tagline || '',
    industry: parsed.industry || '',
    description: parsed.description || crawl.description,
    audience: parsed.audience || '',
    voice: parsed.voice || '',
    archetype: parsed.archetype || 'Everyman',
    colors: { primary, secondary, accent, background, text },
    fonts: { heading: fontFrom(parsed.fonts?.heading, 'heading'), body: fontFrom(parsed.fonts?.body, 'body') },
    logoUrl: logoFile ? visionDataUrl(logoFile, 512) : undefined,
    logoKind: logoMarkFile ? 'mark' : logoLockupFile ? 'lockup' : undefined,
    imageAssetUrl: undefined,
    products: (parsed.products || []).slice(0, 6),
    valueProps: (parsed.valueProps || []).slice(0, 8),
    proofPoints: (parsed.proofPoints || []).slice(0, 10),
    competitors: (parsed.competitors || []).slice(0, 5),
    source: crawl.source,
    scrapedAt: crawl.crawledAt,
    crawlVersion: CRAWL_VERSION,
    pagesCrawled: crawl.pages.map((p) => p.url),
  };
}

// Crawl, look at the images, then write the profile. A site already learned
// with this crawler is reused unless refresh is asked for.
export async function learnBrand(
  rawUrl: string,
  opts: { browser: Browser; refresh?: boolean }
): Promise<{ profile: BrandProfile; crawl: CrawlResult }> {
  const url = normalizeSiteUrl(rawUrl);
  const hostOf = (u: string) => new URL(u).hostname.replace(/^www\./i, '').toLowerCase();
  const host = hostOf(url);
  const existing = listBrands().find(
    (b) => b.crawlVersion === CRAWL_VERSION && hostOf(b.url) === host && !!b.crawlFile && fs.existsSync(b.crawlFile)
  );
  if (existing && !opts.refresh) {
    return { profile: existing, crawl: JSON.parse(fs.readFileSync(existing.crawlFile!, 'utf-8')) as CrawlResult };
  }
  const id = existing?.id || `brand-${Date.now()}`;
  const dir = path.join('.data', 'brands', id);
  fs.rmSync(path.join(dir, 'assets'), { recursive: true, force: true });
  const crawl = await crawlSite(url, { dir, browser: opts.browser });
  await describeAssets(crawl);
  const profile = await extractBrandProfile(crawl, id);
  profile.crawlFile = path.join(dir, 'crawl.json');
  fs.writeFileSync(profile.crawlFile, JSON.stringify(crawl, null, 2));
  saveBrand(profile);
  return { profile, crawl };
}

export async function planCampaign(args: {
  prompt: string;
  brandProfile: BrandProfile | null;
  platforms: string[];
  priorChat: Array<{ role: string; text: string }>;
}): Promise<{ needsClarification: boolean; reply: string; questions: ClarifyQuestion[] }> {
  const brand = args.brandProfile;
  const parsed = await orJson<{
    needsClarification: boolean;
    reply: string;
    questions: ClarifyQuestion[];
  }>({
    system:
      'You are the planner inside a social-media ad generation pipeline. You either ask up to 3 high-leverage clarifying questions or green-light generation. You never write the ads themselves.',
    prompt: `USER REQUEST: "${args.prompt}"
PLATFORMS: ${args.platforms.join(', ')}
${brand ? `BRAND (extracted from ${brand.url}): ${JSON.stringify({ name: brand.brandName, industry: brand.industry, audience: brand.audience, voice: brand.voice, archetype: brand.archetype, products: brand.products.map((p) => p.name), valueProps: brand.valueProps })}` : 'BRAND: none connected yet'}

PRIOR CONVERSATION:
${args.priorChat.slice(-6).map((m) => `${m.role}: ${m.text.slice(0, 200)}`).join('\n') || '(empty)'}

Decide:
1. If the request + brand context is specific enough to write ads directly, set needsClarification=false and confirm the angle.
2. If knowing a few things would clearly improve the ads (which product to feature, an offer/discount, a launch/milestone, references or assets to include), set needsClarification=true and ask AT MOST 3 sharp questions. Each question must have 2-3 short suggestions the user can click. Never ask generic questions (e.g. "what is your brand?") when brand context exists.
Keep reply under 60 words.`,
    schema: {
      type: 'OBJECT',
      properties: {
        needsClarification: { type: 'BOOLEAN' },
        reply: { type: 'STRING' },
        questions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              question: { type: 'STRING' },
              why: { type: 'STRING' },
              suggestions: { type: 'ARRAY', items: { type: 'STRING' } },
            },
            required: ['id', 'question', 'why', 'suggestions'],
          },
        },
      },
      required: ['needsClarification', 'reply', 'questions'],
    },
  });
  return {
    needsClarification: !!parsed.needsClarification && (parsed.questions || []).length > 0,
    reply: parsed.reply || '',
    questions: (parsed.questions || []).slice(0, 3),
  };
}

const IMAGE_PROMPT_SYSTEM = `You are an art director producing ad imagery. Generate a single finished advertising visual.
Rules: brand-color-consistent, professional commercial photography or 3D render aesthetic, generous negative space, no text or words in the image, no watermarks, no logos.`;

export async function generateAdImage(args: {
  prompt: string;
  aspectRatio: string;
}): Promise<{ dataUrl: string; model: string }> {
  const ratioInstruction: Record<string, string> = {
    '1:1': 'square 1:1 composition',
    '4:5': 'portrait 4:5 composition',
    '16:9': 'wide landscape 16:9 composition',
    '9:16': 'tall vertical 9:16 composition',
  };
  const { orImage } = await import('./openrouter');
  const result = await orImage({
    system: IMAGE_PROMPT_SYSTEM,
    prompt: `${args.prompt}. Frame as a ${ratioInstruction[args.aspectRatio] || 'square composition'}.`,
    model: 'google/gemini-3-pro-image',
  });
  return { dataUrl: result.dataUrl, model: result.model };
}
