import { BrandProfile } from '../src/types/brand';
import { recordCost } from './openrouter';
import { orJson, PromptPart } from './openrouter';
import { CrawlResult, SiteAsset } from './scraper';
import { siteText, visionDataUrl } from './pipeline';
import fs from 'fs';
import path from 'path';

// How a slide is composed for the shape it is drawn on — read by the story
// writer, and by the pass that re-composes a post for a second shape.
const CANVAS_SKILL = fs.readFileSync(path.join(process.cwd(), 'server', 'skills', 'canvas-composition.md'), 'utf8');

const SHAPE_NAME: Record<string, string> = { '4:5': 'portrait 4:5', '9:16': 'vertical story 9:16', '1:1': 'square 1:1', '16:9': 'landscape 16:9' };
const shapeName = (ratio: string) => SHAPE_NAME[ratio] || ratio;

const TEXT_MODEL = 'google/gemini-3.8-flash';
export const IMAGE_MODEL = 'google/gemini-3-pro-image';

async function orChatRaw(body: Record<string, unknown>): Promise<{ content: string; images: Array<{ image_url: { url: string } }> }> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Postbly',
    },
    body: JSON.stringify({ ...body, usage: { include: true } }),
    signal: AbortSignal.timeout(240000),
  });
  const data = await res.json();
  recordCost(data);
  if (data.error) throw new Error(`OpenRouter: ${data.error.message}`);
  const message = data.choices[0].message;
  return { content: message.content || '', images: message.images || [] };
}

export type SlideLayout = 'story' | 'diagram' | 'product';

export interface CarouselSlide {
  role: string;
  layout: SlideLayout;
  headline: string;
  accentLine: string;
  subheadline: string;
  body: string;
  stat: string;
  visual: string;
  assetId: string;
  assetUse: string;
  /** how this slide sits on its canvas: the zones, what is in each, where the eye goes */
  composition: string;
}

const LAYOUTS: SlideLayout[] = ['story', 'diagram', 'product'];
const SHOWABLE = ['product-ui', 'photo', 'illustration', 'diagram', 'people'];
const BACKDROP = ['texture-background', 'photo', 'illustration'];

const SLIDE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    role: { type: 'STRING' },
    layout: { type: 'STRING', description: LAYOUTS.join(' | ') },
    headline: { type: 'STRING' },
    accentLine: { type: 'STRING' },
    subheadline: { type: 'STRING' },
    body: { type: 'STRING' },
    stat: { type: 'STRING' },
    visual: { type: 'STRING' },
    assetId: { type: 'STRING' },
    assetUse: { type: 'STRING' },
    composition: { type: 'STRING' },
  },
  required: ['role', 'layout', 'headline', 'accentLine', 'subheadline', 'body', 'stat', 'visual', 'assetId', 'assetUse', 'composition'],
};

