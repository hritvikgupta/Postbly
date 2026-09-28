import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../src/types/brand';
import type { CrawlResult } from '../scraper';
import { siteText } from '../pipeline';
import { orJson } from '../openrouter';
import { HF_CLI, fetchFont, run } from './hfWorkspace';

/**
 * A 16:9 product video made of HyperFrames registry scenes, the way generatePost makes a post:
 * the model writes data, never HTML.
 *
 *   1. one call plans the story: six scenes, each a registry scene chosen from the menu, and what it shows
 *   2. six calls in parallel fill each scene's declared fields (its `data-composition-variables`),
 *      checked against the field schema; a scene whose values break it is asked once more
 *   3. code installs the scenes (`hyperframes add`), mounts each with `data-variable-values`, sets the
 *      brand's colours and fonts as the registry's shared tokens (--bg, --fg, --brand …), lints, renders
 *
 * The menu is every registry block/component that is a mountable scene with text/number/option fields,
 * read from HyperFrames' own registry (registry-item.json + the scene file).
 */

const MODEL = process.env.SCENE_VIDEO_MODEL || 'xiaomi/mimo-v2.6-flash';
const REASONING = process.env.SCENE_VIDEO_REASONING || 'low';
const REGISTRY = path.resolve('.data', 'hf-registry');
const SCENES = 6;

type Field = { id: string; type: 'string' | 'number' | 'enum'; description: string; default: unknown; min?: number; max?: number; options?: string[]; maxLength?: number };
type MenuItem = { name: string; kind: 'block' | 'component'; title: string; description: string; tags: string[]; duration: number; fields: Field[] };

// ---------- the menu, from HyperFrames' registry ----------

async function ensureRegistry() {
  if (fs.existsSync(path.join(REGISTRY, 'registry', 'components'))) return;
  fs.rmSync(REGISTRY, { recursive: true, force: true });
  const clone = await run('git', ['clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', 'https://github.com/heygen-com/hyperframes.git', REGISTRY], path.dirname(REGISTRY), 5 * 60_000);
  const sparse = await run('git', ['sparse-checkout', 'set', 'registry'], REGISTRY, 5 * 60_000);
  if (!fs.existsSync(path.join(REGISTRY, 'registry', 'components'))) throw new Error(`could not fetch the HyperFrames registry: ${clone.out}${sparse.out}`.slice(0, 600));
}

let menuCache: MenuItem[] | null = null;
export async function sceneMenu(): Promise<MenuItem[]> {
  if (menuCache) return menuCache;
  await ensureRegistry();
  const out: MenuItem[] = [];
  for (const kind of ['block', 'component'] as const) {
    const root = path.join(REGISTRY, 'registry', `${kind}s`);
    for (const name of fs.readdirSync(root)) {
      const itemFile = path.join(root, name, 'registry-item.json');
      const scene = path.join(root, name, `${name}.html`);
      if (!fs.existsSync(itemFile) || !fs.existsSync(scene)) continue;
      const item = JSON.parse(fs.readFileSync(itemFile, 'utf8'));
      const html = fs.readFileSync(scene, 'utf8');
      const duration = Number(html.match(/data-composition-duration="([\d.]+)"/)?.[1] ?? item.duration ?? 0);
      // a mountable scene: its own composition id, duration and declared fields
      if (!/data-composition-id=/.test(html) || !/data-composition-variables=/.test(html) || duration < 2.5) continue;
      const w = item.dimensions?.width;
      const h = item.dimensions?.height;
      if (kind === 'block' && !(w > h)) continue; // 16:9 video: landscape blocks only (components fill their box)
      if ((item.tags || []).includes('vertical')) continue;
      const vars = (item.variables || []) as Array<Record<string, unknown>>;
      const content = vars.filter((v) => v.role === 'content');
      if (!content.length || content.some((v) => v.type === 'image')) continue; // v1: text, number and option fields only
      out.push({
        name,
        kind,
        title: item.title || name,
        description: item.description || '',
        tags: item.tags || [],
        duration,
        fields: content.map((v) => ({
          id: String(v.id),
          type: v.type as Field['type'],
          description: String(v.description || v.label || ''),
          default: v.default,
          ...(typeof v.min === 'number' ? { min: v.min } : {}),
          ...(typeof v.max === 'number' ? { max: v.max } : {}),
          ...(Array.isArray(v.options) ? { options: (v.options as unknown[]).map((o) => (typeof o === 'object' && o ? String((o as { value?: unknown }).value) : String(o))) } : {}),
          ...(typeof v.maxLength === 'number' ? { maxLength: v.maxLength } : {}),
        })),
      });
    }
  }
  menuCache = out;
  return out;
}

