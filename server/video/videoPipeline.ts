import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { BrandProfile } from '../../src/types/brand';
import { CrawlResult } from '../scraper';
import { genaiToJsonSchema, type PromptPart } from '../openrouter';
import { siteText, visionDataUrl } from '../pipeline';
import { getScreen } from '../db';
import { toScreen, type Screen } from '../screens';

/**
 * The product video — every scene written for its story, with HyperFrames' own
 * motion-graphics knowledge, in the brand's theme.
 *
 * Nothing is a fixed starter or a fixed element set: the writer designs a new
 * story from the site, and each scene is authored as HTML/CSS/GSAP for its beat.
 * What the models know is HyperFrames' own material, read from the skills:
 *
 *   - the story:  product-launch-video/references (story-design, motion-language,
 *                 visual-design), the 22 shot templates, the 48 motion rules' index;
 *   - a scene:    its shot template in full, the full recipe of every motion rule
 *                 the template maps to (hyperframes-animation/rules/*.md), the
 *                 techniques guide, and a typography-first design system in the
 *                 brand's fonts and colours.
 *
 *   1. WRITE   one call: arc, argument, through-line, and 6–8 beats — each with its
 *              words, the real data it shows, the one change that makes the point,
 *              its shot template and the motion rules it uses.
 *   2. DESIGN  one call per scene (three at a time): the scene as HTML/CSS/GSAP.
 *   3. CHECK   code (it parses, nothing cut off), then a browser (every word there,
 *              nothing overlapping or off-frame), then a LOOK at the rendered frame
 *              by a vision call; failures go back to that scene's designer.
 *   4. RENDER  the scenes in order, the closing and the brand mark.
 */

// Video models are separate from the post pipeline. Both use the shared
// OpenRouter client, but changing these defaults cannot change post generation.
const MODEL = process.env.VIDEO_PIPELINE_MODEL || 'openai/gpt-6-luna';
// the scenes (HTML/CSS/GSAP) are designed by a model chosen for code and design
const SCENE_MODEL = process.env.VIDEO_SCENE_MODEL || 'openai/gpt-6-luna';
const HF = 'hyperframes@0.8.41';
const GSAP = 'https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js';
const W = 1920;
const H = 1080;

// ── HyperFrames' own knowledge, read from the skills ─────────────────────────
const SK = path.join(process.cwd(), 'server', 'skills', 'video', 'hyperframes');
const read = (...p: string[]) => {
  const f = path.join(SK, ...p);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
};
const ANIM = path.join(SK, 'hyperframes-animation');
const BLUEPRINTS: Array<{ id: string; roles: string; duration: string; about: string }> = [
  ...read('hyperframes-animation', 'blueprints-index.md').matchAll(/<blueprint id="([^"]+)" roles="([^"]*)" duration="([^"]*)">\s*([\s\S]*?)\s*<\/blueprint>/g),
].map((m) => ({ id: m[1], roles: m[2], duration: m[3], about: m[4].replace(/\s+/g, ' ') }));
const RULE_IDS = fs.existsSync(path.join(ANIM, 'rules')) ? fs.readdirSync(path.join(ANIM, 'rules')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)) : [];
const blueprintDoc = (id: string) => read('hyperframes-animation', 'blueprints', `${id}.md`);
// the rules a shot template maps its motion verbs to ("→ `rule-id`"), plus any the writer named
const rulesFor = (blueprint: string, named: string[]) => {
  // the template's "rule mapping" lines: "- <motion verb> → `rule-id` …"
  const doc = blueprintDoc(blueprint);
  const section = doc.split(/\*\*rule mapping\*\*/i)[1]?.split(/\n\*\*[a-z]/i)[0] || '';
  const mapping = section.split('\n').filter((l) => l.includes('→'));
  const ids = new Set(mapping.flatMap((l) => [...l.matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1])).filter((x) => RULE_IDS.includes(x)));
  // effects the design rules forbid (glow, 3D, glitch, gradient, blur) are not handed over from the template
  const OFF_STYLE = /glow|bloom|3d|glitch|gradient|blur|depth-of-field/;
  ids.forEach((x) => { if (OFF_STYLE.test(x)) ids.delete(x); });
  const first = named.filter((x) => RULE_IDS.includes(x));
  return [...new Set([...first, ...ids])].slice(0, 3);
};
const ruleDoc = (id: string) => read('hyperframes-animation', 'rules', `${id}.md`).slice(0, 4500);
const TECHNIQUES = read('hyperframes-animation', 'techniques.md').slice(0, 4500);
const STORY_GUIDES = ['story-design.md', 'motion-language.md', 'visual-design.md']
  .map((f) => {
    const t = read('product-launch-video', 'references', f);
    const budget = f === 'story-design.md' ? 12000 : 6000;
    return t ? `===== HyperFrames: ${f} =====\n${t.slice(0, budget)}` : '';
  })
  .join('\n\n');
const WORKFLOW_GUIDE = read('product-launch-video', 'SKILL.md').slice(0, 5000);

export type PipelineProgress = { stage: 'working'; label: string } | { stage: 'rendering'; percent: number };

function run(cmd: string, args: string[], cwd: string, onLine?: (l: string) => void, timeoutMs = 10 * 60_000): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1' } });
    let out = '';
    const take = (b: Buffer) => {
      const s = b.toString();
      out += s;
      if (onLine) s.split(/\r|\n/).forEach((l) => l.trim() && onLine(l));
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out });
    });
  });
}
// eslint-disable-next-line no-control-regex
const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, '');
const clean = (s: unknown) => String(s ?? '').trim();

// The video writes much larger responses than a post. Keep its model settings
// and timeout local so post generation continues to use its existing client.
async function videoJson<T>(args: {
  model: string;
  system: string;
  prompt: string;
  schema: Record<string, unknown>;
  parts?: PromptPart[];
  effort?: 'low' | 'medium';
}): Promise<T> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY not configured');
  const content = args.parts?.length
    ? [{ type: 'text', text: args.prompt }, ...args.parts.map((p) => typeof p === 'string'
      ? { type: 'text', text: p }
      : { type: 'image_url', image_url: { url: p.image } })]
    : args.prompt;
  let failure = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Postbly video',
      },
      body: JSON.stringify({
        model: args.model,
        messages: [{ role: 'system', content: args.system }, { role: 'user', content }],
        reasoning: { effort: args.effort || 'low' },
        max_tokens: 9000,
        response_format: {
          type: 'json_schema',
          json_schema: { name: 'video_response', strict: false, schema: genaiToJsonSchema(args.schema) },
        },
      }),
      signal: AbortSignal.timeout(300_000),
    });
    const body = await response.json() as { error?: { message?: string }; choices?: Array<{ message?: { content?: string } }> };
    if (!response.ok || body.error) throw new Error(`OpenRouter ${args.model} failed: ${body.error?.message || response.status}`);
    const answer = (body.choices?.[0]?.message?.content || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    try {
      return JSON.parse(answer) as T;
    } catch (error) {
      failure = `Invalid JSON from ${args.model}: ${(error as Error).message}`;
    }
  }
  throw new Error(failure);
}

