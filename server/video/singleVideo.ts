import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import type { BrandProfile } from '../../src/types/brand';
import type { CrawlResult } from '../scraper';
import { siteText } from '../pipeline';
import { getScreen } from '../db';
import { toScreen } from '../screens';

/**
 * The product video, as one straight HyperFrames run. This module belongs only to video.
 *
 *   BRAND KIT (made once per brand from the crawl, no model; .data/brands/<id>/hyperframes/)
 *     frame.md      the brand's colours, background and fonts (with @font-face for the files)
 *     assets.md     the logo, icons and images, each with what it shows
 *     site.md       the brand's facts and the site's text
 *     assets/       the files themselves, fonts included
 *
 *   EACH VIDEO (a HyperFrames project folder)
 *     1. the kit is copied in; hyperframes.json and BRIEF.md (the goal) are written
 *     2. Gemini writes the story → STORYBOARD.md
 *     3. Gemini writes index.html — the whole video as one HyperFrames composition
 *     4. hyperframes render → renders/video.mp4
 */
const HF = 'hyperframes@0.8.77';
const MODEL = () => process.env.VIDEO_PIPELINE_MODEL || 'google/gemini-3.8-flash';
// the model that writes index.html (the story stays on MODEL)
const HTML_MODEL = () => process.env.VIDEO_HTML_MODEL || MODEL();
const SKILLS = path.join(process.cwd(), 'server', 'skills', 'video', 'hf');
const KIT_VERSION = 1;

type Progress = { stage: 'working'; label: string } | { stage: 'rendering'; percent: number };
/* How professional product films are built, learned from finished HyperFrames films and
   stated for any brand. The content always comes from the brand's own site. */
const FILM_GRAMMAR = `HOW A PROFESSIONAL PRODUCT FILM IS BUILT (apply to this brand; all content comes from site.md)
1. ONE SPINE. The whole film is one thought: one short sentence frame with a slot (e.g. "<Product> ___ before X"). Consecutive beats reuse it with only the slot word changing, so the film reads as one sentence building. The spine is resolved in full at the end.
2. ONE REAL ARTIFACT PER PROOF BEAT. Each proof beat shows exactly one concrete object the product really produces or works on, taken from site.md with its exact strings and values: a record, a result row, a command, a config or policy line, a log entry, a score, a list of real names. Never a generic card with placeholder text; never an object the site does not describe.
3. NUMBERS ARE HEROES. When a beat has a figure from site.md, that figure is the largest element on screen and counts up; a short label sits under it.
4. FEW THINGS, LARGE. One focal thing per beat. The brand accent marks only the word or number that changes.
5. CHANGE IN PLACE. Consecutive beats keep their layout and change inside it — the slot word swaps, a row appends, a number updates, a status flips. Cut to a new layout only at a section change.
6. PAY IT OFF. The last beats resolve the spine in full, then the brand lockup: logo, one line, the domain.
7. SHORT. 20–35 seconds, 6–9 beats, each 2.5–5 seconds; on-screen copy per beat at most 10 words.`;

function run(cmd: string, args: string[], cwd: string, onLine?: (line: string) => void, timeoutMs = 15 * 60_000) {
  return new Promise<{ code: number; out: string }>((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' } });
    let out = '';
    let settled = false;
    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, out });
    };
    const take = (chunk: Buffer) => {
      const part = chunk.toString();
      out += part;
      if (onLine) part.split(/\r|\n/).forEach((line) => line.trim() && onLine(line));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (error) => { out += error.message; finish(1); });
    child.on('close', (code) => finish(code ?? 1));
    const timer = setTimeout(() => { out += '\nTimed out'; child.kill('SIGKILL'); }, timeoutMs);
  });
}

function skill(...parts: string[]) {
  const file = path.join(SKILLS, ...parts);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
}