// ---------- 1. the story ----------

type Plan = { title: string; story: string; scenes: Array<{ scene: string; shows: string }> };

const history = (brand: BrandProfile) => path.resolve('.data', 'brands', brand.id, 'scene-videos.json');
const pastVideos = (brand: BrandProfile): Array<{ story: string; scenes: string[] }> => {
  try {
    return JSON.parse(fs.readFileSync(history(brand), 'utf8'));
  } catch {
    return [];
  }
};

function brandFacts(brand: BrandProfile, crawl: CrawlResult) {
  return [
    `Brand: ${brand.brandName} — ${brand.tagline}`,
    `Site: ${brand.url}`,
    `What it is: ${brand.description}`,
    `Audience: ${brand.audience}`,
    `Voice: ${brand.voice}`,
    `Products:\n${(brand.products || []).map((p) => `- ${p.name}: ${p.description}`).join('\n')}`,
    `Value:\n${(brand.valueProps || []).map((v) => `- ${v}`).join('\n')}`,
    `Proof:\n${(brand.proofPoints || []).map((v) => `- ${v}`).join('\n')}`,
    `The site's text:\n${siteText(crawl, 16000)}`,
  ].join('\n\n');
}

async function planStory(brand: BrandProfile, crawl: CrawlResult, ask: string, menu: MenuItem[]): Promise<Plan> {
  const past = pastVideos(brand).slice(-5);
  const list = menu.map((m) => `- ${m.name} (${m.duration}s): ${m.description}`).join('\n');
  const plan = await orJson<Plan>({
    model: MODEL,
    reasoning: REASONING,
    system: `You plan a ${SCENES}-scene animated 16:9 video about a product. Each scene is one ready-made HyperFrames scene from the menu; its text is filled in later from what you write in "shows". The video explains the product end to end to someone who has never seen it: what problem it solves, what it is, how it works, what they get, proof, and how to start. Every fact comes from the brand material; never invent a feature, number, customer or quote.

Choose for each scene the menu scene whose motion best carries what that scene says (a conversation as a chat, a number as a count-up or chart, steps as a flow, parts as a hub or grid, a before/after as a comparison, the close as a logo or CTA lockup). Use ${SCENES} different scenes. When past videos are listed, tell a different story from a different angle and prefer scenes they did not use.`,
    prompt: `The request: ${ask}\n\n${brandFacts(brand, crawl)}\n\n${past.length ? `Past videos (make this one different):\n${past.map((p) => `- ${p.story} [${p.scenes.join(', ')}]`).join('\n')}\n\n` : ''}The menu:\n${list}`,
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'The video in a few words.' },
        story: { type: 'string', description: 'The story the six scenes tell, in one sentence.' },
        scenes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              scene: { type: 'string', enum: menu.map((m) => m.name), description: 'A scene name from the menu.' },
              shows: { type: 'string', description: 'What this scene shows and says, with the exact words and numbers from the brand material.' },
            },
            required: ['scene', 'shows'],
          },
        },
      },
      required: ['title', 'story', 'scenes'],
    },
  });
  const names = new Set(menu.map((m) => m.name));
  // a name written with numbering around it ("1 — chart-story") is the menu name inside it
  for (const s of plan.scenes) if (!names.has(s.scene)) s.scene = [...names].find((n) => s.scene.split(/[^\w-]+/).includes(n)) || s.scene;
  const bad = plan.scenes.filter((s) => !names.has(s.scene)).map((s) => s.scene);
  if (bad.length) throw new Error(`the plan names scenes that are not in the menu: ${bad.join(', ')}`);
  if (plan.scenes.length < 3) throw new Error(`the plan has ${plan.scenes.length} scenes`);
  return plan;
}

// ---------- 2. each scene's fields, in parallel ----------