// The site images worth showing to the story writer: product views and backdrops the vision pass rated usable.
export function storyAssets(crawl?: CrawlResult): SiteAsset[] {
  if (!crawl) return [];
  return crawl.assets
    .filter((a) => (a.quality || 0) >= 3 && (SHOWABLE.includes(a.category || '') || BACKDROP.includes(a.category || '') || a.kind === 'video-frame'))
    .sort((a, b) => (b.quality || 0) - (a.quality || 0))
    .slice(0, 12);
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

// Keep each slide's image choice honest: a product slide needs a product image, a
// story slide's background must be a backdrop, a diagram slide has no site image.
function cleanSlide(raw: Record<string, unknown>, assets: Map<string, SiteAsset>): CarouselSlide {
  const s: CarouselSlide = {
    role: str(raw.role),
    layout: LAYOUTS.includes(str(raw.layout) as SlideLayout) ? (str(raw.layout) as SlideLayout) : 'diagram',
    headline: str(raw.headline),
    accentLine: str(raw.accentLine),
    subheadline: str(raw.subheadline),
    body: str(raw.body),
    stat: str(raw.stat),
    visual: str(raw.visual),
    assetId: str(raw.assetId),
    assetUse: str(raw.assetUse),
    composition: str(raw.composition),
  };
  const a = assets.get(s.assetId);
  if (s.layout === 'product' && !(a && SHOWABLE.includes(a.category || ''))) {
    s.layout = s.visual ? 'diagram' : 'story';
    s.assetId = '';
  }
  if (s.layout === 'story' && s.assetId && !(a && (BACKDROP.includes(a.category || '') || a.kind === 'video-frame'))) s.assetId = '';
  if (s.layout === 'diagram') s.assetId = '';
  return s;
}

// Numbers are the claims that most often get invented: every one must appear in the site's text.
function unsupportedNumbers(slides: CarouselSlide[], corpus: string): string[] {
  const out: string[] = [];
  slides.forEach((s, i) => {
    const text = [s.headline, s.accentLine, s.subheadline, s.body, s.stat].join(' ');
    for (const m of text.match(/\d[\d,.]*\s?%?[kKmMxX+]?/g) || []) {
      const n = m.replace(/[.,]$/, '').trim();
      if (n && !corpus.includes(n.toLowerCase())) out.push(`slide ${i + 1}: "${n}"`);
    }
  });
  return out;
}

// A daily post: one angle from the content plan, told through one twist, in one format.
export interface PostBrief {
  angleTitle: string;
  angleSummary: string;
  facts: string[];
  twist: string;
  format: 'story' | 'diagram' | 'product' | 'carousel';
  cta: boolean;
  history: string[];
  // written by whoever asked for the post (a person or the planner): what this post must do
  direction?: string;
  // slides in the post; when absent, 4 for a carousel and 1 for the single formats
  slides?: number;
}

export async function storyboardCarousel(args: {
  brand: BrandProfile;
  theme: string;
  crawl?: CrawlResult;
  slideCount?: number;
  post?: PostBrief;
  /** the aspect ratio the slides will be drawn at, e.g. '4:5' or '16:9' */
  canvas?: string;
}): Promise<{ story: string; slides: CarouselSlide[]; removedClaims: string[]; caption: string }> {
  const post = args.post;
  const canvas = args.canvas || '4:5';
  const count = post ? Math.max(1, Math.min(6, post.slides ?? (post.format === 'carousel' ? 4 : 1))) : args.slideCount || 6;
  const domain = args.crawl?.domain || 'the site';
  const arc = !post
    ? `You write ${count}-slide sequences where each slide advances ONE argument: 1 hook, 2 problem, 3 mechanism, 4 proof, 5 objection, 6 CTA. The headline of slide N must make the reader need slide N+1.`
    : count === 1
      ? 'You write ONE single-image post that makes one point completely: it has to stand alone in the feed and stop the scroll.'
      : `You write a ${count}-slide carousel on one point: slide 1 hooks, the middle slides develop it, the last slide lands it. The headline of slide N must make the reader need slide N+1.`;
  const brief = !post
    ? `CAROUSEL THEME: ${args.theme}`
    : `TODAY'S POST
${post.direction ? `BRIEF (from the editor — this is what the post must do; follow it):\n${post.direction}\n` : ''}ANGLE: ${post.angleTitle} — ${post.angleSummary}
${post.facts.length ? `FACTS FOR THIS ANGLE:\n- ${post.facts.join('\n- ')}` : 'FACTS: find them in SITE TEXT.'}
TWIST (the way into the angle this time): ${post.twist || "your choice — pick the way in that fits the brief best"}
${post.history.length ? `ALREADY POSTED — never repeat these headlines, openings or framings; find a fresh one:\n- ${post.history.join('\n- ')}` : 'Nothing has been posted on this angle yet.'}`;
  const mix = !post
    ? `Mix: at least 2 story slides and at least 2 diagram slides; at most 2 product slides, and none when no attached image shows the product. Use the same background image on every story slide so the deck reads as one set. Never use a logo or icon as assetId.
stat: optional on any slide — a number the site states as a fact about itself or its customers, copied exactly. Demo data inside product mockups (dashboards, analytics panels, sample runs) is illustration, never a stat. '' when there is none.
The last slide is the call to action and names ${domain}.`
    : `${
        count === 1
          ? `The slide's layout is "${post.format}".`
          : post.format === 'carousel'
            ? 'Mix layouts across the slides: at least one story slide and one diagram slide; a product slide only when an attached image shows the claim. Use the same background image on every story slide.'
            : `Most slides use the "${post.format}" layout; vary one only where the argument needs it. A product slide only when an attached image shows the claim. Use the same background image on every story slide.`
      } Never use a logo or icon as assetId.
stat: optional — a number the site states as a fact about itself or its customers, copied exactly. Demo data inside product mockups is illustration, never a stat. '' when there is none.
${post.cta ? `End with a call to action that names ${domain}.` : 'No call to action and no sign-up line: this post gives the reader something, it does not ask.'}
caption: the post text that goes above the image in the feed, 40–90 words: a first line that hooks, then plain sentences that add to the image rather than repeat it, then at most 3 hashtags at the end. No emoji.`;
  const b = args.brand;
  const assets = storyAssets(args.crawl);
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const text = args.crawl ? siteText(args.crawl, 36000) : '';
  const corpus = args.crawl
    ? args.crawl.pages.map((p) => `${p.title}\n${p.description}\n${p.text}`).join('\n').toLowerCase()
    : [...b.valueProps, ...b.products.map((p) => p.description)].join('\n').toLowerCase();
  const parts: PromptPart[] = assets.flatMap((a) => [
    `ATTACHED IMAGE ${a.id} — ${a.category}, ${a.width}x${a.height}px, from page ${a.page}. ${a.description || ''}${a.textInImage ? ` Text in it: "${a.textInImage}".` : ''}`,
    { image: visionDataUrl(a.file, 640) },
  ]);

  const draft = await orJson<{ story: string; caption?: string; slides: Array<Record<string, unknown>> }>({
    system: `You are the storyteller and creative director for a brand's B2B social posts. ${arc} You write like the best carousels on LinkedIn: confident, specific, concrete, no filler. Use ONLY facts from the brand context and the SITE TEXT — never invent numbers, customers, timeframes, integrations or claims — but write in your own words: never paste the site's sentences.`,
    prompt: `BRAND: ${JSON.stringify({
      name: b.brandName,
      tagline: b.tagline,
      description: b.description,
      industry: b.industry,
      audience: b.audience,
      voice: b.voice,
      archetype: b.archetype,
      products: b.products.map((p) => `${p.name}: ${p.description}`),
      valueProps: b.valueProps,
      proofPoints: b.proofPoints || [],
    })}
BRAND COLOURS: primary ${b.colors.primary}, secondary ${b.colors.secondary}, accent ${b.colors.accent}, background ${b.colors.background}, text ${b.colors.text}
FONTS: heading ${b.fonts.heading}, body ${b.fonts.body}
SITE: ${args.crawl?.domain || b.url}

CANVAS: every slide is drawn at ${shapeName(canvas)}. Compose each slide for that shape, following the CANVAS GUIDE below: decide how the eye moves across it, pick the kind of slide that lands there, and size the words to the room it has.

${brief}

${text ? `SITE TEXT (every page of the site, as rendered):\n${text}` : ''}

${assets.length ? `${assets.length} ATTACHED IMAGES from the site follow, each after its id line.` : 'No usable images were found on the site: use no product slides, and assetId "" everywhere.'}

Every slide is one of three kinds. Choose the kind that makes that slide land, and mix them.

1. layout "story" — a text-led editorial slide over a background image:
   - headline: the setup, 2–3 lines, at most 10 words. accentLine: the turn of the same sentence, set in the brand colour (headline "Testing the assembly," + accentLine "not the model").
   - body: the point explained with the site's concrete facts — what it does, how, with which numbers — in as many words as the canvas has room for (CANVAS GUIDE). Separate paragraphs with a blank line.
   - assetId: the ATTACHED IMAGE used as the slide's backdrop (a landscape, texture, abstract backdrop, hero visual or video still from the site), or '' for a band in the brand colour. assetUse: where it sits on this canvas, e.g. "bottom third, fading up into the page" on a tall canvas, "right half, full height" on a wide one.
   - subheadline '' and visual ''.
2. layout "diagram" — the slide explains how something works:
   - headline (at most 8 words), optional accentLine, subheadline (at most 16 words).
   - visual: ONE diagram described precisely for an illustrator: its type (flow, cycle, hub and spoke, layered stack, before/after comparison, timeline), every node with its exact label (3–5 nodes, at most 3 words each, in the site's vocabulary), and what the arrows mean.
   - body: optional, at most 20 words. assetId ''.
3. layout "product" — the slide proves a claim by showing the real product:
   - headline (at most 8 words), optional accentLine, subheadline (at most 16 words).
   - assetId: an ATTACHED IMAGE of the product's interface that shows what the slide claims. assetUse: how to show it, e.g. "large, inside a browser window, bleeding off the bottom edge". visual ''.

${mix}

Every slide also gets composition: how it sits on the ${shapeName(canvas)} canvas, in one or two concrete sentences (CANVAS GUIDE, last section).

CANVAS GUIDE
${CANVAS_SKILL}`,
    parts,
    schema: {
      type: 'OBJECT',
      properties: {
        story: { type: 'STRING' },
        caption: { type: 'STRING' },
        slides: { type: 'ARRAY', items: SLIDE_SCHEMA },
      },
      required: ['story', 'caption', 'slides'],
    },
  });
  const forced = (r: Record<string, unknown>) => (post && count === 1 && post.format !== 'carousel' ? { ...r, layout: post.format } : r);
  const drafted = (draft.slides || []).slice(0, count).map((r) => cleanSlide(forced(r), assetMap));

  const facts = [...b.valueProps, ...(b.proofPoints || []), ...b.products.map((p) => `${p.name}: ${p.description}`)].join('\n- ');
  const flagged = unsupportedNumbers(drafted, corpus);
  const check = await orJson<{ slides: Array<Record<string, unknown>>; removedClaims: string[] }>({
    system:
      'You are a brand fact-checker. You rewrite only what is unsupported: every claim must be supported by the brand facts or the site text. You never add new claims. You keep each slide\'s layout, assetId, assetUse, visual, composition and structure, and you keep supported copy exactly as written — story slides keep their full body paragraphs.',
    prompt: `BRAND FACTS (claims the brand makes):\n- ${facts}\n\n${text ? `SITE TEXT:\n${args.crawl ? siteText(args.crawl, 20000) : ''}\n\n` : ''}${
      flagged.length ? `These numbers do not appear anywhere in the site text — remove or replace them:\n${flagged.join('\n')}\n\n` : ''
    }STORYBOARD:\n${JSON.stringify(drafted, null, 1)}\n\nReturn the corrected slides. In removedClaims list every claim you deleted or weakened because it was unsupported.`,
    schema: {
      type: 'OBJECT',
      properties: {
        slides: { type: 'ARRAY', items: SLIDE_SCHEMA },
        removedClaims: { type: 'ARRAY', items: { type: 'STRING' } },
      },
      required: ['slides', 'removedClaims'],
    },
  });
  const checked = (check.slides || []).map((r) => cleanSlide(forced(r), assetMap));
  const slides = checked.length === drafted.length ? checked : drafted;

  return { story: draft.story, slides, removedClaims: check.removedClaims || [], caption: draft.caption || '' };
}

/**
 * The same post, re-composed for a second canvas shape.
 *
 * The story was written for one shape; a platform that draws another (a 16:9
 * post beside a 4:5 one) gets each slide re-laid for its own canvas: same
 * point, same facts, words cut to the room it has, the kind of slide changed
 * where another lands better there. It only cuts and rearranges; it never adds
 * a claim.
 */
export async function adaptSlides(args: {
  brand: BrandProfile;
  slides: CarouselSlide[];
  from: string;
  to: string;
  crawl?: CrawlResult;
}): Promise<CarouselSlide[]> {
  const assets = storyAssets(args.crawl);
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const out = await orJson<{ slides: Array<Record<string, unknown>> }>({
    system:
      'You are the creative director re-composing a finished social post for a different canvas shape. Each slide keeps its point, its order and its facts. You cut words to fit the new canvas and rearrange the slide for it; you may change a slide\'s layout when another lands better on the new shape. You never add a claim, number or fact that is not already in the slides.',
    prompt: `The post below was composed for ${shapeName(args.from)}. Re-compose every slide for ${shapeName(args.to)}, following the CANVAS GUIDE.

For each slide: decide how it should sit on the new canvas, then write it — headline, accentLine, subheadline, body sized to the room it has there, visual (a diagram redrawn in the direction the canvas is read), assetId (one of the ids already used in the post, or ''), assetUse (where the image sits on the new canvas), and composition.

AVAILABLE IMAGES: ${assets.map((a) => `${a.id} (${a.category}, ${a.width}x${a.height}) ${a.description || ''}`).join(' | ') || 'none'}

SLIDES (${args.slides.length}; return exactly this many, in this order):
${JSON.stringify(args.slides, null, 1)}

CANVAS GUIDE
${CANVAS_SKILL}`,
    schema: { type: 'OBJECT', properties: { slides: { type: 'ARRAY', items: SLIDE_SCHEMA } }, required: ['slides'] },
  });
  const adapted = (out.slides || []).map((r) => cleanSlide(r, assetMap));
  return adapted.length === args.slides.length ? adapted : args.slides;
}

const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

function slidePrompt(
  s: CarouselSlide,
  index: number,
  total: number,
  brand: BrandProfile,
  platform: { name: string; ratio: string },
  attached: string[]
): string {
  const c = brand.colors;
  const dark = c.background && parseInt(c.background.replace('#', '').slice(0, 2), 16) < 40;
  const has = (k: string) => attached.includes(k);
  const logoLine = has('STYLE REFERENCE')
    ? '- Top-left: the same logo and wordmark as the STYLE REFERENCE image, unchanged.'
    : has('LOGO')
      ? brand.logoKind === 'mark'
        ? `- Top-left: the brand's logo mark exactly as in the attached LOGO image (same shape, same colours — do not redraw, restyle or invent it), followed by the wordmark "${brand.brandName}" in the headline typeface. Nothing else top-left.`
        : '- Top-left: reproduce the brand logo EXACTLY as in the attached LOGO image — same mark, same wordmark, same colours. Do not invent, restyle or approximate it. Nothing else top-left.'
      : `- Top-left: the brand name "${brand.brandName}" as a clean wordmark. Do not invent a logo symbol.`;
  const accent = s.accentLine ? `\nContinuing the headline, same size and weight, in ${c.primary}: "${s.accentLine}"` : '';
  const stat = s.stat ? `\nBig stat, in ${c.primary}: "${s.stat}"` : '';

  let text = '';
  let visual = '';
  let ground = `- Motif: subtle dotted topographic texture along the bottom edge, in ${c.primary}. No stripes, hatching or other decorative marks anywhere.`;
  if (s.layout === 'story') {
    text = `Headline (very large, dark ink, set in ${brand.fonts.heading}): "${s.headline}"${accent}
Body (medium size, dark grey, generous line spacing, left-aligned, set in ${brand.fonts.body}; keep the paragraph break): "${s.body}"${stat}`;
    ground = has('BACKGROUND IMAGE')
      ? `- Background image: the attached BACKGROUND IMAGE, placed ${s.assetUse || 'as a wide band across about the bottom third, fading softly up into the page'}. Keep its colours and texture; no text on top of it.
- No stripes, hatching or other decorative marks anywhere.`
      : `- Backdrop: a halftone / dotted landscape texture in ${c.primary}, placed ${s.assetUse || 'across the bottom third, fading softly up into the page'}. No text on top of it.
- No stripes, hatching or other decorative marks anywhere.`;
  } else if (s.layout === 'product') {
    text = `Headline (large, set in ${brand.fonts.heading}): "${s.headline}"${accent}
Subheadline (medium, ${c.primary}, set in ${brand.fonts.body}): "${s.subheadline}"${stat}`;
    visual = `\nVISUAL ELEMENT (exactly one): the attached PRODUCT SCREENSHOT, shown ${s.assetUse || 'large, inside a clean browser window frame'}. Reproduce it faithfully — same layout, same colours, same content. Do not invent, rewrite or restyle its interface.`;
  } else {
    text = `Headline (large, set in ${brand.fonts.heading}): "${s.headline}"${accent}
Subheadline (medium, ${c.primary}, set in ${brand.fonts.body}): "${s.subheadline}"${s.body ? `\nBody (small, max 3 lines, set in ${brand.fonts.body}): "${s.body}"` : ''}${stat}`;
    visual = `\nVISUAL ELEMENT (exactly one, large — at least half the slide): ${s.visual}
Draw it as a clean flat-vector diagram, the quality of Stripe's or Linear's product docs: simple line icons, rounded shapes, 2px strokes, ${c.primary} for the key node and the arrows. Its labels are rendered exactly as written above, set in ${brand.fonts.body}.`;
  }

  const single = total === 1;
  return `Create a single finished ${platform.name} ad ${single ? 'image' : 'slide'}, ${platform.ratio} aspect ratio, ${single ? 'a standalone post' : `slide ${index} of ${total} in a carousel`} for ${brand.brandName} (${brand.industry}).
${s.composition ? `\nCOMPOSITION on this ${platform.ratio} canvas (lay the slide out exactly like this): ${s.composition}\n` : ''}${attached.length ? `\nATTACHED IMAGES, in order: ${attached.map((a, i) => `${i + 1}) ${a}`).join(', ')}.\n` : ''}
DESIGN SYSTEM${has('STYLE REFERENCE') ? ' (this slide must look like it belongs to the same deck as the STYLE REFERENCE: same fonts, margins, colours, logo placement and counter)' : ''}:
- Background: ${dark ? 'deep dark editorial surface' : 'clean warm off-white'}
- Brand accent: ${c.primary} — highlighted words, arrows, diagram strokes
- Typography (the brand's own fonts, from its website — use exactly these, no other typeface anywhere): headings in "${brand.fonts.heading}", body text, subheadlines, labels and the footer in "${brand.fonts.body}". Draw their real letterforms; do not substitute a generic sans-serif.
${ground}
${single ? '- No slide counter.' : `- Slide counter, tiny monospace, bottom-right: "${index}/${total}"`}
- Footer, bottom-left: one line of small plain text in a muted colour, sitting directly on the slide — no box, no panel, no pill, no background behind it: "${brand.brandName}  ·  ${domainOf(brand.url)}"
${logoLine}

TEXT (render EXACTLY, letter for letter; no other text anywhere in the image besides the logo, the footer${single ? '' : ' and the counter'}):
${text}
${visual}

CONSTRAINTS: pixel-crisp typography with zero spelling errors, generous whitespace, no fake code screens, no dense tables, no watermark.`;
}

export async function renderCarouselSlides(args: {
  brand: BrandProfile;
  slides: CarouselSlide[];
  platform: { name: string; ratio: string };
  logoDataUrl?: string;
  outputDir: string;
  assets?: SiteAsset[];
  onSlide?: (index: number, path: string) => void;
}): Promise<string[]> {
  const fs = await import('fs');
  fs.mkdirSync(args.outputDir, { recursive: true });
  const paths: string[] = [];
  let styleRefDataUrl: string | undefined;

  for (const [i, slide] of args.slides.entries()) {
    const images: Array<{ name: string; url: string }> = [];
    if (i === 0 && args.logoDataUrl) images.push({ name: 'LOGO', url: args.logoDataUrl });
    if (i > 0 && styleRefDataUrl) {
      images.push({ name: 'STYLE REFERENCE', url: styleRefDataUrl });
      if (args.logoDataUrl) images.push({ name: 'LOGO', url: args.logoDataUrl });
    }
    // the site image the story writer chose for this slide
    const asset = args.assets?.find((a) => a.id === slide.assetId);
    if (asset && slide.layout !== 'diagram') {
      images.push({ name: slide.layout === 'product' ? 'PRODUCT SCREENSHOT' : 'BACKGROUND IMAGE', url: visionDataUrl(asset.file, 1536) });
    }
    const content: Array<Record<string, unknown>> = [
      { type: 'text', text: slidePrompt(slide, i + 1, args.slides.length, args.brand, args.platform, images.map((m) => m.name)) },
      ...images.map((m) => ({ type: 'image_url', image_url: { url: m.url } })),
    ];
    let buf: Buffer | null = null;
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { images } = await orChatRaw({
          model: IMAGE_MODEL,
          modalities: ['image', 'text'],
          messages: [{ role: 'user', content }],
        });
        if (!images.length) throw new Error('no image returned');
        const url = images[0].image_url.url;
        buf = url.startsWith('data:')
          ? Buffer.from(url.split(',', 2)[1] ?? '', 'base64')
          : Buffer.from(await (await fetch(url)).arrayBuffer());
        if (buf.length) break;
        throw new Error('empty image buffer');
      } catch (err) {
        lastErr = err as Error;
        await new Promise((r) => setTimeout(r, 3000 * (attemptBackoff(attempt))));
      }
    }
    if (!buf || !buf.length) throw new Error(`Slide ${i + 1} failed after 3 attempts: ${lastErr?.message}`);
    const p = `${args.outputDir}/slide-${i + 1}-${(slide.role || 'slide').replace(/\W+/g, '-').toLowerCase()}.png`;
    fs.writeFileSync(p, buf);
    paths.push(p);
    args.onSlide?.(i + 1, p);
    if (i === 0) styleRefDataUrl = `data:image/png;base64,${buf.toString('base64')}`;
  }
  return paths;
}

function attemptBackoff(attempt: number): number {
  return attempt + 1;
}