async function gemini(system: string, prompt: string, maxTokens: number, model = MODEL()): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY is not configured');
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Postbly video',
    },
    body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(600_000),
  });
  const data = await response.json() as {
    error?: { message?: string };
    choices?: Array<{ finish_reason?: string; message?: { content?: string | Array<{ type?: string; text?: string }> } }>;
    usage?: { completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } };
  };
  const content = data.choices?.[0]?.message?.content;
  const answer = typeof content === 'string' ? content : (content || []).map((p) => p.text || '').join('');
  if (!response.ok || data.error || !answer.trim()) throw new Error(`Video model ${model} failed: ${data.error?.message || response.status} (finish ${data.choices?.[0]?.finish_reason}, completion ${data.usage?.completion_tokens}, reasoning ${data.usage?.completion_tokens_details?.reasoning_tokens})`);
  return answer.trim().replace(/^```(?:json|html)?\s*/i, '').replace(/\s*```$/, '').trim();
}

const safeName = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '-');
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

/** A brand font as files in assets/fonts: Google Fonts first, else the site's own @font-face. Returns @font-face CSS pointing at the files. */
async function stageFont(family: string, crawl: CrawlResult, dir: string): Promise<string> {
  const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fontsDir = path.join(dir, 'assets', 'fonts');
  fs.mkdirSync(fontsDir, { recursive: true });
  let css = '';
  try {
    const r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@300;400;500;600;700;800&display=block`, { headers: { 'User-Agent': UA } });
    if (r.ok) css = [...(await r.text()).matchAll(/\/\*\s*(latin(?:-ext)?)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)].map((m) => m[2]).join('\n');
  } catch {
    /* fall through to the site's own faces */
  }
  if (!css) {
    const faces = (crawl.fontFaceCss || '').match(/@font-face\s*\{[^}]+\}/g) || [];
    css = faces.filter((f) => new RegExp(`font-family:\\s*['"]?${family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?\\s*;`, 'i').test(f)).join('\n');
  }
  if (!css) return '';
  let n = 0;
  for (const u of [...new Set([...css.matchAll(/url\((["']?)([^)"']+)\1\)/g)].map((m) => m[2]))]) {
    const ext = (u.match(/\.(woff2?|ttf|otf)(?:[?#]|$)/i)?.[1] || 'woff2').toLowerCase();
    const name = `${slug}-${++n}.${ext}`;
    try {
      const r = await fetch(new URL(u, crawl.origin).href, { headers: { 'User-Agent': UA } });
      if (!r.ok) continue;
      fs.writeFileSync(path.join(fontsDir, name), Buffer.from(await r.arrayBuffer()));
      css = css.split(u).join(`assets/fonts/${name}`);
    } catch {
      /* a face that cannot be fetched is left out below */
    }
  }
  return (css.match(/@font-face\s*\{[^}]+\}/g) || []).filter((f) => !/url\((["']?)(https?:|\/\/)/.test(f)).join('\n');
}

/** The brand kit: made once per brand (and again when the crawl changes), no model. */
async function brandKit(brand: BrandProfile, crawl: CrawlResult): Promise<string> {
  const kit = path.resolve('.data', 'brands', brand.id, 'hyperframes');
  const stamp = `${KIT_VERSION}|${crawl.crawledAt || brand.scrapedAt || ''}|${brand.logoUrl?.length || 0}`;
  const stampFile = path.join(kit, '.stamp');
  if (fs.existsSync(stampFile) && fs.readFileSync(stampFile, 'utf8') === stamp) return kit;
  fs.rmSync(kit, { recursive: true, force: true });
  fs.mkdirSync(path.join(kit, 'assets'), { recursive: true });

  // assets.md — the logo, icons and images
  const items: string[] = [];
  const used = new Set<string>();
  if (brand.logoUrl?.startsWith('data:image/')) {
    const [header, encoded] = brand.logoUrl.split(',', 2);
    const ext = header.includes('svg') ? '.svg' : header.includes('jpeg') ? '.jpg' : header.includes('webp') ? '.webp' : '.png';
    fs.writeFileSync(path.join(kit, 'assets', `brand-logo${ext}`), Buffer.from(encoded, 'base64'));
    items.push(`- assets/brand-logo${ext} — the ${brand.brandName} logo (${brand.logoKind || 'logo'})`);
  }
  for (const asset of crawl.assets || []) {
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(asset.file) || !fs.existsSync(asset.file)) continue;
    const ext = path.extname(asset.file).toLowerCase();
    let name = `${safeName(asset.id)}${ext}`;
    for (let n = 2; used.has(name); n++) name = `${safeName(asset.id)}-${n}${ext}`;
    used.add(name);
    fs.copyFileSync(asset.file, path.join(kit, 'assets', name));
    items.push(`- assets/${name} — ${asset.kind}${asset.category ? `, ${asset.category}` : ''}; ${asset.width}×${asset.height}; ${asset.description || asset.alt || asset.context || 'captured from the site'}`);
  }
  fs.writeFileSync(path.join(kit, 'assets.md'), `# ${brand.brandName} — brand assets\n\nFiles in assets/, captured from ${crawl.origin}.\n\n${items.join('\n') || 'No images were captured.'}\n`);

  // frame.md — colours, background, fonts
  const c = brand.colors;
  const canvas = c.background || crawl.pageBackground || '#ffffff';
  const surface = (crawl.colors || []).find((x) => x.roles.includes('surface') && ![canvas, c.primary, c.accent].includes(x.value))?.value;
  const mono = (crawl.fonts || []).map((f) => f.value).find((f) => /mono/i.test(f) && !/^ui-/i.test(f));
  const families = [...new Set([brand.fonts.heading, brand.fonts.body, mono].filter(Boolean) as string[])];
  const faces = (await Promise.all(families.map((f) => stageFont(f, crawl, kit)))).filter(Boolean).join('\n');
  const colors: Array<[string, string, string]> = [
    ['canvas', canvas, 'background of the site — the video background'],
    ...(surface ? [['surface', surface, 'secondary surface (panels, cards)'] as [string, string, string]] : []),
    ['ink', c.text, 'body text'],
    ['ink-strong', c.secondary, 'headings and dark elements'],
    ['brand', c.primary, 'the brand colour — the accent'],
    ...(c.accent && c.accent !== c.primary ? [['accent', c.accent, "the brand's second accent"] as [string, string, string]] : []),
  ];
  fs.writeFileSync(
    path.join(kit, 'frame.md'),
    `---
name: ${brand.brandName}
colors:
${colors.map(([k, v]) => `  ${k}: "${v}"`).join('\n')}
typography:
  display: { fontFamily: "${brand.fonts.heading}" }
  body: { fontFamily: "${brand.fonts.body}" }
${mono ? `  mono: { fontFamily: "${mono}" }\n` : ''}---

# ${brand.brandName} — design spec

The brand's own theme, from its website (${crawl.origin}). These colours and fonts are the only ones the video uses.

## Colours

${colors.map(([k, v, what]) => `- \`${k}\` ${v} — ${what}`).join('\n')}

## Fonts

${families.map((f) => `- ${f}`).join('\n')}

The font files are in assets/fonts. These @font-face rules are already in the video's <head>:

\`\`\`css
${faces || '/* no font files could be fetched */'}
\`\`\`

## Marks

${items.filter((i) => /logo|icon/i.test(i)).join('\n') || '- none captured'}
`,
  );
  fs.writeFileSync(path.join(kit, 'fonts.css'), faces);

  // site.md — facts and the site's text
  fs.writeFileSync(
    path.join(kit, 'site.md'),
    `# ${brand.brandName} — ${brand.tagline}

- Site: ${brand.url}
- What it is: ${brand.description}
- Audience: ${brand.audience}
- Voice: ${brand.voice}

## Products
${(brand.products || []).map((p) => `- ${p.name}: ${p.description}`).join('\n')}

## Value
${(brand.valueProps || []).map((v) => `- ${v}`).join('\n')}

## Proof (from the site)
${(brand.proofPoints || []).map((v) => `- ${v}`).join('\n')}

## The site's text
${siteText(crawl, 30000)}
`,
  );
  fs.writeFileSync(stampFile, stamp);
  return kit;
}

export async function makeVideo(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  brief: string;
  screens: string[];
  dir: string;
  story?: { angle: { title: string; summary: string; facts: string[]; page: string }; twist: string; history: string[] };
  onProgress: (p: Progress) => void;
}): Promise<{ file: string; poster: string | null; summary: string; hook: string; throughLine: string; visuals: string[]; duration: number }> {
  const { brand, crawl, dir, onProgress } = args;
  const say = (label: string) => onProgress({ stage: 'working', label });

  // ── the brand kit, copied into this video's HyperFrames project ─────────
  say('Preparing the brand kit');
  const kit = await brandKit(brand, crawl);
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(path.join(kit, 'assets'), path.join(dir, 'assets'), { recursive: true });
  for (const f of ['frame.md', 'assets.md', 'site.md']) fs.copyFileSync(path.join(kit, f), path.join(dir, f));
  const screenLines: string[] = [];
  for (const id of args.screens) {
    const row = getScreen(id);
    if (!row) continue;
    const screen = toScreen(row);
    if (!fs.existsSync(screen.file)) continue;
    const name = `screen-${safeName(id)}.png`;
    fs.copyFileSync(screen.file, path.join(dir, 'assets', name));
    screenLines.push(`- assets/${name} — approved product screen: ${screen.label}`);
  }
  if (screenLines.length) fs.appendFileSync(path.join(dir, 'assets.md'), `\n## Approved product screens\n\n${screenLines.join('\n')}\n`);
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: path.basename(dir), name: `${brand.brandName} — product video` }, null, 2));
  fs.writeFileSync(
    path.join(dir, 'hyperframes.json'),
    JSON.stringify({ $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json', registry: 'https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry', paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' }, media: { autoProxy: true }, authoringSkill: 'product-launch-video' }, null, 2),
  );

  // BRIEF.md — this video's goal
  const st = args.story;
  const anglePage = st ? crawl.pages.find((page) => page.url === st.angle.page) : undefined;
  const briefMd = `---
workflow: product-launch-video
flow: automation
storyboard: no
aspect: 1920x1080
language: en
length: 30-45s
---

## Intent

${args.brief}
${st ? `\n## Angle\n\n${st.angle.title}: ${st.angle.summary}\n\nFacts: ${st.angle.facts.join('; ')}\n\nTwist: ${st.twist}\n` : ''}${st?.history.length ? `\n## Already made (tell a different story, open differently)\n\n${st.history.map((h) => `- ${h}`).join('\n')}\n` : ''}${anglePage ? `\n## The angle's page\n\n${anglePage.url}\n\n${anglePage.text.slice(0, 8000)}\n` : ''}
## Notes

- Silent: no narration, no music. The words on screen carry the story.
- Brand: frame.md. Assets: assets.md. Facts and site text: site.md. Every fact comes from site.md.
`;
  fs.writeFileSync(path.join(dir, 'BRIEF.md'), briefMd);
  const context = ['BRIEF.md', 'frame.md', 'assets.md', 'site.md'].map((f) => `===== ${f} =====\n${fs.readFileSync(path.join(dir, f), 'utf8')}`).join('\n\n');

  // ── the film plan — Gemini writes the story as scenes of catalog components ──
  say('Writing the story');
  const shelf = catalogShelf();
  const planRaw = await gemini(
    `You are a product-film director. Plan one silent product film for the goal in BRIEF.md. Every scene is built from HyperFrames catalog components — professionally designed, animated video scenes — filled with this brand's real content. You choose the story, the components and their variables; you never write HTML or CSS.

${FILM_GRAMMAR}

HOW SCENES ARE BUILT
- Each beat has a layout and one or two components:
  - "full": one component fills the frame.
  - "stack": a text component on top (the line of this beat) and a visual component below (the artifact, number or product object).
  - "split": a text component on the left, a visual component on the right.
- Use a component only as its own documentation says (what it is, use_when, avoid_when, text lengths). Short words where it wants short words.
- Variables: only the ids a component declares, with values of the declared type; enum values from its options. Content strings are exact facts and product strings from site.md — never invented figures, customers or features.
- The spine: open with kinetic-type-swap (prefix + options + suffix) and carry the same sentence frame through the film; close the film with logo-brand-close (wordmark = the brand name, tagline and url from site.md).
- 6–9 beats, each 2.5–5 seconds, 20–35 seconds in total. Vary the components; a component may appear at most twice.

Output only a JSON object: {"title", "argument", "hook", "throughLine", "spine", "beats": [{"purpose", "layout", "duration", "slots": [{"component", "variables": {…}}]}]}. In "stack" and "split" the first slot is the text component and the second the visual one.

===== product-launch-video/references/story-design.md =====
${skill('product-launch-video', 'references', 'story-design.md')}

===== hyperframes-creative/references/story-spine.md =====
${skill('hyperframes-creative', 'references', 'story-spine.md')}

===== THE CATALOG COMPONENTS YOU CAN USE =====
${shelf.docs}`,
    context,
    16000,
  );
  const plan = JSON.parse(planRaw.slice(planRaw.indexOf('{'), planRaw.lastIndexOf('}') + 1)) as Plan;

  // ── index.html — assembled from the plan (no model writes layout) ────────
  say('Building the HyperFrames composition');
  const built = assemble(plan, shelf, dir, brand, kit);
  const duration = built.duration;
  fs.writeFileSync(path.join(dir, 'index.html'), built.html);
  fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), planMarkdown(plan, duration));

  // ── render ────────────────────────────────────────────────────────────────
  onProgress({ stage: 'rendering', percent: 0 });
  let percent = -1;
  const rendered = await run('npx', ['--yes', HF, 'render', '.', '-o', 'renders/video.mp4', '--quiet'], dir, (line) => {
    const match = line.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (match && Math.round(+match[1]) !== percent) {
      percent = Math.round(+match[1]);
      onProgress({ stage: 'rendering', percent: Math.min(100, percent) });
    }
  });
  const file = path.join(dir, 'renders', 'video.mp4');
  if (rendered.code !== 0 || !fs.existsSync(file) || !fs.statSync(file).size) throw new Error(`HyperFrames render failed: ${rendered.out.slice(-2500)}`);
  const poster = path.join(dir, 'renders', 'poster.jpg');
  await run('ffmpeg', ['-y', '-ss', String(Math.min(duration / 2, duration - 0.5)), '-i', file, '-frames:v', '1', '-q:v', '3', poster], dir, undefined, 60_000);
  return {
    file,
    poster: fs.existsSync(poster) ? poster : null,
    summary: plan.argument,
    hook: plan.hook,
    throughLine: plan.throughLine,
    visuals: plan.beats.map((b) => `${b.slots.map((x) => x.component).join(' + ')}: ${b.purpose}`),
    duration,
  };
}

// ── the catalog shelf ──────────────────────────────────────────────────────
type Plan = {
  title: string;
  argument: string;
  hook: string;
  throughLine: string;
  spine: string;
  beats: Array<{ purpose: string; layout: 'full' | 'stack' | 'split'; duration: number; slots: Array<{ component: string; variables: Record<string, unknown> }> }>;
};
type VarDecl = { id: string; type: string; default?: unknown; options?: Array<{ value: string } | string> };
type Shelf = { docs: string; vars: Map<string, VarDecl[]>; dir: string };

const COMPONENTS = path.join(SKILLS, 'registry', 'components');

function declaredVars(html: string): VarDecl[] {
  const m = html.match(/data-composition-variables='([\s\S]*?)'/);
  if (!m) return [];
  try {
    return JSON.parse(m[1]) as VarDecl[];
  } catch {
    return [];
  }
}

/** The components we ship, each with its own documentation (README, or the file's header and declared variables). */
function catalogShelf(): Shelf {
  const vars = new Map<string, VarDecl[]>();
  const docs: string[] = [];
  const catalog = skill('registry', 'CATALOG.md');
  for (const id of fs.readdirSync(COMPONENTS).sort()) {
    const htmlFile = path.join(COMPONENTS, id, `${id}.html`);
    if (!fs.existsSync(htmlFile)) continue;
    const html = fs.readFileSync(htmlFile, 'utf8');
    const decl = declaredVars(html);
    vars.set(id, decl);
    const readme = path.join(COMPONENTS, id, 'README.md');
    const shelfEntry = catalog.match(new RegExp(`### ${id}\\s*\\n[\\s\\S]*?(?=\\n### |\\n## |$)`))?.[0] || '';
    const own = fs.existsSync(readme) ? fs.readFileSync(readme, 'utf8') : `${html.match(/<!--[\s\S]*?-->/)?.[0] || ''}\n\nVariables: ${JSON.stringify(decl)}`;
    docs.push(`### ${id}\n${shelfEntry ? `${shelfEntry}\n\n` : ''}${own}`);
  }
  return { docs: docs.join('\n\n---\n\n'), vars, dir: COMPONENTS };
}

/** A value coerced to its declared type; undefined when it cannot be one (the component's default then applies). */
function coerce(decl: VarDecl, value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (decl.type === 'number') {
    const n = typeof value === 'number' ? value : parseFloat(String(value).replace(/[,\s]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  }
  if (decl.type === 'boolean') return value === true || value === 'true';
  if (decl.type === 'enum') {
    const opts = (decl.options || []).map((o) => (typeof o === 'string' ? o : o.value));
    return opts.includes(String(value)) ? String(value) : undefined;
  }
  if (decl.type === 'color') return /^#[0-9a-f]{3,8}$/i.test(String(value)) ? String(value) : undefined;
  return Array.isArray(value) ? value.join(',') : String(value);
}

// the frame, 1920×1080: where each layout puts its slots
const LAYOUTS: Record<string, Array<{ x: number; y: number; w: number; h: number }>> = {
  full: [{ x: 140, y: 110, w: 1640, h: 860 }],
  stack: [
    { x: 160, y: 70, w: 1600, h: 330 },
    { x: 160, y: 420, w: 1600, h: 600 },
  ],
  split: [
    { x: 90, y: 150, w: 800, h: 780 },
    { x: 930, y: 110, w: 900, h: 860 },
  ],
};

function assemble(plan: Plan, shelf: Shelf, dir: string, brand: BrandProfile, kit: string) {
  const compDir = path.join(dir, 'compositions', 'components');
  fs.mkdirSync(compDir, { recursive: true });
  const uses = new Map<string, number>();
  const mounts: string[] = [];
  let t = 0;
  for (const beat of plan.beats || []) {
    const slots = (beat.slots || []).filter((x) => shelf.vars.has(x.component));
    if (!slots.length) continue;
    const layout = LAYOUTS[beat.layout] && slots.length >= LAYOUTS[beat.layout].length ? beat.layout : 'full';
    const boxes = LAYOUTS[layout];
    const d = Math.min(6, Math.max(2, Number(beat.duration) || 3.5));
    slots.slice(0, boxes.length).forEach((slot, i) => {
      // each mount needs its own composition id; a repeat use gets a renamed copy of the file
      const n = (uses.get(slot.component) || 0) + 1;
      uses.set(slot.component, n);
      const id = n === 1 ? slot.component : `${slot.component}-${n}`;
      const src = fs.readFileSync(path.join(shelf.dir, slot.component, `${slot.component}.html`), 'utf8');
      fs.writeFileSync(
        path.join(compDir, `${id}.html`),
        n === 1 ? src : src.split(`data-composition-id="${slot.component}"`).join(`data-composition-id="${id}"`).split(`__timelines["${slot.component}"]`).join(`__timelines["${id}"]`),
      );
      const values: Record<string, unknown> = {};
      for (const decl of shelf.vars.get(slot.component) || []) {
        const v = coerce(decl, slot.variables?.[decl.id]);
        if (v !== undefined) values[decl.id] = v;
      }
      const b = boxes[i];
      const json = JSON.stringify(values).replace(/&/g, '&amp;').replace(/'/g, '&#39;');
      mounts.push(
        `<div class="slot clip" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px" data-composition-id="${id}" data-composition-src="compositions/components/${id}.html" data-variable-values='${json}' data-start="${t.toFixed(2)}" data-duration="${d.toFixed(2)}" data-track-index="${i}" data-width="${b.w}" data-height="${b.h}"></div>`,
      );
    });
    t += d;
  }
  const duration = Math.round(t * 100) / 100;
  const c = brand.colors;
  const frame = fs.readFileSync(path.join(kit, 'frame.md'), 'utf8');
  const surface = frame.match(/^\s+surface:\s*"([^"]+)"/m)?.[1];
  const mono = frame.match(/^\s+mono:\s*\{\s*fontFamily:\s*"([^"]+)"/m)?.[1];
  const fonts = fs.readFileSync(path.join(kit, 'fonts.css'), 'utf8');
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1920, height=1080" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<style>
${fonts}
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { width: 1920px; height: 1080px; overflow: hidden; background: ${c.background}; }
#root {
  --bg: ${c.background}; --fg: ${c.secondary}; --muted: ${c.text}; --surface: ${surface || `color-mix(in srgb, ${c.secondary} 4%, ${c.background})`};
  --border: color-mix(in srgb, ${c.secondary} 14%, ${c.background});
  --brand: ${c.primary}; --accent: ${c.primary}; --accent-2: ${c.accent || c.primary};
  --font-display: "${brand.fonts.heading}", sans-serif; --font-body: "${brand.fonts.body}", sans-serif;
  --font-mono: ${mono ? `"${mono}", ` : ''}ui-monospace, monospace;
  position: relative; width: 1920px; height: 1080px; overflow: hidden;
  background: radial-gradient(ellipse at 50% 40%, color-mix(in srgb, ${c.primary} 7%, ${c.background}) 0%, ${c.background} 70%);
}
.slot { position: absolute; container-type: size; overflow: hidden; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="1920" data-height="1080">
${mounts.join('\n')}
</div>
<script>
  window.__timelines["main"] = gsap.timeline({ paused: true });
</script>
</body>
</html>
`;
  return { html, duration };
}

function planMarkdown(plan: Plan, duration: number) {
  let t = 0;
  return `---\nformat: 1920x1080\nduration: ${duration}s\nmessage: "${(plan.argument || '').replace(/"/g, "'")}"\n---\n\n# ${plan.title}\n\n**Argument:** ${plan.argument}\n\n**Hook:** ${plan.hook}\n\n**Through-line:** ${plan.throughLine}\n\n**Spine:** ${plan.spine}\n\n${(plan.beats || [])
    .map((b, i) => {
      const d = Math.min(6, Math.max(2, Number(b.duration) || 3.5));
      const line = `## Beat ${i + 1} — ${t.toFixed(1)}s to ${(t + d).toFixed(1)}s\n\n- Purpose: ${b.purpose}\n- Layout: ${b.layout}\n${b.slots.map((x) => `- ${x.component}: ${JSON.stringify(x.variables)}`).join('\n')}\n`;
      t += d;
      return line;
    })
    .join('\n')}`;
}