function checkValues(item: MenuItem, values: Record<string, unknown>): { values: Record<string, unknown>; errors: string[] } {
  const out: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const f of item.fields) {
    const v = values[f.id];
    if (v === undefined || v === null || v === '') continue; // the scene keeps its own default
    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) errors.push(`${f.id} must be a number`);
      else if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) errors.push(`${f.id} must be between ${f.min} and ${f.max}`);
      else out[f.id] = n;
    } else if (f.type === 'enum') {
      if (f.options && !f.options.includes(String(v))) errors.push(`${f.id} must be one of ${f.options.join(', ')}`);
      else out[f.id] = String(v);
    } else {
      const s = String(v);
      const def = typeof f.default === 'string' ? f.default : '';
      // the scene's timing is authored around its default copy: stay near its length
      const limit = f.maxLength ?? (def.length >= 12 ? Math.round(def.length * 1.5) + 10 : undefined);
      if (limit && s.length > limit) errors.push(`${f.id} is ${s.length} characters; keep it under ${limit}`);
      else out[f.id] = s;
    }
  }
  return { values: out, errors };
}

async function fillScene(item: MenuItem, shows: string, brand: BrandProfile, facts: string): Promise<Record<string, unknown>> {
  const fieldList = item.fields
    .map((f) => `- ${f.id} (${f.type}${f.options ? `: ${f.options.join(' | ')}` : ''}${f.min !== undefined ? `, ${f.min}–${f.max}` : ''}): ${f.description} Default: ${JSON.stringify(f.default)}`)
    .join('\n');
  const schema = {
    type: 'object',
    properties: Object.fromEntries(item.fields.map((f) => [f.id, { type: f.type === 'number' ? 'number' : 'string', ...(f.options ? { enum: f.options } : {}), description: f.description }])),
  };
  const ask = (extra: string) =>
    orJson<Record<string, unknown>>({
      model: MODEL,
      reasoning: REASONING,
      system: `You fill the fields of one ready-made HyperFrames scene ("${item.name}": ${item.description}) for ${brand.brandName}'s video. Write each field for what this scene shows, in the field's own format, about as long as its default. Only facts from the brand material.`,
      prompt: `This scene shows: ${shows}\n\nFields:\n${fieldList}\n\n${facts}${extra}`,
      schema,
    });
  let raw = await ask('');
  let checked = checkValues(item, raw);
  if (checked.errors.length) {
    raw = await ask(`\n\nYour last values broke the fields' rules: ${checked.errors.join('; ')}. Fix them.`);
    checked = checkValues(item, raw);
  }
  return checked.values;
}

// ---------- 3. the project ----------

function tokens(brand: BrandProfile, fonts: { display: string; body: string }) {
  const c = brand.colors;
  return `:root {
        --bg: ${c.background}; --fg: ${c.text}; --brand: ${c.primary}; --accent: ${c.accent}; --accent-2: ${c.secondary};
        --surface: color-mix(in srgb, var(--fg) 4%, var(--bg)); --muted: color-mix(in srgb, var(--fg) 58%, var(--bg)); --border: color-mix(in srgb, var(--fg) 14%, var(--bg));
        --radius: 16px; --font-display: "${fonts.display}", ui-sans-serif, system-ui, sans-serif; --font-body: "${fonts.body}", ui-sans-serif, system-ui, sans-serif; --font-mono: ui-monospace, "SF Mono", Menlo, monospace;
      }`;
}