// ── The method ──────────────────────────────────────────────────────────────
const STORY_RULES = `THE METHOD (every rule was learned by being corrected — follow all of them)

STORY
- One argument, in one line. The opening poses the buyer's problem or the product's promise as a question or a bold claim; the closing answers it plainly; then the brand mark.
- A STORY, not a feature tour: each beat moves the viewer through the selected goal. The through-line is the product's own workflow, object, or outcome shown by the site. Carry the same subject and visual state forward where the next beat depends on it.
- Plan each beat as a renderable HTML scene before choosing its motion. State what visibly changes and what the viewer understands because of that change. The next beat must follow from this result, not start an unrelated feature.
- Use the number of beats the argument needs. A shot template is a production tool, not a reason for a scene to exist. Repeat a layout when continuity helps.
- Direct each beat as a timed shot. Show an establishing subject immediately, reveal the meaningful change later in the shot, and leave a readable result. The motion must explain the product's action or the viewer's discovery.

FACTS
- Every claim about the brand — what it does, how, numbers, prices, integrations, customers — comes from the SITE TEXT, written as the site writes it. Never invent a number, a price, a customer, an integration, a command or a feature.
- You may create one illustrative case when the product workflow needs concrete content to be understandable. Derive that case afresh from the selected goal and the site's documented operations; carry its objects and values consistently through the film. Mark it as an example. Never present an invented customer, metric, product capability, or outcome as a real claim.

WHAT A PROFESSIONAL PRODUCT FILM LOOKS LIKE
- Each scene makes ONE point, legibly, with generous space and the brand's accent used sparingly.
- Real specifics from the selected goal and its source page are the content. Show the site's actual product objects and steps. An explanatory HTML depiction must show a concrete input, an operation, and the resulting state; category placeholders such as "a task", "a result", or "a feature" do not explain a product.
- Each beat has ONE change — chosen from HyperFrames' motion rules — and that change is the point of the beat.
- A product beat cannot consist solely of a headline entering above a static card. Its subject must visibly transform, reveal information, or cause the next state. Reserve text-only shots for a deliberate hook or conclusion.
- Consecutive beats may keep a layout and change it in place, so the film reads as a sequence.
- Use a captured product visual when it actually depicts this beat. A texture is only a supporting treatment; it never counts as showing the product. If the site has no usable product image, construct the site's described product elements as HTML and make clear they are an explanatory depiction.
- Describe WHAT is shown and how it inherits the brand's palette and typography given below. Never request a backdrop or font that conflicts with the actual brand tokens. Keep one consistent visual language across the film.
- A frame is read in seconds. Choose only the details needed for the current point. Give a complex comparison its own scene only when the viewer needs it.

TEXT
- Short, calm, declarative. No hype, no exclamation marks. At most one accent phrase per beat in <b>…</b>.
- A beat carries at most ~22 words on screen in total; a headline ≤ 48 characters.`;

// ── The design system — typography-first, in the brand's theme ─────────────
const TYPE_CSS = (root: string) => `
#${root} b { color:var(--accent); font-weight:inherit; }
`;
const TYPE_DOC = `THE BRAND (the scene's only palette and fonts):
CSS variables: --accent (the brand colour), --paper (the page), --ink (text), --muted, --hair (hairlines), --surface (a light panel), --acc-soft (accent tint), --ok (green), --warn (amber), --hd (the brand's heading font), --bd (the brand's body font), --mono (monospace). <b> inside text sets it in the accent.`;

const DESIGN_RULES = `You are a motion designer authoring ONE scene of a 16:9 product film (1920×1080) in HTML/CSS/GSAP, rendered frame by frame by HyperFrames. You design the scene for its beat — layout, elements and motion are yours — using HyperFrames' shot template and motion rules given below, in the brand's theme.

Return three strings:
- css: the scene's styles. EVERY selector starts with #ROOT (the scene's wrapper id, given). Colours ONLY through the CSS variables (and white, transparent, and rgba(0,0,0,≤.12) for soft shadows); fonts ONLY var(--hd), var(--bd), var(--mono). Any other colour, any gradient, glow or text-shadow is removed before render.
- html: the markup INSIDE the wrapper (already a 1920×1080 box, position:relative, overflow:hidden, background var(--paper)). Every id starts with the given prefix. Inline SVG for icons, lines and shapes (stroke="currentColor" or a var() colour). No <img> unless given a src, no <script>, no <style>, no <br>.
- js: the body of a function receiving (tl, root). tl is this scene's paused GSAP timeline, starting at 0. EVERY animation goes on tl at an explicit position in seconds (tl.fromTo / tl.to / tl.set). Query inside root.

HyperFrames' motion contract (from the rules index — break it and frames come out wrong):
- One paused timeline (tl); seek-safe: fromTo with explicit from-states, absolute values, never relative "+=".
- Deterministic: no Math.random, no Date, no timers, no requestAnimationFrame, no fetch, no listeners, finite repeats only.
- Animate transforms, opacity, clip-path, strokeDashoffset and CSS custom properties — never width/height/top/left. No CSS transition on animated elements. Never a CSS transform on a property you also tween — set initial states in fromTo.
- Group staggers read as one arrival (items × stagger ≤ ~0.5s).
- Follow the timed shot cues. At time zero a meaningful subject is already visible; each later cue changes what the viewer understands. Reveal the key result in the latter half, then hold it long enough to read. Do not front-load all elements and leave a static slide.
- The product's objects must do the work on screen: an input enters, a control changes, information flows, a comparison resolves, or a result updates, as the selected workflow requires. Text can orient the viewer, but motion on the actual subject must carry the point.
- Never animate the wrapper root's opacity, visibility, display, or position. Never fade the whole scene to black or empty. The framework owns the exit; the last held frame must show the complete point on the brand page background.

Design rules:
- Legible at a glance: type sized for a 1920×1080 frame seen on a phone. Main lines at least 64px; supporting text at least 30px. If content cannot fit, remove detail rather than shrinking it.
- Use the headline and the on-screen labels named in the timed cues and scene description. The data field grounds the scene; it is not a paragraph to paste on screen. Keep any illustrative-case notice to a small "Example" label. Do not add new product claims or filler copy.
- Generous empty space, one clear focal point, the accent on one or two words or one element.
- Lay out on a grid inside x 120–1800, y 90–990. Every element owns its space: nothing overlaps, nothing overflows its box or the frame. A title fits one line at its size (≈0.55 × font-size per character) or drops a size.
- A change of state happens IN PLACE: the old state leaves at the moment the new one arrives.
- Make it a professional film in THIS site's visual language. The page colour is var(--paper), and any accent, density, shapes, icon treatment, and motion energy come from the brand and this shot. Do not insert generic interface furniture or decoration.`;

// ── Scene plumbing ──────────────────────────────────────────────────────────
interface Beat {
  role?: string;
  blueprint: string;
  rules: string[];
  duration: number;
  words: string;
  data: string;
  change: string;
  visual: string;
  cues: Array<{ at: number; show: string; move: string }>;
  assetIds: string[];
  whyNext: string;
  continues: boolean;
}
interface Written {
  arc?: string;
  argument: string;
  through_line: string;
  storyboard: string;
  beats: Array<Record<string, unknown>>;
  closing: Array<{ lines: string[] }>;
  mark: { line: string; accentLine?: string };
}
interface Design {
  css: string;
  html: string;
  js: string;
}

