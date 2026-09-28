import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { streamText, stepCountIs, tool, type ModelMessage } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { z } from 'zod';
import { BrandProfile } from '../../src/types/brand';
import { CrawlResult } from '../scraper';
import { launchBrowser } from '../platforms';
import { searchSite } from '../plannerAgent';
import crypto from 'crypto';

// the video agent's model (the post pipeline keeps its own)
export const VIDEO_MODEL = process.env.VIDEO_MODEL || 'deepseek/deepseek-v4-flash-vision-exp:nitro';
import { getScreen } from '../db';
import { toScreen } from '../screens';
import { pathToFileURL } from 'url';

// The engine is plain ESM beside the skills. It is loaded fresh on every build,
// so a fix to it reaches the next build without restarting the server.
async function loadEngine() {
  const url = pathToFileURL(path.join(SKILL_DIR, 'engine', 'replica-scene.mjs')).href;
  return import(`${url}?v=${fs.statSync(new URL(url)).mtimeMs}`);
}

/**
 * The video agent.
 *
 * It makes a 16:9 product video of the brand's website the way the Redline and
 * Stax videos were made, and it does all of it: it reads the method in
 * server/skills/video (the guides, the method notes, the finished reference
 * projects, the engines, the HyperFrames skills), captures the pages its story
 * needs, writes STORYBOARD.md and scene.json, builds, checks, looks at frames
 * of its own film, fixes what is wrong, writes VOICEOVER.md and renders the MP4.
 */

export const SKILL_DIR = path.join(process.cwd(), 'server', 'skills', 'video');
const HF = 'hyperframes@0.8.41';
const MAX_STEPS = 160; // rebuilding every screen and comparing it takes many steps
const MAX_READ = 24000;

export type VideoProgress =
  | { stage: 'working'; label: string }
  | { stage: 'rendering'; percent: number }
  | { stage: 'done'; file: string; poster: string | null };