export async function makeSceneVideo(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  ask: string;
  onProgress?: (label: string) => void;
}): Promise<{ dir: string; file: string; plan: Plan; timings: Record<string, number> }> {
  const { brand, crawl, ask } = args;
  const say = args.onProgress || (() => {});
  const timings: Record<string, number> = {};
  const t = (k: string, t0: number) => (timings[k] = Math.round((Date.now() - t0) / 100) / 10);
  const dir = path.resolve('.data', 'videos', brand.id, `scene-${Date.now()}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });

  // the project is set up while the story is written
  let t0 = Date.now();
  const init = run('npx', ['--yes', HF_CLI, 'init', dir, '--non-interactive', '--example=blank'], path.dirname(dir), 5 * 60_000);
  const menu = await sceneMenu();
  say('Writing the story');
  const plan = await planStory(brand, crawl, ask, menu);
  t('story', t0);

  say('Filling the scenes');
  t0 = Date.now();
  const facts = brandFacts(brand, crawl);
  const byName = new Map(menu.map((m) => [m.name, m]));
  const scenes = await Promise.all(plan.scenes.slice(0, SCENES).map(async (s) => ({ item: byName.get(s.scene)!, shows: s.shows, values: await fillScene(byName.get(s.scene)!, s.shows, brand, facts) })));
  t('fields', t0);

  t0 = Date.now();
  const initDone = await init;
  if (!fs.existsSync(path.join(dir, 'hyperframes.json'))) throw new Error(`hyperframes init failed: ${initDone.out.slice(-400)}`);
  say('Installing the scenes');
  for (const name of [...new Set(scenes.map((s) => s.item.name))]) {
    const r = await run('npx', ['--yes', HF_CLI, 'add', name, '--json', '--no-clipboard'], dir, 3 * 60_000);
    if (r.code !== 0) throw new Error(`hyperframes add ${name} failed: ${r.out.slice(-400)}`);
  }
  // the brand's fonts
  const fontDir = path.join(dir, 'assets', 'fonts');
  fs.mkdirSync(fontDir, { recursive: true });
  const families = [...new Set([brand.fonts.heading, brand.fonts.body].filter(Boolean))];
  const faces: string[] = [];
  for (const f of families) {
    const weights = await fetchFont(f, [400, 500, 600, 700], fontDir);
    for (const w of weights) faces.push(`@font-face { font-family: "${f}"; font-weight: ${w}; font-display: block; src: url("assets/fonts/${f.replace(/[^A-Za-z0-9]/g, '')}-${w}.woff2") format("woff2"); }`);
  }
  t('install', t0);

  // the index: scenes one after another, each fading in over the last
  const FADE = 0.5;
  let at = 0;
  const clips = scenes.map((s, i) => {
    const start = Math.max(0, at - (i ? FADE : 0));
    at = start + s.item.duration;
    const src = `compositions/${s.item.kind === 'block' ? '' : 'components/'}${s.item.name}.html`;
    const values = JSON.stringify(s.values).replace(/'/g, '&#39;');
    return {
      start,
      html: `      <div id="scene-${i + 1}" class="clip scene" data-composition-id="${s.item.name}" data-composition-src="${src}" data-variable-values='${values}' data-start="${start.toFixed(2)}" data-duration="${s.item.duration}" data-track-index="${i % 2}"></div>`,
    };
  });
  const total = Math.ceil(at * 100) / 100;
  fs.writeFileSync(
    path.join(dir, 'index.html'),
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      ${faces.join('\n      ')}
      ${tokens(brand, { display: brand.fonts.heading, body: brand.fonts.body })}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: var(--bg); font-family: var(--font-body); color: var(--fg); }
      #root { width: 100%; height: 100%; position: relative; background: var(--bg); }
      .scene { position: absolute; inset: 0; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080">
${clips.map((c) => c.html).join('\n')}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
${clips
  .slice(1)
  .map((c, i) => `      tl.fromTo("#scene-${i + 2}", { opacity: 0 }, { opacity: 1, duration: ${FADE}, ease: "power2.out" }, ${c.start.toFixed(2)});`)
  .join('\n')}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`,
  );

  say('Checking and rendering');
  t0 = Date.now();
  const lint = await run('npx', ['--yes', HF_CLI, 'lint'], dir, 5 * 60_000);
  fs.writeFileSync(path.join(dir, 'lint.txt'), lint.out);
  const file = path.join(dir, 'renders', 'video.mp4');
  const render = await run('npx', ['--yes', HF_CLI, 'render', '--quality', 'high', '--output', 'renders/video.mp4'], dir, 20 * 60_000);
  if (!fs.existsSync(file)) throw new Error(`render failed: ${render.out.slice(-600)}`);
  t('render', t0);

  fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify({ plan, scenes: scenes.map((s) => ({ scene: s.item.name, shows: s.shows, values: s.values })), timings }, null, 2));
  const past = pastVideos(brand);
  past.push({ story: plan.story, scenes: scenes.map((s) => s.item.name) });
  fs.mkdirSync(path.dirname(history(brand)), { recursive: true });
  fs.writeFileSync(history(brand), JSON.stringify(past.slice(-20), null, 2));
  return { dir, file, plan, timings };
}