/* The brand's theme is the only palette: raw colours, gradients, glows and foreign
   fonts are dropped from the scene's own css — the model styles freely inside it. */
function themeOnly(css: string): string {
  const bad = (decl: string) => {
    const m = decl.match(/^\s*([a-z-]+)\s*:\s*([\s\S]*)$/i);
    if (!m) return false;
    const [, prop, value] = m;
    const v = value.toLowerCase();
    if (/gradient\(/.test(v)) return true;
    if (/\b(?:black|red|blue|green|pink|gray|grey|charcoal|navy)\b/.test(v)) return true;
    if (prop === 'text-shadow') return true;
    if (prop === 'font-family' && !/var\(--(hd|bd|mono)\)/.test(v)) return true;
    if (/color-mix\([^)]*\bblack\b/.test(v)) return true;
    for (const hex of v.match(/#[0-9a-f]{3,8}\b/g) || []) if (!/^#f{3}(f{3})?$/.test(hex)) return true;
    for (const fn of v.match(/(rgba?|hsla?)\([^)]*\)/g) || []) {
      const n = fn.match(/[\d.]+/g)?.map(Number) || [];
      const whiteOrShadow = fn.startsWith('rgb') && ((n[0] === 255 && n[1] === 255 && n[2] === 255) || (n[0] === 0 && n[1] === 0 && n[2] === 0 && (n[3] ?? 1) <= 0.15));
      if (!whiteOrShadow) return true;
    }
    return false;
  };
  return css.replace(/\{([^{}]*)\}/g, (_m, body: string) => `{${body.split(';').filter((d) => d.trim() && !bad(d)).join(';')}}`);
}
const themeOnlyHtml = (html: string) =>
  html
    .replace(/style="([^"]*)"/g, (_m, st: string) => `style="${themeOnly(`{${st}}`).slice(1, -1)}"`)
    // raw colours on svg attributes follow the element's colour instead
    .replace(/\s(fill|stroke)="#(?!f{3}(?:f{3})?")[0-9a-fA-F]{3,8}"/g, ' $1="currentColor"');

/* Every selector scoped to the scene, so scenes cannot restyle each other. */
function scopeCss(css: string, root: string): string {
  const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let res = '';
  let i = 0;
  while (i < cleanCss.length) {
    const open = cleanCss.indexOf('{', i);
    if (open < 0) break;
    const head = cleanCss.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < cleanCss.length && depth) {
      if (cleanCss[j] === '{') depth++;
      else if (cleanCss[j] === '}') depth--;
      j++;
    }
    const body = cleanCss.slice(open + 1, j - 1);
    if (/^@(media|supports|container)/.test(head)) res += `${head}{${scopeCss(body, root)}}`;
    else if (head.startsWith('@')) res += `${head}{${body}}`;
    else {
      const sel = head
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((x) => (x.startsWith(`#${root}`) ? x : /^(html|body|:root)\b/.test(x) ? `#${root}` : `#${root} ${x}`))
        .join(', ');
      res += `${sel}{${body}}\n`;
    }
    i = j;
  }
  return res;
}

async function loadMark() {
  const f = path.join(process.cwd(), 'server', 'skills', 'video', 'engine', 'site-scene.mjs');
  const { pathToFileURL } = await import('url');
  return import(`${pathToFileURL(f).href}?v=${fs.statSync(f).mtimeMs}`);
}

function pathToFileUrl(p: string): string {
  return `file://${path.resolve(p).split(path.sep).map(encodeURIComponent).join('/')}`;
}