function run(cmd: string, args: string[], cwd: string, onLine?: (line: string) => void, timeoutMs = 15 * 60_000): Promise<{ code: number; out: string }> {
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
const tail = (s: string, n = 6000) => (s.length > n ? `…${s.slice(-n)}` : s);

// a path the agent names, held inside its folder
function inside(root: string, rel: string): string {
  const p = path.resolve(root, rel);
  if (p !== root && !p.startsWith(root + path.sep)) throw new Error(`"${rel}" is outside ${path.basename(root)}`);
  return p;
}

const SYSTEM = (brand: BrandProfile, domain: string) => `You make the 16:9 product video for ${brand.brandName} (${domain}), start to finish, with your tools. Nobody finishes it after you: the video exists when render has written the MP4.

Your method is in the skill folder. Start with read_skill("SKILL.md") and do what it says, in its order: read the four must-read files it names (not the whole folder — look other files up only for a specific question); look at every approved screen (view_screen); decide the argument in one line and the through-line; write replica/DEMO-DATA.md, the fictional demo account the film is shot on; rebuild the product as HTML — the UI exactly as the screenshots, the data from the demo account — and compare_replica each screen until it is the same screen; write STORYBOARD.md in the reference form; then build the film SCENE BY SCENE: the opening beat, preview_beat(0), judge and fix; then for each step, ASSESS FIRST with view_replica (what exactly is clicked, what it reveals and where, where the camera must go), add that one step, preview_beat(n), judge it like a viewer and fix it before writing the next; add the closing and the mark; check; write VOICEOVER.md; render. The render is refused until every beat has been previewed as it stands.

Be professional: a click lands on the exact element you chose after looking at it; the result it produces is filled with the demo data; the camera makes the one move the moment needs.

The film is a WALKTHROUGH (method/10-walkthrough.md): on every screen the complete view, then zoom in on what is about to be clicked, click, the result FILLS WITH DATA while the camera is in, zoom out to the complete view of that result, then zoom in on the part that matters. Every click produces data — a button, tab, filter, search or row always leads to a filled result, even when the screenshot showed that screen empty: build the after-state in the replica from the product's own components and the demo account, and reveal it with fill/count at the click.

The camera moves only when it must: if the next thing is already in frame, light it in place (frameAfter "stay" + dim); if it is further down the same screen, scroll the list; if it is where the click's result lands, go straight there in one move (frameAfter); pull out to the complete view only when the whole screen changed. Never zoom out just to zoom back in.

The ending is a scene: closing text beats that state the payoff and answer the opening, then the brand mark.

Converting the screenshots to HTML and zooming into them is NOT the film. The film is the product in the state the story needs — the demo account's rows with the through-line row seeded in it, the camera narrowing onto that one thing screen by screen, the states the product really changes (a filter that filters, a row that takes the highlight, a status that ticks, a figure that changes) — exactly as the reference films were made. Every click is on a real element of the replica (its id) and opens the screen that element opens in the product.

Rules that are not negotiable (they come from the guide, and the user has corrected every one of them):
- A story, not a tour: a problem posed in text, then the site answering that exact question, narrowing onto one thing.
- One camera move per page. Every click is leaned into. Pages change only by a click on a real link of the page you are on.
- Captions above the stage, one short line, product font, one accent phrase. Never below the stage.
- Two kinds of content, never confused. CLAIMS ABOUT THE BRAND (text beats, captions, the mark) are true: from the site (search_site) or the screens — never an invented customer, benchmark or testimonial. THE DEMO ACCOUNT INSIDE THE PRODUCT (rows, names, counts, findings, messages, charts) is made up by you, for the story, in replica/DEMO-DATA.md — exactly as the Redline and Stax films were shot on a fictional sample account. Inventing it is the job, not a violation.
- Never film an empty state. A screenshot showing "0", "No results", "Nothing matches" or an empty chart is the SHAPE of the screen: you render it loaded and populated with the demo account, using the product's own components (its rows, chips, chart, table) as the screenshots show them.
- Verify in frames before you render.

Work quietly: no messages to the user until the end. At the end, write two or three plain sentences: what the video shows and how long it is.`;

export async function runVideoAgent(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  brief: string;
  /** the approved product screens (ids in the screens table) the film is shot on */
  screens?: string[];
  dir: string;
  onProgress: (p: VideoProgress) => void;
}): Promise<{ file: string; poster: string | null; summary: string; duration: number | null }> {
  const { brand, crawl, dir, onProgress } = args;
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY not configured');
  const model = createOpenRouter({ apiKey: key })(VIDEO_MODEL);

  fs.mkdirSync(path.join(dir, 'site'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: path.basename(dir), name: `${brand.brandName} — product video` }, null, 1));
  fs.writeFileSync(
    path.join(dir, 'hyperframes.json'),
    JSON.stringify({ $schema: 'https://hyperframes.heygen.com/schema/hyperframes.json', paths: { blocks: 'compositions', assets: 'assets' }, media: { autoProxy: true } }, null, 1)
  );
  // the brand's logo, for the end card
  if (brand.logoUrl?.startsWith('data:image/')) {
    const [head, b64] = brand.logoUrl.split(',', 2);
    const ext = head.includes('jpeg') ? 'jpg' : head.includes('webp') ? 'webp' : 'png';
    fs.writeFileSync(path.join(dir, 'site', `logo.${ext}`), Buffer.from(b64, 'base64'));
  }

  const say = (label: string) => onProgress({ stage: 'working', label });
  let rendered: string | null = null;
  let total: number | null = null;
  let posterAt = 6;
  // which beats have been looked at, as they now stand (a changed beat must be looked at again)
  const previewed: Record<number, string> = {};
  const replicaStamp = () => {
    const d = path.join(dir, 'replica');
    if (!fs.existsSync(d)) return '';
    const files = [path.join(d, 'replica.css'), ...(fs.existsSync(path.join(d, 'pages')) ? fs.readdirSync(path.join(d, 'pages')).map((f) => path.join(d, 'pages', f)) : [])];
    return files.filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('');
  };
  const beatHash = (spec: Record<string, unknown>, beat: number) => {
    const part = beat === 0 ? { o: spec.opening, a: spec.open, c: spec.openCap, z: spec.openZoom, r: spec.restOn } : (spec.steps as unknown[])[beat - 1];
    return crypto.createHash('sha1').update(JSON.stringify(part) + replicaStamp()).digest('hex');
  };
  // the method's order: what must exist before the film is built
  const missing = () =>
    ['STORYBOARD.md', 'replica/DEMO-DATA.md', 'replica/replica.css', 'scene.json'].filter((f) => !fs.existsSync(path.join(dir, f)));

  // the approved screens, each with the key its replica page is written under
  const screenList = () => {
    const used = new Set<string>();
    return (args.screens || [])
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
  };
  // 1500 wide, as tall as the screenshots are at that width (Redline's stage is 1500 × 1000)
  const stageFor = (list: Array<{ width: number; height: number }>) => {
    const ratio = list.length ? list.reduce((a, s) => a + s.height / s.width, 0) / list.length : 2 / 3;
    return { w: 1500, h: Math.max(760, Math.min(1000, Math.round(1500 * ratio))) };
  };

  const tools = {
    read_skill: tool({
      description: 'Read a file from the video skill folder (paths relative to it, e.g. "SKILL.md", "guides/REDLINE-VIDEO-GUIDE.md", "reference/redline-sessions/build-scene.mjs"). Long files come in parts: pass offset to continue.',
      inputSchema: z.object({ path: z.string(), offset: z.number().int().min(0).default(0) }),
      execute: async ({ path: rel, offset }) => {
        say(`Reading ${rel}`);
        const p = inside(SKILL_DIR, rel);
        if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) return { error: `No file "${rel}". Use list_skill_files.` };
        const text = fs.readFileSync(p, 'utf8');
        const part = text.slice(offset, offset + MAX_READ);
        return { path: rel, text: part, next: offset + MAX_READ < text.length ? offset + MAX_READ : null, length: text.length };
      },
    }),
    list_skill_files: tool({
      description: 'List files in a folder of the video skill folder ("" for the top).',
      inputSchema: z.object({ dir: z.string().default('') }),
      execute: async ({ dir: rel }) => {
        const p = inside(SKILL_DIR, rel || '.');
        if (!fs.existsSync(p)) return { error: `No folder "${rel}".` };
        return fs.readdirSync(p, { withFileTypes: true }).map((d) => (d.isDirectory() ? `${d.name}/` : d.name));
      },
    }),
    brand_facts: tool({
      description: "The brand: what it is, who it is for, its voice, products, value props, proof points, colours, fonts, and the site's pages.",
      inputSchema: z.object({}),
      execute: async () => ({
        name: brand.brandName,
        tagline: brand.tagline,
        what_it_is: brand.description,
        audience: brand.audience,
        voice: brand.voice,
        products: brand.products,
        value_props: brand.valueProps,
        proof_points: brand.proofPoints || [],
        colors: brand.colors,
        fonts: brand.fonts,
        logo_file: fs.readdirSync(path.join(dir, 'site')).find((f) => f.startsWith('logo.')) ? `site/${fs.readdirSync(path.join(dir, 'site')).find((f) => f.startsWith('logo.'))}` : null,
        domain: crawl.domain,
        pages: crawl.pages.map((p) => ({ url: p.url, title: p.title })),
      }),
    }),
    search_site: tool({
      description: "Passages from the brand's site that match a query, with the page each came from.",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        say(`Searching the site: ${query.slice(0, 50)}`);
        return searchSite(crawl, query);
      },
    }),
    product_screens: tool({
      description:
        "The product screens the user uploaded and approved for this video — the product the film is about — with the key to use for each replica page, the size of each screenshot, and the stage size to build the replicas at.",
      inputSchema: z.object({}),
      execute: async () => {
        const list = screenList();
        if (!list.length) return { error: 'The user approved no product screens for this video.' };
        return { stage: stageFor(list), screens: list.map((s) => ({ key: s.key, id: s.id, label: s.label, width: s.width, height: s.height, elements: s.targets.length })) };
      },
    }),
    view_screen: tool({
      description:
        'Look at one approved product screenshot at full detail — the SOURCE you transcribe the replica from — with the text, kind and box of every element found on it. part 0 is the whole screen; parts 1–4 are its quarters (top-left, top-right, bottom-left, bottom-right) enlarged, for reading small text.',
      inputSchema: z.object({ key: z.string(), part: z.number().int().min(0).max(4).default(0) }),
      execute: async ({ key, part }) => {
        const sc = screenList().find((s) => s.key === key);
        if (!sc) return { error: `No approved screen "${key}". product_screens lists them.` };
        const src = path.resolve(sc.file);
        const out = path.join(dir, 'screens', `${key}-${part}.jpg`);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        const crop = part === 0 ? null : { x: part % 2 === 0 ? Math.floor(sc.width / 2) : 0, y: part > 2 ? Math.floor(sc.height / 2) : 0 };
        const vf = crop ? `crop=${Math.ceil(sc.width / 2)}:${Math.ceil(sc.height / 2)}:${crop.x}:${crop.y},scale=1600:-2` : 'scale=1600:-2';
        await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vf', vf, '-q:v', '3', out], dir, undefined, 60_000);
        if (!fs.existsSync(out)) return { error: `Could not read the screenshot for "${key}".` };
        return {
          key,
          part,
          size: [sc.width, sc.height],
          image: fs.readFileSync(out).toString('base64'),
          elements: part === 0 ? sc.targets.map((t) => `${t.kind} "${t.text}" at [${t.x},${t.y},${t.w},${t.h}]`) : undefined,
        };
      },
      toModelOutput: (opts: { output: unknown }) => {
        const o = opts.output as { key?: string; part?: number; size?: number[]; image?: string; elements?: string[]; error?: string };
        return o.image
          ? {
              type: 'content',
              value: [
                { type: 'text', text: `Screen "${o.key}" (${o.size?.join('x')}px)${o.part ? `, part ${o.part}` : ''}.${o.elements ? `\nElements found on it:\n${o.elements.join('\n')}` : ''}` },
                { type: 'file', mediaType: 'image/jpeg', data: { type: 'data', data: o.image } },
              ],
            }
          : { type: 'json', value: o };
      },
    }),
    compare_replica: tool({
      description:
        'Render your replica page (replica/replica.css + replica/pages/<key>.html) at the stage size and show it beside the screenshot it copies, left the screenshot, right your replica. Fix what differs and compare again until they are the same screen.',
      inputSchema: z.object({ key: z.string() }),
      execute: async ({ key }) => {
        const sc = screenList().find((s) => s.key === key);
        const pageFile = path.join(dir, 'replica', 'pages', `${key}.html`);
        if (!fs.existsSync(pageFile)) return { error: `No replica/pages/${key}.html yet.` };
        if (!fs.existsSync(path.join(dir, 'replica', 'replica.css'))) return { error: 'Write replica/replica.css first — a comparison without the shared styles says nothing.' };
        const stage = stageFor(screenList());
        const css = fs.existsSync(path.join(dir, 'replica', 'replica.css')) ? fs.readFileSync(path.join(dir, 'replica', 'replica.css'), 'utf8') : '';
        const browser = await launchBrowser();
        try {
          const tab = await browser.newPage();
          await tab.setViewport({ width: stage.w, height: stage.h, deviceScaleFactor: 1 });
          await tab.setContent(
            `<!doctype html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:${stage.w}px;height:${stage.h}px;overflow:hidden;background:#fff}.screen{position:absolute;inset:0;overflow:hidden}${css}</style></head><body>${fs.readFileSync(pageFile, 'utf8')}</body></html>`,
            { waitUntil: 'load', timeout: 30000 }
          );
          await new Promise((r) => setTimeout(r, 400));
          const mine = path.join(dir, 'screens', `${key}-replica.png`);
          fs.mkdirSync(path.dirname(mine), { recursive: true });
          await tab.screenshot({ path: mine as `${string}.png` });
          const side = path.join(dir, 'screens', `${key}-compare.jpg`);
          const orig = sc ? path.resolve(sc.file) : mine;
          await run(
            'ffmpeg',
            ['-v', 'error', '-y', '-i', orig, '-i', mine, '-filter_complex', `[0]scale=${stage.w}:${stage.h}:force_original_aspect_ratio=decrease,pad=${stage.w}:${stage.h}:0:0:white[a];[1]scale=${stage.w}:${stage.h}[b];[a][b]hstack,scale=2400:-2`, '-q:v', '3', side],
            dir,
            undefined,
            60_000
          );
          if (!fs.existsSync(side)) return { error: 'Could not render the comparison.' };
          return { key, image: fs.readFileSync(side).toString('base64') };
        } finally {
          await browser.close();
        }
      },
      toModelOutput: (opts: { output: unknown }) => {
        const o = opts.output as { key?: string; image?: string; error?: string };
        return o.image
          ? { type: 'content', value: [{ type: 'text', text: `Left: the screenshot. Right: your replica of "${o.key}". The UI must match; the data differs by design (it is the demo account).` }, { type: 'file', mediaType: 'image/jpeg', data: { type: 'data', data: o.image } }] }
          : { type: 'json', value: o };
      },
    }),
    view_replica: tool({
      description:
        'ASSESS BEFORE YOU CLICK: render your replica page with every element that has an id boxed and numbered, and list them (number, #id, what it says). Use it to decide what to click, what the click reveals, and what to frame — before writing a step.',
      inputSchema: z.object({ key: z.string() }),
      execute: async ({ key }) => {
        const pageFile = path.join(dir, 'replica', 'pages', `${key}.html`);
        if (!fs.existsSync(pageFile)) return { error: `No replica/pages/${key}.html yet.` };
        const stage = stageFor(screenList());
        const css = fs.existsSync(path.join(dir, 'replica', 'replica.css')) ? fs.readFileSync(path.join(dir, 'replica', 'replica.css'), 'utf8') : '';
        const browser = await launchBrowser();
        try {
          const tab = await browser.newPage();
          await tab.setViewport({ width: stage.w, height: stage.h });
          await tab.setContent(`<!doctype html><html><head><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:${stage.w}px;height:${stage.h}px;overflow:hidden;background:#fff}.screen{position:absolute;inset:0;overflow:hidden}${css}</style></head><body>${fs.readFileSync(pageFile, 'utf8')}</body></html>`, { waitUntil: 'load' });
          await new Promise((r) => setTimeout(r, 300));
          const list = (await tab.evaluate(`(() => {
            const out = [];
            document.querySelectorAll('[id]').forEach((el) => {
              const r = el.getBoundingClientRect();
              if (r.width < 4 || r.height < 4) return;
              out.push({ id: el.id, text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60), x: r.left, y: r.top, w: r.width, h: r.height });
            });
            out.forEach((o, i) => {
              const b = document.createElement('div');
              b.style.cssText = 'position:fixed;left:' + o.x + 'px;top:' + o.y + 'px;width:' + o.w + 'px;height:' + o.h + 'px;outline:2px solid #ff2d55;z-index:99999;pointer-events:none';
              const n = document.createElement('b');
              n.textContent = i + 1;
              n.style.cssText = 'position:absolute;left:-2px;top:-16px;background:#ff2d55;color:#fff;font:600 11px system-ui;padding:0 3px;border-radius:3px';
              b.appendChild(n); document.body.appendChild(b);
            });
            return out;
          })()`)) as Array<{ id: string; text: string }>;
          const shot = (await tab.screenshot({ type: 'jpeg', quality: 80 })) as Buffer;
          return { key, image: Buffer.from(shot).toString('base64'), elements: list.map((e, i) => `${i + 1}. #${e.id} "${e.text}"`) };
        } finally {
          await browser.close();
        }
      },
      toModelOutput: (opts: { output: unknown }) => {
        const o = opts.output as { key?: string; image?: string; elements?: string[] };
        return o.image
          ? { type: 'content', value: [{ type: 'text', text: `Replica "${o.key}" — elements with ids:\n${(o.elements || []).join('\n')}` }, { type: 'file', mediaType: 'image/jpeg', data: { type: 'data', data: o.image } }] }
          : { type: 'json', value: o };
      },
    }),
    preview_beat: tool({
      description:
        'SCENE BY SCENE: build the film as scene.json stands and look at ONE beat — 0 is the opening text and the product arriving (with openZoom), 1..n are the steps. Returns the frames that matter in that beat (the lean, the press, the result filling, the move after, the zoom hold) and the beat timings. Judge the beat like a viewer; fix it until it is right, then write the next step and preview that. The final render needs every beat previewed as it now stands.',
      inputSchema: z.object({ beat: z.number().int().min(0) }),
      execute: async ({ beat }) => {
        const need = missing();
        if (need.length) return { error: `Write ${need.join(', ')} first (the method's order).` };
        say(`Previewing beat ${beat}`);
        let built;
        try {
          const { buildProject } = await loadEngine();
          built = await buildProject(dir);
        } catch (e) {
          return { error: (e as Error).message };
        }
        const T = built.T;
        total = built.total;
        const spec = JSON.parse(fs.readFileSync(path.join(dir, 'scene.json'), 'utf8'));
        let at: number[];
        if (beat === 0) {
          const b = T.beats.map((x: { inAt: number; out: number }) => +(x.out - 0.3).toFixed(2));
          at = [...b, T.consoleIn + 1.6, ...(T.openZoomIn != null ? [T.openZoomIn + 1.6] : []), (T.steps[0]?.lean ?? T.end) - 0.2];
        } else {
          const st = T.steps[beat - 1];
          if (!st) return { error: `There is no step ${beat}; scene.json has ${T.steps.length}.` };
          at = [st.lean + 0.9, st.press + 0.05, st.out + 1.0, st.read + 1.4, ...(st.zoomIn != null ? [st.zoomIn + 1.5] : []), st.end - 0.2];
        }
        at = [...new Set(at.map((t) => +Math.max(0, Math.min(total! - 0.05, t)).toFixed(2)))].slice(0, 8);
        const outDir = path.join(dir, 'snapshots');
        fs.rmSync(outDir, { recursive: true, force: true });
        await run('npx', ['--yes', HF, 'snapshot', '.', '--at', at.join(','), '--no-end', '-o', 'snapshots'], dir, undefined, 5 * 60_000);
        const files = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort() : [];
        const frames = [];
        for (const f of files) {
          const small = path.join(outDir, `${f}.jpg`);
          await run('sips', ['-Z', '1100', '-s', 'format', 'jpeg', path.join(outDir, f), '--out', small], dir, undefined, 60_000);
          frames.push({ name: f, image: fs.readFileSync(small).toString('base64'), jpeg: true });
        }
        if (!frames.length) return { error: 'The snapshot produced no frames.' };
        previewed[beat] = beatHash(spec, beat);
        return { frames, beat, at };
      },
      toModelOutput: (opts: { output: unknown }) => {
        const o = opts.output as { frames?: Array<{ name: string; image: string }>; beat?: number; error?: string };
        return o.frames
          ? { type: 'content', value: [{ type: 'text' as const, text: `Beat ${o.beat}. Judge it: is the click on the right thing, does the result fill with data, does the camera move only when it must, is the caption right?` }, ...o.frames.flatMap((f) => [{ type: 'text' as const, text: f.name }, { type: 'file' as const, mediaType: 'image/jpeg', data: { type: 'data' as const, data: f.image } }])] }
          : { type: 'json', value: o };
      },
    }),
    write_file: tool({
      description: 'Write a file in the video project: replica/replica.css, replica/pages/<key>.html, STORYBOARD.md, scene.json, VOICEOVER.md, or notes. Overwrites.',
      inputSchema: z.object({ path: z.string(), content: z.string() }),
      execute: async ({ path: rel, content }) => {
        const replica = /^replica\/(replica\.css|pages\/[a-z0-9-]+\.html)$/.test(rel);
        if (!replica && (!/\.(md|json)$/.test(rel) || /^(screens|compositions|renders)\//.test(rel) || /^(meta|hyperframes)\.json$/.test(rel)))
          return { error: 'Only the files you author: replica/replica.css, replica/pages/<key>.html, STORYBOARD.md, scene.json, VOICEOVER.md, notes.' };
        if (rel.endsWith('.json')) {
          try {
            JSON.parse(content);
          } catch (e) {
            return { error: `Not valid JSON: ${(e as Error).message}` };
          }
        }
        say(`Writing ${rel}`);
        const p = inside(dir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, content);
        return { ok: true, path: rel, bytes: content.length };
      },
    }),
    read_file: tool({
      description: 'Read a file in the video project (what you wrote, site/site.json, or a built composition).',
      inputSchema: z.object({ path: z.string(), offset: z.number().int().min(0).default(0) }),
      execute: async ({ path: rel, offset }) => {
        const p = inside(dir, rel);
        if (!fs.existsSync(p)) return { error: `No file "${rel}".` };
        const text = fs.readFileSync(p, 'utf8');
        return { text: text.slice(offset, offset + MAX_READ), next: offset + MAX_READ < text.length ? offset + MAX_READ : null };
      },
    }),
    build: tool({
      description: 'Build the video from scene.json and the replica pages with the product engine (engine/replica-scene.mjs): the product scene, the end mark and the root index.html. Returns the timing of every beat, or the error.',
      inputSchema: z.object({}),
      execute: async () => {
        say('Building the scene');
        try {
          const { buildProject } = await loadEngine();
          const built = await buildProject(dir);
          const T = built.T;
          total = built.total;
          posterAt = +(T.consoleIn + 2.2).toFixed(2);
          return {
            ok: true,
            total_seconds: total,
            text_beats: T.beats.map((b: { inAt: number; out: number }) => [b.inAt, b.out]),
            site_arrives: T.consoleIn,
            open_zoom: T.openZoomIn != null ? [T.openZoomIn, T.openZoomOut] : null,
            steps_note: 'every selector the steps name must exist in the replica pages — check the frames',
            steps: T.steps.map((s: Record<string, number | null>, i: number) => ({ step: i + 1, lean: s.lean, press: s.press, zoom_in: s.zoomIn, zoom_out: s.zoomOut, end: s.end })),
            mark_at: +(T.end - 0.5).toFixed(2),
          };
        } catch (e) {
          return { error: (e as Error).message };
        }
      },
    }),
    check: tool({
      description: 'Run the HyperFrames check (lint, runtime, layout, motion, contrast) on the built project.',
      inputSchema: z.object({}),
      execute: async () => {
        say('Checking the composition');
        const r = await run('npx', ['--yes', HF, 'check', '.'], dir, undefined, 5 * 60_000);
        return { exit: r.code, report: tail(plain(r.out)) };
      },
    }),
    snapshot: tool({
      description: 'Render frames of the built video at the given seconds and look at them.',
      inputSchema: z.object({ at: z.array(z.number().min(0)).min(1).max(8) }),
      execute: async ({ at }) => {
        say(`Looking at frames ${at.map((t) => `${t}s`).join(', ')}`);
        const outDir = path.join(dir, 'snapshots');
        fs.rmSync(outDir, { recursive: true, force: true });
        const r = await run('npx', ['--yes', HF, 'snapshot', '.', '--at', at.join(','), '--no-end', '-o', 'snapshots'], dir, undefined, 5 * 60_000);
        const files = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => f.endsWith('.png')).sort() : [];
        if (!files.length) return { error: tail(plain(r.out), 3000) };
        const frames = [];
        for (const f of files) {
          const small = path.join(outDir, `${f}.jpg`);
          await run('sips', ['-Z', '960', '-s', 'format', 'jpeg', path.join(outDir, f), '--out', small], dir, undefined, 60_000);
          frames.push({ name: f, image: fs.readFileSync(fs.existsSync(small) ? small : path.join(outDir, f)).toString('base64'), jpeg: fs.existsSync(small) });
        }
        return { frames };
      },
      toModelOutput: (opts: { output: unknown }) => {
        const output = opts.output as { frames?: Array<{ name: string; image: string; jpeg: boolean }>; error?: string };
        return output.frames
          ? {
              type: 'content',
              value: output.frames.flatMap((f) => [
                { type: 'text' as const, text: f.name },
                { type: 'file' as const, mediaType: f.jpeg ? 'image/jpeg' : 'image/png', data: { type: 'data' as const, data: f.image } },
              ]),
            }
          : { type: 'json', value: output };
      },
    }),
    render: tool({
      description: 'Render the finished video to MP4. Only after the frames look right.',
      inputSchema: z.object({}),
      execute: async () => {
        const need = missing();
        if (need.length) return { error: `Write ${need.join(', ')} first.` };
        const spec = JSON.parse(fs.readFileSync(path.join(dir, 'scene.json'), 'utf8'));
        const steps = (spec.steps || []) as Array<{ click?: string; mutate?: Array<{ act?: string; on?: string }> }>;
        const unseen = [0, ...steps.map((_, i) => i + 1)].filter((b) => previewed[b] !== beatHash(spec, b));
        if (unseen.length) return { error: `Preview every beat as it now stands before rendering — not yet seen: beat ${unseen.join(', ')} (preview_beat).` };
        if (!steps.some((st) => st.click && !/-nav-/.test(st.click)))
          return { error: 'Every click is on the navigation — that is a tour. The story drills into the product: at least one click is on something inside a screen (a row, a button, a tab, a filter).' };
        if (!steps.some((st) => (st.mutate || []).some((m) => ['fill', 'count', 'show', 'text', 'html'].includes(m.act || ''))))
          return { error: 'No click produces data. In a walkthrough at least one click fills the product (fill, count, show, text) — method/10.' };
        onProgress({ stage: 'rendering', percent: 0 });
        const out = path.join('renders', 'video.mp4');
        let last = -1;
        const r = await run('npx', ['--yes', HF, 'render', '.', '-o', out, '--quiet'], dir, (line) => {
          const m = plain(line).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
          if (m) {
            const pct = Math.min(100, Math.round(+m[1]));
            if (pct !== last) {
              last = pct;
              onProgress({ stage: 'rendering', percent: pct });
            }
          }
        });
        const file = path.join(dir, out);
        if (r.code !== 0 || !fs.existsSync(file)) return { error: tail(plain(r.out), 4000) };
        rendered = file;
        return { ok: true, file: out, size_mb: +(fs.statSync(file).size / 1e6).toFixed(1) };
      },
    }),
  };

  const messages: ModelMessage[] = [{ role: 'user', content: `Make the video.\n\nBRIEF: ${args.brief}` }];
  const result = streamText({ model, system: SYSTEM(brand, crawl.domain), messages, tools, stopWhen: stepCountIs(MAX_STEPS) });
  let summary = '';
  for await (const part of result.fullStream) {
    const p = part as Record<string, unknown>;
    if (p.type === 'text-delta') summary += String(p.text ?? '');
    else if (p.type === 'error') throw new Error(String((p as { error?: unknown }).error ?? 'video agent error'));
  }
  if (!rendered) throw new Error(`The video agent stopped before rendering.${summary.trim() ? ` It said: ${summary.trim().slice(0, 400)}` : ''}`);

  // a poster for the card: the frame where the site has arrived
  let poster: string | null = null;
  const posterFile = path.join(dir, 'renders', 'poster.jpg');
  await run('ffmpeg', ['-y', '-ss', String(posterAt), '-i', rendered, '-frames:v', '1', '-q:v', '3', posterFile], dir, undefined, 60_000);
  if (fs.existsSync(posterFile)) poster = posterFile;
  onProgress({ stage: 'done', file: rendered, poster });
  return { file: rendered, poster, summary: summary.trim(), duration: total };
}