/* CHECK — in code: a scene cut off mid-answer is redone. */
const broken = (d: Design | undefined): string | null => {
  if (!d || !d.html || !d.js) return 'The answer was empty.';
  try {
    new Function('tl', 'root', d.js);
  } catch (e) {
    return `The js does not parse: ${(e as Error).message}.`;
  }
  const tags = (t: string) => [(d.html.match(new RegExp(`<${t}[\\s>]`, 'g')) || []).length, (d.html.match(new RegExp(`</${t}>`, 'g')) || []).length];
  for (const t of ['div', 'svg', 'span', 'g']) {
    const [o, c] = tags(t);
    if (o !== c) return `The html is cut off or unbalanced: ${o} <${t}> but ${c} </${t}>.`;
  }
  if ((d.html.match(/"/g) || []).length % 2) return 'The html is cut off: an attribute quote is never closed.';
  return null;
};

export async function makeVideo(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  brief: string;
  screens: string[];
  dir: string;
  /** what this film is about, from the content plan: the angle, the twist, and everything already said */
  story?: { angle: { title: string; summary: string; facts: string[]; page: string }; twist: string; history: string[] };
  /** smoke test: design and render only the first N scenes */
  smoke?: number;
  onProgress: (p: PipelineProgress) => void;
}): Promise<{ file: string; poster: string | null; summary: string; hook: string; throughLine: string; visuals: string[]; duration: number | null }> {
  const { brand, crawl, dir, onProgress } = args;
  const say = (label: string) => onProgress({ stage: 'working', label });
  fs.mkdirSync(path.join(dir, 'site', 'screens'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'compositions', 'frames'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: path.basename(dir), name: `${brand.brandName} — product video` }));
  fs.writeFileSync(path.join(dir, 'hyperframes.json'), JSON.stringify({ paths: { blocks: 'compositions', assets: 'assets' }, media: { autoProxy: true } }));
  if (brand.logoUrl?.startsWith('data:image/')) {
    const [head, b64] = brand.logoUrl.split(',', 2);
    fs.writeFileSync(path.join(dir, 'site', `logo.${head.includes('jpeg') ? 'jpg' : 'png'}`), Buffer.from(b64, 'base64'));
  }
  const logo = fs.readdirSync(path.join(dir, 'site')).find((f) => f.startsWith('logo.'));

  // Freeze the crawl's usable media into this video project. The planner and
  // designer refer to stable IDs, while HyperFrames reads local relative paths.
  const siteAssets = crawl.assets
    .filter((a) => fs.existsSync(a.file) && /\.(png|jpe?g|webp|gif|svg)$/i.test(a.file))
    .sort((a, b) => (b.quality || 0) - (a.quality || 0))
    .map((a) => {
      const file = `site/assets/${a.id.replace(/[^a-zA-Z0-9_-]/g, '-')}${path.extname(a.file).toLowerCase()}`;
      fs.mkdirSync(path.join(dir, 'site', 'assets'), { recursive: true });
      fs.copyFileSync(a.file, path.join(dir, file));
      return { ...a, file };
    });
  const assetById = new Map(siteAssets.map((a) => [a.id, a]));
  const assetInventory = siteAssets.map((a) =>
    `${a.id}: ${a.file} [${a.category || a.kind}; ${a.width}x${a.height}; ${a.page}] — ${a.description || a.alt || a.context || 'site visual'}`
  ).join('\n');
  const storyImages = siteAssets
    .filter((a) => /\.(png|jpe?g|webp)$/i.test(a.file))
    .sort((a, b) => {
      const priority = (v: typeof a) =>
        (v.category === 'product-ui' ? 5 : v.kind === 'screenshot' ? 4 : v.category === 'diagram' ? 3 : v.category === 'icon-set' ? 2 : v.category === 'logo-lockup' ? 1 : 0) * 10
        + (v.page === args.story?.angle.page ? 5 : 0) + (v.quality || 0);
      return priority(b) - priority(a);
    })
    .slice(0, 3);
  const styleReference = siteAssets.find((a) => a.kind === 'screenshot' && /\.(png|jpe?g|webp)$/i.test(a.file));
  const inlineSiteImages = (source: string) => source.replace(/site\/(?:assets|screens)\/[a-zA-Z0-9_.\/-]+/g, (ref) => {
    if (ref.includes('..')) throw new Error(`Invalid video asset path: ${ref}`);
    const file = path.join(dir, ref);
    if (!fs.existsSync(file)) throw new Error(`Scene references a missing video asset: ${ref}`);
    const ext = path.extname(file).toLowerCase();
    const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.svg' ? 'image/svg+xml' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/png';
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  });

  // the uploaded screens, optional (a beat may show one)
  const used = new Set<string>();
  const screens: Array<Screen & { key: string }> = args.screens
    .map((id) => getScreen(id))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .map((r) => {
      const sc = toScreen(r);
      const base = sc.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'screen';
      let key = base;
      for (let n = 2; used.has(key); n++) key = `${base}-${n}`;
      used.add(key);
      return { ...sc, key };
    });
  for (const s of screens) fs.copyFileSync(path.resolve(s.file), path.join(dir, 'site', 'screens', `${s.key}.png`));

  const st = args.story;
  const anglePage = st ? crawl.pages.find((p) => p.url === st.angle.page) : undefined;
  const site = `${siteText(crawl, 18000)}${anglePage ? `\n\n### THE ANGLE'S PAGE: ${anglePage.url}\n${anglePage.text.slice(0, 5000)}` : ''}`;
  const pastOpenings = (st?.history || []).map((h) => (h.split(/visuals:?/i)[1] || '').trim().split(/[:\s]/)[0]).filter((x) => BLUEPRINTS.some((b) => b.id === x));

  // the brand, as CSS every scene shares
  const fontCss = [...new Set([brand.fonts.heading, brand.fonts.body])]
    .map((f) => `@import url("https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700&display=block");`)
    .join('\n');
  const vars = `--accent:${brand.colors.primary}; --paper:${brand.colors.background || '#ffffff'}; --ink:${brand.colors.text || '#16161a'};
    --muted:color-mix(in srgb, var(--ink) 58%, var(--paper)); --hair:color-mix(in srgb, var(--ink) 12%, var(--paper));
    --surface:color-mix(in srgb, var(--paper) 94%, var(--ink)); --acc-soft:color-mix(in srgb, var(--accent) 12%, var(--paper));
    --ok:#16a34a; --warn:#d97706;
    --hd:"${brand.fonts.heading}", system-ui, sans-serif; --bd:"${brand.fonts.body}", system-ui, sans-serif; --mono:ui-monospace, "SF Mono", Menlo, monospace;`;

  // ── 1. WRITE ────────────────────────────────────────────────────────────
  const writeStory = async (fixNote = ''): Promise<Written> => {
    say(fixNote ? 'Rewriting the story' : 'Writing the story');
    return videoJson<Written>({
      model: MODEL,
      effort: 'medium',
      system: `You direct a 16:9 product film for ${brand.brandName} (${crawl.domain}). The finished film must make sense to a viewer who knows nothing about the product. There is no voiceover: the on-screen words and the changing visual carry the story.

Use HyperFrames' product-film workflow and guides as a production method, not as a source of product facts, example content, or a compulsory shot list. First choose ONE argument from the brief and its source page, then the product's actual through-line. Design visible, time-coded shots whose changes make that argument understandable. Only after a shot has a purpose choose a fitting template and rule. The site text and media inventory below are this product's capture. Never borrow content, interface elements, or workflows from another application.

${STORY_RULES}

===== HyperFrames: product launch workflow =====
${WORKFLOW_GUIDE}

${STORY_GUIDES}

===== HyperFrames: shot templates =====
${BLUEPRINTS.map((b) => `- ${b.id} [${b.duration}; ${b.roles}]: ${b.about}`).join('\n')}

===== HyperFrames: available motion rules =====
${RULE_IDS.join(', ')}

The scene designer reads the full recipe for each selected rule.` ,
      parts: storyImages
        .flatMap((a) => [`Asset ${a.id} (${a.file}): ${a.description || a.alt || a.kind}`, { image: visionDataUrl(path.join(dir, a.file), 900) }]),
      prompt: `BRIEF: ${args.brief}
${st ? `
THIS FILM'S ANGLE (its subject):
${st.angle.title} — ${st.angle.summary}
${st.angle.facts.length ? `Facts: ${st.angle.facts.map((f) => `\n- ${f}`).join('')}` : ''}
TWIST (how this film tells it): ${st.twist || 'your choice'}
${st.history.length ? `
ALREADY MADE — earlier videos and recent posts. This film is NEW: a different hook, a different through-line case, different shots, a different closing line. Repeat none of them:
${st.history.join('\n')}` : ''}
` : ''}${pastOpenings.length ? `\nRECENT FILMS OPENED WITH: ${[...new Set(pastOpenings)].join(', ')} — open with a different shot template.\n` : ''}
BRAND: ${JSON.stringify({ name: brand.brandName, tagline: brand.tagline, what: brand.description, audience: brand.audience, voice: brand.voice, colors: brand.colors, fonts: brand.fonts })}

SITE TEXT (the only source of claims):
${site}
SITE VISUALS (local files available to every HTML scene):
${assetInventory || 'No usable site images were captured; build native HTML elements in the brand style.'}
Product UI, diagrams, and icons show product information; textures and photographs supply atmosphere only. Select an asset only when it supports this film's selected goal. The site has no obligation to supply a usable product screenshot.
${screens.length ? `\nUPLOADED PRODUCT SCREENS (a beat may show one; say "screen <key>" in its visual): ${screens.map((s) => `${s.key} ("${s.label}")`).join(', ')}` : ''}

Write:
- arc: the arc you chose and why, in one line.
- argument: the one sentence the film proves.
- through_line: the product workflow, object, or outcome carried through the film. A dynamically chosen illustrative case may give the workflow concrete content, but identify it as an example.
- storyboard: markdown — each beat: what the viewer sees and why it is there.
- beats: choose the count and durations from the story, aiming for a complete 25–60 second film. Each beat must earn its place:
  - role (hook | pain_point | product_intro | feature_showcase | benefit_highlight | social_proof | branding | cta)
  - blueprint (a shot template id)
  - rules (1–3 motion rule ids from the index that this beat's change and arrivals use)
  - duration (seconds, 3.5–7)
  - words (the main line on screen, at most 48 characters excluding <b> tags; the accent phrase in <b>…</b>)
  - data (the specifics this beat shows: site facts and interface labels, plus any clearly illustrative case details that make the documented operation visible)
  - change (the ONE change that shows the point, named after the HyperFrames motion rule it uses)
  - visual (the scene: its layout, every element with its content, where it sits, the order things arrive; 60–140 words)
  - cues (time-coded shot direction: at=seconds from the start, show=what is visibly on screen, move=the action/reveal; start with a meaningful visible subject at 0, develop the product's action, land the main result later, then hold. Choose as many cues as the shot needs, not a fixed template.)
  - asset_ids (IDs from SITE VISUALS that this scene actually uses; empty when HTML alone shows the point)
  - why_next (one sentence: what this scene makes the viewer need to see next; for the last beat, how it leads to the closing)
  - continues (true when this beat keeps the previous beat's layout and changes it in place)
- closing: 1–2 beats of text after the story, each 1–2 lines ≤ 44 characters; the last line (with a leading *) answers the opening.
- mark: line (the brand's line, ≤ 50 characters, not the brand name) and accentLine (≤ 40).
${fixNote ? `\nTHE PREVIOUS VERSION FAILED — fix exactly this:\n${fixNote}` : ''}`,
      schema: {
        type: 'OBJECT',
        properties: {
          arc: { type: 'STRING' },
          argument: { type: 'STRING' },
          through_line: { type: 'STRING' },
          storyboard: { type: 'STRING' },
          beats: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                role: { type: 'STRING' },
                blueprint: { type: 'STRING', enum: BLUEPRINTS.map((b) => b.id) },
                rules: { type: 'ARRAY', items: { type: 'STRING' } },
                duration: { type: 'NUMBER' },
                words: { type: 'STRING' },
                data: { type: 'STRING' },
                change: { type: 'STRING' },
                visual: { type: 'STRING' },
                cues: { type: 'ARRAY', items: { type: 'OBJECT', properties: { at: { type: 'NUMBER' }, show: { type: 'STRING' }, move: { type: 'STRING' } }, required: ['at', 'show', 'move'] } },
                asset_ids: { type: 'ARRAY', items: { type: 'STRING' } },
                why_next: { type: 'STRING' },
                continues: { type: 'BOOLEAN' },
              },
              required: ['role', 'blueprint', 'rules', 'duration', 'words', 'data', 'change', 'visual', 'cues', 'asset_ids', 'why_next'],
            },
          },
          closing: { type: 'ARRAY', items: { type: 'OBJECT', properties: { lines: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['lines'] } },
          mark: { type: 'OBJECT', properties: { line: { type: 'STRING' }, accentLine: { type: 'STRING' } }, required: ['line'] },
        },
        required: ['arc', 'argument', 'through_line', 'storyboard', 'beats', 'closing', 'mark'],
      },
    });
  };

  const storyProblems = (w: Written): string[] => {
    const e: string[] = [];
    const beats = w.beats || [];
    if (beats.length < 3 || beats.length > 12) e.push(`${beats.length} beats; choose a complete sequence between 3 and 12 scenes.`);
    const ids = beats.map((b) => clean(b.blueprint));
    ids.forEach((id, i) => { if (!BLUEPRINTS.some((b) => b.id === id)) e.push(`beat ${i + 1}: "${id}" is not a shot template id.`); });
    beats.forEach((b, i) => {
      const n = clean(b.words).replace(/<\/?b>/g, '').split(/\s+/).filter(Boolean).length;
      if (n > 26) e.push(`beat ${i + 1} has ${n} words on screen; at most ~22.`);
      const headline = clean(b.words).replace(/<\/?b>/g, '').replace(/\s+/g, ' ').trim();
      if (headline.length > 48) e.push(`beat ${i + 1} headline is ${headline.length} characters; keep it at most 48 so it fits the video frame.`);
      if (!clean(b.change)) e.push(`beat ${i + 1} has no change — every beat needs the ONE change that shows its point.`);
      if (!clean(b.data)) e.push(`beat ${i + 1} has no data — every beat shows real specifics.`);
      if (!clean(b.why_next)) e.push(`beat ${i + 1} does not explain why the next scene follows.`);
      const cues = Array.isArray(b.cues) ? b.cues as Array<{ at?: number; show?: string; move?: string }> : [];
      if (cues.length < 2 || Math.abs(Number(cues[0]?.at)) > 0.1 || cues.some((c, j) => !clean(c.show) || !clean(c.move) || !Number.isFinite(Number(c.at)) || Number(c.at) < 0 || Number(c.at) >= Number(b.duration) || (j > 0 && Number(c.at) <= Number(cues[j - 1].at)))) {
        e.push(`beat ${i + 1} needs ordered time-coded cues starting at 0, with a visible subject and a later meaningful change.`);
      }
      for (const id of Array.isArray(b.asset_ids) ? b.asset_ids : []) if (!assetById.has(String(id))) e.push(`beat ${i + 1} names unknown asset ${id}.`);
    });
    (w.closing || []).forEach((c) => (c.lines || []).forEach((l) => { if (clean(l).replace(/\*/g, '').length > 44) e.push(`closing line "${clean(l)}" is over 44 characters.`); }));
    return e;
  };

  let written = await writeStory();
  for (let k = 0; k < 2; k++) {
    const e = storyProblems(written);
    if (!e.length) break;
    written = await writeStory(e.join('\n'));
  }
  const creativeReview = await videoJson<{ ready: boolean; fixes: string[] }>({
    model: MODEL,
    effort: 'medium',
    system: 'You are the creative director reviewing a product film storyboard before production. Judge the causal story and what a viewer actually sees, not formatting or factual citation. Be demanding but concise.',
    prompt: `BRIEF: ${args.brief}\nSELECTED GOAL: ${st ? `${st.angle.title} — ${st.angle.summary}. ${st.angle.facts.join(' ')}` : brand.description}\nPRODUCT: ${brand.brandName}; ${brand.description}\n\nSTORYBOARD:\n${written.storyboard}\n\nBEATS:\n${JSON.stringify(written.beats)}\n\nIs this a coherent film about THIS product and selected goal? Each product beat should show a specific object, action, or state change. Reject generic placeholders, headline-plus-card slides, unrelated assets, borrowed content from other applications, and sequences where one beat does not cause the next. An illustrative case is allowed when it concretely demonstrates a documented product operation; it must stay consistent and be identified as an example. Return ready=false with specific repairs if any of these fail.`,
    schema: { type: 'OBJECT', properties: { ready: { type: 'BOOLEAN' }, fixes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['ready', 'fixes'] },
  });
  if (!creativeReview.ready && creativeReview.fixes.length) written = await writeStory(`Creative review of the whole film: ${creativeReview.fixes.join(' ')}`);
  const remainingStoryProblems = storyProblems(written);
  if (remainingStoryProblems.length) throw new Error(`The video story could not be completed: ${remainingStoryProblems.join(' ')}`);
  let beats: Beat[] = (written.beats || []).map((b) => ({
    role: clean(b.role),
    blueprint: clean(b.blueprint),
    rules: Array.isArray(b.rules) ? (b.rules as unknown[]).map(clean) : [],
    duration: Math.max(3.5, Math.min(7, parseFloat(String(b.duration)) || 5)),
    words: clean(b.words),
    data: clean(b.data),
    change: clean(b.change),
    visual: clean(b.visual),
    cues: Array.isArray(b.cues) ? b.cues.map((c: { at: number; show: string; move: string }) => ({ at: Number(c.at), show: clean(c.show), move: clean(c.move) })) : [],
    assetIds: Array.isArray(b.asset_ids) ? b.asset_ids.map(clean) : [],
    whyNext: clean(b.why_next),
    continues: !!b.continues,
  }));
  if (args.smoke) beats = beats.slice(0, args.smoke);
  fs.writeFileSync(
    path.join(dir, 'STORYBOARD.md'),
    `# Arc\n${written.arc || ''}\n\n# Argument\n${written.argument}\n\n# Through-line\n${written.through_line}\n\n${written.storyboard}\n\n# Beats\n${beats
      .map((b, i) => `## ${i + 1} — ${b.role}, ${b.blueprint} [${b.rules.join(', ')}] (${b.duration}s)${b.continues ? ' — continues' : ''}\n${b.words}\n\nDATA: ${b.data}\nCHANGE: ${b.change}\nASSETS: ${b.assetIds.join(', ') || 'HTML only'}\nNEXT: ${b.whyNext}\nCUES:\n${b.cues.map((c) => `- ${c.at}s: ${c.show} — ${c.move}`).join('\n')}\n\n${b.visual}`)
      .join('\n\n')}`,
  );

  // ── 2. DESIGN — each scene written for its beat, with HyperFrames' rules ───
  const designs: Array<Design | undefined> = [];
  const design = async (i: number, fix = '') => {
    const b = beats[i];
    const root = `b${i}`;
    const screen = screens.find((s) => b.visual.includes(`screen ${s.key}`));
    const prev = designs[i];
    const before = i > 0 && b.continues ? designs[i - 1] : undefined;
    const rules = rulesFor(b.blueprint, b.rules);
    const sceneAssets = b.assetIds.map((id) => assetById.get(id)).filter((a): a is NonNullable<typeof a> => !!a);
    say(`Designing scene ${i + 1}`);
    const res = await videoJson<Design>({
      model: SCENE_MODEL,
      system: `${DESIGN_RULES}\n\n${TYPE_DOC}`,
      prompt: `THE FILM: ${written.argument}
The case it follows: ${written.through_line}
THIS IS SCENE ${i + 1} OF ${beats.length} (${b.role}). Duration ${b.duration}s. Wrapper id: ${root} (every CSS selector starts with #${root}). Id prefix: ${root}-.
THE PREVIOUS SCENE: ${i > 0 ? `${beats[i - 1].words} — ${beats[i - 1].change}` : 'This is the opening.'}
WHY THIS SCENE FOLLOWS: ${i > 0 ? beats[i - 1].whyNext : 'Introduce the central question.'}
WHY THE NEXT SCENE FOLLOWS: ${b.whyNext}

WORDS ON SCREEN (every one, exactly; <b>…</b> is the accent):
${b.words}

THE FACTS AND CASE DETAILS IT DRAWS FROM (grounding, not text to paste verbatim):
${b.data}

THE ONE CHANGE (the point of the scene — it lands after its context, then holds):
${b.change}

TIMED SHOT CUES (seconds from scene start; implement each as a distinct visible state on the GSAP timeline, with the first subject visible at time zero):
${b.cues.map((c) => `${c.at}s — SHOW: ${c.show} — MOVE: ${c.move}`).join('\n')}

THE SCENE:
${b.visual}
SOURCE PRODUCT CONTEXT: ${st ? `${st.angle.title}: ${st.angle.summary}. ${st.angle.facts.join(' ')}` : `${brand.description} ${brand.tagline}`}
SITE ASSETS SELECTED FOR THIS SCENE:
${sceneAssets.map((a) => `- ${a.id}: <img src="${a.file}">; ${a.width}x${a.height}; ${a.description || a.alt || a.kind}`).join('\n') || 'None. Build this point from legible HTML elements.'}
Use an asset only when it helps tell this scene's part of the story. The attached site screenshot, if present, is a style reference; do not place it in the scene unless its asset ID was selected. Keep the preceding scene's visual language, palette and scale. The subject must be a concrete product object or action, not generic category labels or unrelated widgets.
${before ? `\nTHIS SCENE CONTINUES THE PREVIOUS ONE: start from exactly its final frame (same layout, same elements, same positions — its markup and css are below) and change it in place.\nprevious css:\n${before.css}\nprevious html:\n${before.html}\n` : ''}${screen ? `\nThe product screenshot for this scene: <img src="site/screens/${screen.key}.png"> (${screen.width}×${screen.height}) — frame it (a browser window) and move over it with a transform on a wrapper.\n` : ''}
===== HyperFrames shot template: ${b.blueprint} (its structure and signature move — build this shot with the content above; scale its timings to ${b.duration}s) =====
${blueprintDoc(b.blueprint).slice(0, 6000)}

${rules.map((r) => `===== HyperFrames motion rule: ${r} (the recipe — use its mechanism) =====\n${ruleDoc(r)}`).join('\n\n')}

===== HyperFrames: techniques =====
${TECHNIQUES}
${fix && prev ? `\nYOUR PREVIOUS VERSION:\ncss:\n${prev.css}\nhtml:\n${prev.html}\njs:\n${prev.js}\n\nFIX THIS (keep everything else):\n${fix}` : ''}`,
      parts: [...sceneAssets.filter((a) => /\.(png|jpe?g|webp)$/i.test(a.file)).slice(0, 2), ...(styleReference && !sceneAssets.some((a) => a.id === styleReference.id) ? [styleReference] : [])]
        .flatMap((a) => [`Asset ${a.id}: ${a.description || a.alt || a.kind}`, { image: visionDataUrl(path.join(dir, a.file), 1000) }]),
      schema: { type: 'OBJECT', properties: { css: { type: 'STRING' }, html: { type: 'STRING' }, js: { type: 'STRING' } }, required: ['css', 'html', 'js'] },
    });
    designs[i] = res;
  };

  // one scene as a HyperFrames sub-composition
  const beatFile = (i: number) => {
    const b = beats[i], d = designs[i]!, root = `b${i}`;
    return `<template>
  <style>
    ${fontCss}
    ${crawl.fontFaceCss || ''}
    #${root} { position:absolute; inset:0; overflow:hidden; background:var(--paper); color:var(--ink); font-family:var(--bd); -webkit-font-smoothing:antialiased; ${vars} }
    #${root} * { box-sizing:border-box; }
    ${TYPE_CSS(root)}
    ${inlineSiteImages(scopeCss(themeOnly(d.css), root))}
  </style>
  <div id="beat-${i}" data-composition-id="beat-${i}" data-width="${W}" data-height="${H}" data-duration="${b.duration}" style="position:absolute;inset:0">
    <div id="${root}">${inlineSiteImages(themeOnlyHtml(d.html))}</div>
  </div>
  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      var root = document.getElementById(${JSON.stringify(root)});
      try {
        (function (tl, root) {
${d.js}
        })(tl, root);
      } catch (e) { /* a scene whose js throws still shows its markup */ }
      tl.to({}, { duration: ${b.duration} }, 0);
      window.__timelines["beat-${i}"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;
  };

  // Design in story order so each scene inherits context from the one before it.
  say(`Designing ${beats.length} scenes`);
  for (let i = 0; i < beats.length; i++) await design(i);

  // ── 3. CHECK — code, then the browser, then a look at each rendered frame ───
  for (let pass = 0; pass < 2; pass++) {
    const fixes = beats.map((_, i) => i).filter((i) => broken(designs[i]));
    if (!fixes.length) break;
    say(`Fixing ${fixes.length} scene${fixes.length > 1 ? 's' : ''}`);
    for (const i of fixes) await design(i, `${broken(designs[i])} Keep it compact.`);
  }
  const invalid = beats.map((_, i) => ({ i, fault: broken(designs[i]) })).filter((x) => x.fault);
  if (invalid.length) throw new Error(`Video scenes could not be built: ${invalid.map((x) => `${x.i + 1}: ${x.fault}`).join('; ')}`);
  const keep = beats.map((_, i) => i);

  const puppeteer = (await import('puppeteer')).default;
  const lookAt = async (list: number[]) => {
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'], protocolTimeout: 30_000 });
    const found: Record<number, { faults: string[]; shot?: string }> = {};
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: W, height: H });
      for (const i of list) {
        const b = beats[i];
        try {
          const errs: string[] = [];
          const onErr = (e: unknown) => { errs.push((e as Error)?.message || String(e)); };
          page.on('pageerror', onErr);
          const body = beatFile(i).replace(/^<template>/, '').replace(/<\/template>\s*$/, '');
          await page.setContent(`<!doctype html><html><head><base href="${pathToFileUrl(dir)}/"><script src="${GSAP}"></script><script>window.__timelines={};</script><style>html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden}</style></head><body>${body}</body></html>`, { waitUntil: 'load', timeout: 20_000 });
          await page.evaluate('Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))])');
          const want = b.words.replace(/<\/?b>/g, '').replace(/\s+/g, ' ').trim();
          const faults = (await page.evaluate(`(() => {
            const tl = window.__timelines["beat-${i}"];
            if (!tl) return ["the scene's timeline never registered"];
            const root = document.getElementById("b${i}");
            tl.seek(${Math.min(0.12, b.duration * 0.03)}, false);
            const earlySubject = [...root.querySelectorAll("*")].some((el) => {
              let v = el, visible = true;
              for (; v && v !== root; v = v.parentElement) {
                const s = getComputedStyle(v);
                if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.15) { visible = false; break; }
              }
              if (!visible) return false;
              const r = el.getBoundingClientRect();
              if (r.width < 30 || r.height < 20 || r.right < 0 || r.bottom < 0 || r.left > ${W} || r.top > ${H}) return false;
              const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
              return !!own || el.tagName === "IMG" || el.tagName === "SVG" || el.tagName === "CANVAS";
            });
            tl.seek(${b.duration} - 0.35, false);
            const text = root.innerText.replace(/\\s+/g, " ").toLowerCase();
            const f = earlySubject ? [] : ["The shot opens blank; a meaningful product subject must already be visible at the start."];
            const want = ${JSON.stringify(want)}.toLowerCase().split(/(?<=[.?!])\\s+/).map((x) => x.trim()).filter(Boolean);
            want.forEach((w) => { if (!text.includes(w)) f.push('the words "' + w + '" are missing or changed in the final frame'); });
            const boxes = [];
            for (const el of root.querySelectorAll("*")) {
              const own = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
              if (!own) continue;
              let v = el, seen = true;
              for (; v && v !== root; v = v.parentElement) { const cs = getComputedStyle(v); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.15) { seen = false; break; } }
              if (!seen) continue;
              const range = document.createRange(); range.selectNodeContents(el);
              const r = range.getBoundingClientRect();
              if (r.width < 2 || r.height < 2) continue;
              boxes.push({ el, t: own.slice(0, 40), r, fs: parseFloat(getComputedStyle(el).fontSize) });
            }
            if (!boxes.length) f.push('The held frame has no visible text; keep the scene visible until the framework exits it.');
            boxes.forEach((a) => {
              if (a.r.left < 100 || a.r.right > ${W - 100} || a.r.top < 70 || a.r.bottom > ${H - 70}) f.push('"' + a.t + '" is outside the safe area (x 120–1800, y 90–990)');
              if (a.fs < 29) f.push('"' + a.t + '" is ' + a.fs + 'px; at least 30px for video');
              for (let p = a.el.parentElement; p && p !== root.parentElement; p = p.parentElement) {
                const cs = getComputedStyle(p);
                if (cs.overflow === "visible" && cs.overflowX === "visible") continue;
                const pr = p.getBoundingClientRect();
                if (a.r.left < pr.left - 1 || a.r.right > pr.right + 1 || a.r.top < pr.top - 1 || a.r.bottom > pr.bottom + 1) { f.push('"' + a.t + '" is cut off by the edge of its container'); break; }
              }
            });
            for (let x = 0; x < boxes.length; x++) for (let y = x + 1; y < boxes.length; y++) {
              const a = boxes[x], b = boxes[y];
              if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
              const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
              if (w > 4 && h > 4) f.push('"' + a.t + '" and "' + b.t + '" are drawn on top of each other');
            }
            // the content uses the frame: everything visible (text and drawn boxes) together
            let L = 1e9, T = 1e9, R = -1e9, B = -1e9;
            for (const el of root.querySelectorAll("*")) {
              let v = el, seen = true;
              for (; v && v !== root; v = v.parentElement) { const cs = getComputedStyle(v); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.15) { seen = false; break; } }
              if (!seen) continue;
              const r = el.getBoundingClientRect();
              if (r.width < 4 || r.height < 4 || r.width > ${W - 40} && r.height > ${H - 40}) continue;
              L = Math.min(L, r.left); T = Math.min(T, r.top); R = Math.max(R, r.right); B = Math.max(B, r.bottom);
            }
            if (R > L && (R - L < ${W * 0.5} || B - T < ${H * 0.33})) f.push("the content spans only " + Math.round(R - L) + "×" + Math.round(B - T) + "px of the 1920×1080 frame — scale the whole composition up (type, boxes, spacing) until it spans at least 1100px wide and 450px tall");
            // balanced: the composition's centre sits near the frame's centre
            if (R > L) {
              const cy = (T + B) / 2, cx = (L + R) / 2;
              if (Math.abs(cy - ${H / 2}) > 110) f.push("the composition sits in the " + (cy < ${H / 2} ? "top" : "bottom") + " of the frame (its centre is at y=" + Math.round(cy) + ", the frame's at 540) — centre it vertically or spread it to use the whole height");
              if (Math.abs(cx - ${W / 2}) > 160) f.push("the composition sits to the " + (cx < ${W / 2} ? "left" : "right") + " (its centre is at x=" + Math.round(cx) + ", the frame's at 960) — balance it across the width");
            }
            return [...new Set(f)].slice(0, 9);
          })()`)) as string[];
          const shot = path.join(dir, 'frames', `beat-${i}.jpg`);
          fs.mkdirSync(path.dirname(shot), { recursive: true });
          await page.screenshot({ path: shot as `${string}.jpeg`, type: 'jpeg', quality: 85 });
          page.off('pageerror', onErr);
          found[i] = { faults: [...errs.map((m) => `JavaScript error: ${m}`), ...faults], shot };
        } catch (error) {
          found[i] = { faults: [`Scene preview failed: ${(error as Error).message}`], shot: '' };
        }
      }
    } finally {
      await browser.close().catch(() => undefined);
    }
    return found;
  };
  const judge = async (i: number, shot: string): Promise<string[]> => {
    const b = beats[i];
    try {
      const r = await videoJson<{ verdict: string; fixes: string[] }>({
        model: MODEL,
        system: 'You are the art director signing off one frame of a professional product motion-graphics film. You judge only what is visible, strictly.',
        prompt: `THE SCENE PROMISED — words: ${b.words.replace(/<\/?b>/g, '')}\nData: ${b.data}\nThe change: ${b.change}\nThe scene: ${b.visual}\n\nThe attached image is its FINAL held frame. Judge it:\n- Does it show the promised data and make the point in three seconds?\n- Is it legible and uncluttered — nothing tiny, nothing crowded?\n- Is it balanced — does the content fill the frame sensibly, or is it a small thing floating in emptiness / everything crammed on one side?\n- Anything overlapping, cut off, or amateur (heavy boxes, clutter, random decoration)?
- The page colour, fonts and accent are the brand's and are fixed — never ask for another palette, a dark backdrop or other colours.\nverdict "ok" or "fix"; fixes: concrete, one sentence each (what to enlarge, move, remove, simplify).`,
        parts: [{ image: visionDataUrl(shot, 1400) }],
        schema: { type: 'OBJECT', properties: { verdict: { type: 'STRING' }, fixes: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['verdict', 'fixes'] },
      });
      return r.verdict === 'fix' ? r.fixes : [];
    } catch (error) {
      return [`Visual review failed: ${(error as Error).message}`];
    }
  };

  const review: string[] = [];
  let unresolved: Array<{ i: number; faults: string[]; look: string[] }> = [];
  for (let pass = 0; pass < 5; pass++) {
    say(pass ? 'Looking again' : 'Looking at every scene');
    const seen = await lookAt(keep);
    const verdicts = await Promise.all(keep.map(async (i) => ({ i, faults: seen[i]?.faults || [], look: seen[i]?.shot ? await judge(i, seen[i].shot!) : [] })));
    const toFix = verdicts.filter((v) => v.faults.length || v.look.length);
    unresolved = toFix;
    toFix.forEach((v) => review.push(`## scene ${v.i + 1}, pass ${pass + 1}\n${[...v.faults, ...v.look].map((x) => `- ${x}`).join('\n')}`));
    if (!toFix.length || pass === 4) break;
    say(`Fixing ${toFix.length} scene${toFix.length > 1 ? 's' : ''}`);
    await Promise.all(
      toFix.map(async (v) => {
        const was = designs[v.i];
        await design(v.i, [...v.faults, ...v.look].join('\n')).catch(() => undefined);
        if (broken(designs[v.i])) designs[v.i] = was;
      }),
    );
  }
  if (review.length) fs.writeFileSync(path.join(dir, 'REVIEW.md'), review.join('\n\n'));
  const blocking = unresolved.filter((v) => v.faults.length);
  if (blocking.length) throw new Error(`Video scenes still have layout or runtime faults: ${blocking.map((v) => v.i + 1).join(', ')}. See REVIEW.md.`);

  // ── 4. ASSEMBLE + RENDER ─────────────────────────────────────────────────
  keep.forEach((i) => fs.writeFileSync(path.join(dir, 'compositions', 'frames', `beat-${i}.html`), beatFile(i)));
  fs.writeFileSync(
    path.join(dir, 'scene.json'),
    JSON.stringify(
      {
        id: 'story',
        font: brand.fonts.heading,
        beats: keep.map((i) => beats[i]),
        brand: { name: brand.brandName, domain: crawl.domain, accent: brand.colors.primary, logo: logo ? `site/${logo}` : undefined },
        closing: (written.closing || []).map((c) => ({ lines: (c.lines || []).map((l) => (/\*/.test(l) ? `*${l.replace(/\*/g, '').trim()}` : l)), hold: 2.6, lineGap: 0.9 })),
        mark: { url: crawl.domain, duration: 3.5, ...written.mark },
      },
      null,
      1,
    ),
  );
  const markMod = (await loadMark()) as { buildMark: (d: string) => number };
  const markDur: number = markMod.buildMark(dir);
  let at = 0;
  const clips = keep.map((i) => {
    const start = +at.toFixed(2);
    at += beats[i].duration;
    return { i, start, dur: beats[i].duration };
  });
  const markAt = +(at - 0.1).toFixed(2);
  const total = +(markAt + markDur).toFixed(2);
  fs.writeFileSync(
    path.join(dir, 'index.html'),
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=${W}, height=${H}" />
    <script src="${GSAP}"></script>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      html, body { width:${W}px; height:${H}px; overflow:hidden; background:#000; }
      #root { position:relative; width:${W}px; height:${H}px; overflow:hidden; background:${brand.colors.background || '#ffffff'}; }
      .clip { position:absolute; inset:0; width:100%; height:100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="${W}" data-height="${H}">
${clips.map((c) => `      <div id="scene-beat-${c.i}" class="clip" data-start="${c.start}" data-duration="${c.dur}" data-track-index="${c.i % 2}" data-composition-src="compositions/frames/beat-${c.i}.html" data-composition-id="beat-${c.i}"></div>`).join('\n')}
      <div id="scene-mark" class="clip" data-start="${markAt}" data-duration="${markDur}" data-track-index="2" data-composition-src="compositions/frames/mark.html" data-composition-id="mark"></div>
    </div>
    <script>
      (function () {
        var tl = gsap.timeline({ paused: true });
        tl.fromTo("#scene-mark", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.inOut" }, ${markAt});
        tl.to({}, { duration: ${total} }, 0);
        window.__timelines["main"] = tl;
        tl.seek(0);
      })();
    </script>
  </body>
</html>
`,
  );

  say('Checking the complete HyperFrames film');
  const checked = await run('npx', ['--yes', HF, 'check', '.'], dir, undefined, 5 * 60_000);
  if (checked.code !== 0) throw new Error(`HyperFrames check failed: ${plain(checked.out).slice(-3000)}`);

  onProgress({ stage: 'rendering', percent: 0 });
  let lastPct = -1;
  const render = await run('npx', ['--yes', HF, 'render', '.', '-o', path.join('renders', 'video.mp4'), '--quiet'], dir, (line) => {
    const m = plain(line).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (m && Math.round(+m[1]) !== lastPct) {
      lastPct = Math.round(+m[1]);
      onProgress({ stage: 'rendering', percent: Math.min(100, lastPct) });
    }
  }, 15 * 60_000);
  const file = path.join(dir, 'renders', 'video.mp4');
  if (render.code !== 0 || !fs.existsSync(file)) throw new Error(`Render failed: ${plain(render.out).slice(-600)}`);
  const posterFile = path.join(dir, 'renders', 'poster.jpg');
  const posterClip = clips[Math.min(1, clips.length - 1)];
  await run('ffmpeg', ['-y', '-ss', String(Math.min(posterClip.start + posterClip.dur - 0.5, total - 1)), '-i', file, '-frames:v', '1', '-q:v', '3', posterFile], dir, undefined, 60_000);
  return {
    file,
    poster: fs.existsSync(posterFile) ? posterFile : null,
    summary: written.argument,
    hook: beats[0]?.words.replace(/<\/?b>/g, '') || '',
    throughLine: written.through_line,
    visuals: keep.map((i) => `${beats[i].blueprint}: ${beats[i].change}`),
    duration: total,
  };
}
