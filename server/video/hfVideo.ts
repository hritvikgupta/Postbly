import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { BrandProfile } from '../../src/types/brand';
import { CrawlResult } from '../scraper';
import { siteText } from '../pipeline';

/**
 * The product video, made the way HyperFrames' own product-launch-video workflow
 * makes it (skills/product-launch-video/SKILL.md, vendored under
 * server/skills/video/hf at hyperframes 0.8.77).
 *
 * What goes in is only what we crawled: the brand's theme (background, colours,
 * fonts), its logo and icons, its images, the site's text, and the goal of this
 * video. No frame preset: frame.md is written from the brand's theme.
 *
 *   capture/          our crawl, in the layout their workflow reads
 *   frame.md          the brand's theme (Step 2, without a preset)
 *   STORYBOARD.md     Step 3 story (story-design.md), then Step 4 visual design
 *                     (visual-design.md, motion-language.md, blueprints, catalog)
 *   frames            Step 5: their frame-packets.mjs, one worker call per frame
 *                     with their _role.md; catalog components installed with
 *                     `hyperframes add`
 *   index.html        their assemble-index.mjs + transitions.mjs, then lint/check
 *   renders/video.mp4 `hyperframes render`
 */

const HF = 'hyperframes@0.8.77';
const LLM_URL = () => 'https://openrouter.ai/api/v1';
const LLM_KEY = () => process.env.OPENROUTER_API_KEY;
const modelName = () => process.env.VIDEO_PIPELINE_MODEL || 'google/gemini-3.8-flash';
const SK = path.join(process.cwd(), 'server', 'skills', 'video', 'hf');
const PLV = path.join(SK, 'product-launch-video');
const doc = (...p: string[]) => fs.readFileSync(path.join(SK, ...p), 'utf8');

export type HfProgress = { stage: 'working'; label: string } | { stage: 'rendering'; percent: number };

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

/** one plain-text model call; the answer is a file (markdown or HTML), not JSON */
async function write(_role: 'story' | 'frame' | 'review', system: string, prompt: string, images: string[] = []): Promise<string> {
  const model = modelName();
  return writeWith(model, system, prompt, images);
}
async function writeWith(model: string, system: string, prompt: string, images: string[] = []): Promise<string> {
  const user = images.length ? [{ type: 'text', text: prompt }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))] : prompt;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${LLM_URL().replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LLM_KEY()}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'http://localhost:3000',
        'X-Title': 'Postbly',
      },
      body: JSON.stringify({ model, max_tokens: 32000, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
      signal: AbortSignal.timeout(600_000),
    });
    const data = await res.json();
    const text: string = data.choices?.[0]?.message?.content || '';
    if (res.ok && !data.error && text.trim()) return text.replace(/^\s*```[a-z]*\s*\n/i, '').replace(/\n```\s*$/, '').trim();
    if (attempt >= 2) throw new Error(`${LLM_URL()} ${model} failed: ${data.error?.message || res.status || 'empty answer'}`);
  }
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

/** The brand's font as files in assets/fonts: Google Fonts first, else the site's own @font-face. Returns @font-face CSS pointing at the files. */
export async function stageFont(family: string, crawl: CrawlResult, dir: string): Promise<string> {
  const slug = family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fontsDir = path.join(dir, 'assets', 'fonts');
  fs.mkdirSync(fontsDir, { recursive: true });
  let css = '';
  try {
    const r = await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700&display=block`, { headers: { 'User-Agent': UA } });
    if (r.ok) {
      // latin subsets only (the text is Latin); keep each face whole
      const all = await r.text();
      css = [...all.matchAll(/\/\*\s*(latin(?:-ext)?)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)].map((m) => m[2]).join('\n');
    }
  } catch {
    /* fall through to the site's own faces */
  }
  if (!css) {
    const faces = (crawl.fontFaceCss || '').match(/@font-face\s*\{[^}]+\}/g) || [];
    css = faces.filter((f) => new RegExp(`font-family:\\s*['"]?${family.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]?\\s*;`, 'i').test(f)).join('\n');
  }
  if (!css) return '';
  let n = 0;
  const urls = [...new Set([...css.matchAll(/url\((["']?)([^)"']+)\1\)/g)].map((m) => m[2]))];
  for (const u of urls) {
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
  // faces whose file never arrived are dropped
  return (css.match(/@font-face\s*\{[^}]+\}/g) || []).filter((f) => !/url\((["']?)(https?:|\/\/)/.test(f)).join('\n');
}

const lum = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
};

export async function makeHfVideo(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  /** the goal of this video */
  brief: string;
  dir: string;
  /** what this film is about, from the content plan: the angle, the twist, and everything already said */
  story?: { angle: { title: string; summary: string; facts: string[]; page: string }; twist: string; history: string[] };
  /** stop after building and checking the first N frames (no full render of the rest) */
  smoke?: number;
  onProgress: (p: HfProgress) => void;
}): Promise<{ file: string; poster: string | null; summary: string; hook: string; throughLine: string; visuals: string[]; duration: number | null }> {
  const { brand, crawl, dir, onProgress } = args;
  const say = (label: string) => onProgress({ stage: 'working', label });
  const hf = (a: string[], onLine?: (l: string) => void, t?: number) => run('npx', ['--yes', HF, ...a], dir, onLine, t);
  const node = (script: string, a: string[]) => run(process.execPath, [path.join(PLV, 'scripts', script), ...a], dir);
  for (const d of ['capture/extracted', 'capture/assets', 'compositions/frames', 'assets']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'hyperframes.json'),
    JSON.stringify({ registry: 'https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry', paths: { blocks: 'compositions', components: 'compositions/components', assets: 'assets' } }, null, 2),
  );
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ id: path.basename(dir), name: `${brand.brandName} — product video` }));

  // ── Step 1: capture — our crawl, in their layout ─────────────────────────
  say('Reading the crawl');
  const inventory: string[] = [];
  if (brand.logoUrl?.startsWith('data:image/')) {
    const [head, b64] = brand.logoUrl.split(',', 2);
    const ext = head.includes('svg') ? 'svg' : head.includes('jpeg') ? 'jpg' : 'png';
    fs.writeFileSync(path.join(dir, 'capture', 'assets', `logo.${ext}`), Buffer.from(b64, 'base64'));
    inventory.push(`- assets/logo.${ext} — the ${brand.brandName} logo (${brand.logoKind || 'logo'})`);
  }
  for (const a of crawl.assets || []) {
    if (!a.file || !fs.existsSync(a.file)) continue;
    const name = path.basename(a.file);
    fs.copyFileSync(a.file, path.join(dir, 'capture', 'assets', name));
    const what = a.description || a.alt || a.context || a.kind;
    inventory.push(`- assets/${name} — ${a.kind}${a.category ? `, ${a.category}` : ''}, ${a.width}×${a.height}: ${what}`);
  }
  fs.writeFileSync(path.join(dir, 'capture', 'extracted', 'asset-descriptions.md'), `# Captured assets — ${crawl.domain}\n\n${inventory.join('\n') || 'No assets were captured.'}\n`);
  const facts = [
    `BRAND: ${brand.brandName} — ${brand.tagline}`,
    brand.description && `WHAT IT IS: ${brand.description}`,
    brand.audience && `AUDIENCE: ${brand.audience}`,
    brand.voice && `VOICE: ${brand.voice}`,
    brand.products?.length && `PRODUCTS:\n${brand.products.map((p) => `- ${p.name}: ${p.description}`).join('\n')}`,
    brand.valueProps?.length && `VALUE:\n${brand.valueProps.map((v) => `- ${v}`).join('\n')}`,
    brand.proofPoints?.length && `PROOF (from the site):\n${brand.proofPoints.map((v) => `- ${v}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');
  const st = args.story;
  const anglePage = st ? crawl.pages.find((p) => p.url === st.angle.page) : undefined;
  const visible = `${facts}\n\n${siteText(crawl, 36000)}${anglePage ? `\n\n### THE ANGLE'S PAGE IN FULL: ${anglePage.url}\n${anglePage.text.slice(0, 10000)}` : ''}`;
  fs.writeFileSync(path.join(dir, 'capture', 'extracted', 'visible-text.txt'), visible);

  // ── Step 2: frame.md — the brand's theme, no preset ──────────────────────
  say('Setting up the brand theme');
  const c = brand.colors;
  const canvas = c.background || crawl.pageBackground || '#ffffff';
  const ink = c.text || c.secondary;
  const crawled = crawl.colors || [];
  const surface = crawled.find((x) => x.roles.includes('surface') && x.value !== canvas && x.value !== c.primary && x.value !== c.accent)?.value;
  const inkLum = lum(ink) ?? 0;
  const muted = crawled.find((x) => x.roles.includes('text') && ![ink, c.secondary, c.primary, c.accent].includes(x.value) && (lum(x.value) ?? 0) > inkLum + 40 && (lum(x.value) ?? 255) < (lum(canvas) ?? 255) - 60)?.value;
  const mono = (crawl.fonts || []).map((f) => f.value).find((f) => /mono/i.test(f) && !/^ui-/i.test(f));
  const families = [...new Set([brand.fonts.heading, brand.fonts.body, mono].filter(Boolean) as string[])];
  const faces = (await Promise.all(families.map((f) => stageFont(f, crawl, dir)))).filter(Boolean).join('\n');
  const logoAsset = inventory[0]?.startsWith('- assets/logo.') ? inventory[0].slice(2).split(' — ')[0] : null;
  const icons = (crawl.assets || []).filter((a) => a.kind === 'icon' || a.kind === 'header-logo').map((a) => `assets/${path.basename(a.file)}`);
  const colors: Array<[string, string, string]> = [
    ['canvas', canvas, 'the background of the site'],
    surface ? ['surface', surface, 'the site\'s secondary surface'] : null,
    ['ink', ink, 'body text'],
    c.secondary && c.secondary !== ink ? ['ink-heading', c.secondary, 'headings and dark buttons'] : null,
    muted ? ['muted', muted, 'secondary text'] : null,
    ['brand', c.primary, 'the brand colour'],
    c.accent && c.accent !== c.primary ? ['accent', c.accent, 'the brand\'s second accent'] : null,
  ].filter(Boolean) as Array<[string, string, string]>;
  const tokens = {
    '--bg': canvas,
    '--fg': ink,
    ...(muted ? { '--muted': muted } : {}),
    ...(surface ? { '--surface': surface } : {}),
    '--brand': c.primary,
    '--accent': c.primary,
    '--accent-2': c.accent || c.primary,
    '--font-display': `"${brand.fonts.heading}", sans-serif`,
    '--font-body': `"${brand.fonts.body}", sans-serif`,
    ...(mono ? { '--font-mono': `"${mono}", monospace` } : {}),
  } as Record<string, string>;
  const frameMd = `---
name: ${brand.brandName} — Frame
description: The brand theme of ${crawl.domain}, from our crawl of the site. No preset.
colors:
${colors.map(([k, v]) => `  ${k}: "${v}"`).join('\n')}
typography:
  display: { fontFamily: "${brand.fonts.heading}" }
  body: { fontFamily: "${brand.fonts.body}" }
${mono ? `  mono: { fontFamily: "${mono}" }\n` : ''}---

# ${brand.brandName} — frame design spec

The brand's own theme, read from its website (${crawl.origin}). The palette and the fonts above are the only ones the video uses.

## Colours

${colors.map(([k, v, what]) => `- \`${k}\` ${v} — ${what}`).join('\n')}

## Theme tokens

The video root sets these CSS custom properties; the catalog components colour themselves from them, and frames may use them too:

\`\`\`css
${Object.entries(tokens).map(([k, v]) => `${k}: ${v};`).join('\n')}
\`\`\`

## Fonts

${families.map((f) => `- ${f}`).join('\n')}

The font files ship with the project. Put these @font-face rules in the frame's own <style> (inside <template>):

\`\`\`css
${faces || '/* no font files could be fetched */'}
\`\`\`

## The brand's marks

${logoAsset ? `- Logo: ${logoAsset}` : '- No logo file was captured.'}
${icons.length ? icons.map((i) => `- Icon: ${i}`).join('\n') : '- No icon files were captured.'}
`;
  fs.writeFileSync(path.join(dir, 'frame.md'), frameMd);
  fs.writeFileSync(
    path.join(dir, 'capture', 'extracted', 'tokens.json'),
    JSON.stringify({ title: crawl.title, description: crawl.description, colors: colors.map(([, v]) => v), fonts: families }, null, 2),
  );

  // ── Step 3: story ─────────────────────────────────────────────────────────
  say('Writing the story');
  const blueprintsIndex = doc('hyperframes-animation', 'blueprints-index.md');
  const goal = `THE GOAL OF THIS VIDEO: ${args.brief}${
    st
      ? `\n\nTHE ANGLE: ${st.angle.title} — ${st.angle.summary}\nITS FACTS: ${st.angle.facts.join(' · ')}\nTHE TWIST: ${st.twist}${
          st.history.length ? `\n\nALREADY MADE — this video must tell a different story, open differently and use different shapes:\n${st.history.map((h) => `- ${h}`).join('\n')}` : ''
        }`
      : ''
  }`;
  const brief = `BRIEF.md (locked; autonomous mode — ask nothing)
- workflow: product-launch-video
- mode: autonomous
- format: 1920x1080
- length: 30–45s
- audio: silent — no narration and no music. Write the storyboard with \`music: none\` and no SCRIPT.md. Leave every \`voiceover\` empty. The words the viewer reads on screen go in each frame's \`- onscreen:\` field — short motion-graphics copy, in the brand's voice, every fact from the captured text.
- captions: disabled`;
  const storyboard1 = await write(
    'story',
    `You are the orchestrator of HyperFrames' product-launch-video workflow, doing Step 3 (storyboard) in autonomous mode. Follow these HyperFrames documents exactly. You have the capture files' contents inline below instead of files. Answer with the complete STORYBOARD.md and nothing else.

===== product-launch-video/references/story-design.md =====
${doc('product-launch-video', 'references', 'story-design.md')}

===== hyperframes-creative/references/story-spine.md =====
${doc('hyperframes-creative', 'references', 'story-spine.md')}

===== hyperframes/references/storyboard-format.md =====
${doc('hyperframes', 'references', 'storyboard-format.md')}

===== hyperframes-animation/blueprints-index.md =====
${blueprintsIndex}`,
    `${brief}

${goal}

===== frame.md =====
${frameMd}

===== capture/extracted/asset-descriptions.md =====
${fs.readFileSync(path.join(dir, 'capture', 'extracted', 'asset-descriptions.md'), 'utf8')}

===== capture/extracted/visible-text.txt =====
${visible}

Write STORYBOARD.md: frontmatter with format: 1920x1080, duration, message, arc, audience, mode: autonomous, music: none; then one "## Frame N — Title" block per beat with scene, voiceover (empty), onscreen, duration, transition_in, status: outline, src: compositions/frames/NN-short-name.html, type, persuasion, beat, blueprint, asset_candidates, and the narrativeRole / keyMessage prose.`,
  );
  fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), storyboard1);

  // ── Step 4: visual design ────────────────────────────────────────────────
  say('Designing each frame');
  const bpDir = path.join(SK, 'hyperframes-animation', 'blueprints');
  const named = [...new Set([...storyboard1.matchAll(/^-\s+blueprint:\s*([a-z0-9-]+)/gim)].map((m) => m[1]))].filter((id) => fs.existsSync(path.join(bpDir, `${id}.md`)));
  const catalog = fs.readFileSync(path.join(SK, 'registry', 'CATALOG.md'), 'utf8');
  const componentIds = [...catalog.matchAll(/^### ([a-z0-9-]+)\s*$/gm)].map((m) => m[1]);
  const step4 = `You are the orchestrator of HyperFrames' product-launch-video workflow, doing Step 4 (frame visual design) in autonomous mode. Follow these HyperFrames documents exactly. Answer with the complete enriched STORYBOARD.md and nothing else.

HyperFrames' catalog: before you design a look, check the hero primitive shelf below. When a primitive already does a Scene's mechanic, name it on that frame as \`- components: <id>, <id>\` (ids from the shelf only) and say in the Scene line what it shows and which variables it gets; the orchestrator installs it and the frame worker mounts it. Compose by hand only what the shelf does not have.

===== product-launch-video/references/visual-design.md =====
${doc('product-launch-video', 'references', 'visual-design.md')}

===== product-launch-video/references/motion-language.md =====
${doc('product-launch-video', 'references', 'motion-language.md')}

===== hyperframes-animation/blueprints-index.md =====
${blueprintsIndex}

${named.map((id) => `===== hyperframes-animation/blueprints/${id}.md =====\n${fs.readFileSync(path.join(bpDir, `${id}.md`), 'utf8')}`).join('\n\n')}

===== hyperframes-animation/rules-index.md =====
${doc('hyperframes-animation', 'rules-index.md')}

===== registry/components/CATALOG.md (the hero primitive shelf) =====
${catalog}`;
  const step4Input = `${brief}

===== frame.md =====
${frameMd}`;
  let storyboard = await write('story', step4, `${step4Input}

===== STORYBOARD.md (from Step 3) =====
${storyboard1}`);
  fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), storyboard);

  // their packet builder is the gate on Step 4: a frame it rejects goes back to Step 4 with the reason
  const { pathToFileURL } = await import('url');
  const packets = await import(pathToFileURL(path.join(PLV, 'scripts', 'frame-packets.mjs')).href);
  let built: Array<{ frameId: string; path: string }> = [];
  for (let attempt = 1; ; attempt++) {
    try {
      built = packets.buildFramePackets({ projectDir: dir });
      break;
    } catch (e) {
      const reason = (e as Error).message;
      if (attempt >= 3) throw e;
      say('Revising a frame the packet builder rejected');
      storyboard = await write('story', step4, `${step4Input}

===== STORYBOARD.md (your Step 4 output) =====
${storyboard}

HyperFrames' frame-packets.mjs rejected it: "${reason}". A packet carries the frame's block, its blueprint and the full recipe of every motion rule the frame cites. Revise only the frame(s) named so the packet fits, keeping the story and the blueprint's signature move. Answer with the complete STORYBOARD.md.`);
      fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), storyboard);
    }
  }

  // stage the assets the frames name (their script)
  await node('stage-assets.mjs', ['--storyboard', './STORYBOARD.md', '--hyperframes', '.']);
  if (logoAsset && fs.existsSync(path.join(dir, 'capture', logoAsset)) && !fs.existsSync(path.join(dir, logoAsset))) fs.copyFileSync(path.join(dir, 'capture', logoAsset), path.join(dir, logoAsset));

  // install the catalog components the frames name
  const wanted = [...new Set([...storyboard.matchAll(/^-\s+components:\s*(.+)$/gim)].flatMap((m) => m[1].split(/[,\s]+/)).map((s) => s.trim()).filter((s) => componentIds.includes(s)))];
  for (const id of wanted) {
    say(`Installing ${id} from the catalog`);
    const r = await hf(['add', id, '--dir', '.', '--no-clipboard', '--json']);
    if (r.code !== 0) throw new Error(`hyperframes add ${id} failed: ${plain(r.out).slice(-400)}`);
  }
  const shelfEntry = (id: string) => catalog.match(new RegExp(`### ${id}\\s*\\n[\\s\\S]*?(?=\\n### |\\n## |$)`))?.[0] || '';
  const installedHeader = (id: string) => {
    const f = path.join(dir, 'compositions', 'components', `${id}.html`);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').match(/<!--[\s\S]*?-->/)?.[0] || '' : '';
  };

  // ── Step 5: frames — their packets, one worker per frame ─────────────────
  say('Building the frames');
  const componentDocs = (packet: string) =>
    (packet.match(/^-\s+components:\s*(.+)$/im)?.[1] || '')
      .split(/[,\s]+/)
      .filter((s) => wanted.includes(s))
      .map((id) => `===== Catalog component: ${id} =====\nInstalled at compositions/components/${id}.html (project-root path). Mount it inside your frame as a \`class="clip"\` element with \`data-composition-id="${id}"\`, \`data-composition-src="compositions/components/${id}.html"\`, \`data-start\`, \`data-duration\`, \`data-track-index\` and \`data-variable-values\`.\n\n${shelfEntry(id)}\n\n${installedHeader(id)}\n`)
      .join('\n');
  const role = fs.readFileSync(path.join(dir, '.hyperframes', 'frame-packets', '_role.md'), 'utf8');
  const cutCatalog = doc('product-launch-video', 'references', 'cut-catalog.md');
  const frames = args.smoke ? built.slice(0, args.smoke) : built;
  const frameFile = (id: string) => path.join(dir, 'compositions', 'frames', `${id}.html`);
  const prior = (id: string) => (fs.existsSync(frameFile(id)) ? fs.readFileSync(frameFile(id), 'utf8') : '(none)');
  const buildFrame = async (f: { frameId: string; path: string }, feedback = '') => {
    const packet = fs.readFileSync(f.path, 'utf8');
    for (let attempt = 1; attempt <= 2; attempt++) {
      const html = await write(
        'frame',
        role,
        `DISPATCH
- PROJECT_DIR: ${dir}
- frame_id: ${f.frameId}
- confirmed sketch: none
- canvas: 1920×1080
- Captions: disabled
- Silent video: there is no narration; the frame's \`onscreen\` field is its visible copy, and its reveals follow the Scene timings.
${feedback ? `\nRETRY — findings on your prior pass (fix every one; each is a hard constraint):\n${feedback}\n\n===== your prior compositions/frames/${f.frameId}.html =====\n${prior(f.frameId)}\n` : ''}
===== ${f.path} =====
${packet}

${componentDocs(packet)}
===== frame.md =====
${frameMd}

===== ../references/cut-catalog.md =====
${cutCatalog}

Answer with the file's full contents: exactly one <template>…</template> fragment.`,
      );
      const ok = html.startsWith('<template') && html.endsWith('</template>') && html.includes(`data-composition-id="${f.frameId}"`) && html.includes(f.frameId);
      if (ok || attempt === 2) {
        fs.writeFileSync(path.join(dir, 'compositions', 'frames', `${f.frameId}.html`), html);
        return;
      }
    }
  };
  let done = 0;
  await pool(frames, 4, async (f) => {
    await buildFrame(f);
    say(`Built frame ${++done} of ${frames.length}`);
  });
  if (args.smoke) {
    // only the first frames: keep the rest out of the cut
    const keep = new Set(frames.map((f) => f.frameId));
    const blocks = storyboard.split(/(?=^## Frame\s)/m);
    const cut = blocks.filter((b) => !/^## Frame\s/.test(b) || keep.has(path.basename(b.match(/^-\s+src:\s*(\S+)/im)?.[1] || '').replace(/\.html?$/, ''))).join('');
    fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), cut);
  }
  const sb = fs.readFileSync(path.join(dir, 'STORYBOARD.md'), 'utf8');
  fs.writeFileSync(path.join(dir, 'STORYBOARD.md'), sb.replace(/^(-\s+status:\s*)\S+/gim, '$1animated'));

  // ── assemble, transitions, checks ────────────────────────────────────────
  const assemble = async () => {
    const a = await node('assemble-index.mjs', ['--storyboard', './STORYBOARD.md', '--hyperframes', '.']);
    if (a.code !== 0) return `assemble-index.mjs:\n${plain(a.out)}`;
    // the brand's theme tokens and fonts on the video root, for the catalog components
    const idx = path.join(dir, 'index.html');
    const theme = `<style id="brand-theme">\n${faces}\n:root, #root, [data-composition-id] { ${Object.entries(tokens).map(([k, v]) => `${k}: ${v};`).join(' ')} }\n</style>`;
    fs.writeFileSync(idx, fs.readFileSync(idx, 'utf8').replace('</head>', `${theme}\n</head>`));
    const t = await node('transitions.mjs', ['inject', '--storyboard', './STORYBOARD.md', '--hyperframes', '.']);
    if (t.code !== 0) return `transitions.mjs inject:\n${plain(t.out)}`;
    const v = await node('transitions.mjs', ['verify', '--storyboard', './STORYBOARD.md', '--index', './index.html']);
    if (v.code !== 0) return `transitions.mjs verify:\n${plain(v.out)}`;
    const l = await hf(['lint']);
    if (l.code !== 0) return `hyperframes lint:\n${plain(l.out)}`;
    const ch = await hf(['check']);
    if (ch.code !== 0) return `hyperframes check:\n${plain(ch.out)}`;
    return '';
  };
  const checkAndFix = async () => {
    for (let round = 0; ; round++) {
      const problem = await assemble();
      if (!problem) return;
      const named2 = frames.filter((f) => problem.includes(f.frameId));
      if (!named2.length || round >= 2) throw new Error(problem.slice(-1500));
      say(`Fixing ${named2.length} frame(s) the checks rejected`);
      await pool(named2, 4, (f) => buildFrame(f, problem.split('\n').filter((l) => l.includes(f.frameId) || !/\d\d-/.test(l)).join('\n').slice(0, 6000)));
    }
  };
  say('Checking the video');
  await checkAndFix();

  // ── Step 6: snapshots at every Scene, inspected against the storyboard ───
  const sbNow = () => fs.readFileSync(path.join(dir, 'STORYBOARD.md'), 'utf8');
  const blockOf = (id: string) => sbNow().split(/(?=^## Frame\s)/m).find((b) => b.includes(`${id}.html`)) || '';
  const secs = (b: string) => parseFloat(b.match(/^-\s+duration:\s*([\d.]+)/im)?.[1] || '0');
  for (let round = 1; round <= 2; round++) {
    say(round === 1 ? 'Reviewing the frames' : 'Reviewing the fixed frames');
    let start = 0;
    const shots: Array<{ f: { frameId: string; path: string }; times: number[] }> = [];
    for (const f of frames) {
      const b = blockOf(f.frameId);
      const d = secs(b);
      // the end of each Scene window (its settled state), and the frame's last moment
      const ends = [...b.matchAll(/Scene\s+\d+\s*\(\s*[\d.]+\s*[–-]\s*([\d.]+)\s*s?\)/gi)].map((m) => Math.min(parseFloat(m[1]), d) - 0.15);
      const times = [...new Set([...ends, d - 0.15].filter((t) => t > 0).map((t) => +(start + t).toFixed(2)))];
      shots.push({ f, times });
      start += d;
    }
    fs.rmSync(path.join(dir, 'snapshots'), { recursive: true, force: true });
    const snap = await hf(['snapshot', '--at', shots.flatMap((x) => x.times).join(','), '.'], undefined, 10 * 60_000);
    if (snap.code !== 0) throw new Error(`hyperframes snapshot failed: ${plain(snap.out).slice(-600)}`);
    const pngs = fs.readdirSync(path.join(dir, 'snapshots')).filter((n) => /^frame-\d+-at-[\d.]+s\.png$/.test(n));
    const pngAt = (t: number) => pngs.find((n) => Math.abs(parseFloat(n.match(/-at-([\d.]+)s/)![1]) - t) < 0.02);
    const verdicts = await pool(shots, 4, async ({ f, times }) => {
      const files = times.map(pngAt).filter(Boolean) as string[];
      const imgs = files.map((n) => `data:image/png;base64,${fs.readFileSync(path.join(dir, 'snapshots', n)).toString('base64')}`);
      const answer = await write(
        'review',
        `You are the orchestrator of HyperFrames' product-launch-video workflow at Step 6: you inspect a built frame's snapshots before render, as the workflow says ("Inspect the midpoint frames for layout failures"), against the frame worker's contract and the frame's storyboard block. You see one snapshot at the end of each Scene window, in order, then the frame's last moment. Judge what is on screen only.

Fail the frame for: a Scene of the shot sequence that is not visible when its window ends; onscreen copy missing, cut off, overlapping or unreadable; the primary visual smaller than the storyboard's stated layout (the worker contract: primary visual ≥ 40% of the canvas, fill the content area, never a lone small cluster in empty space); content below the 83% keep-out; text too small to read at 1920×1080; colours or fonts that are not frame.md's; an empty or broken frame.

Answer exactly "PASS", or "FAIL" followed by one line per finding saying what is wrong, at which snapshot, and what the frame must show instead.

===== frame worker contract (_role.md) =====
${role}

===== frame.md =====
${frameMd}`,
        `Frame ${f.frameId}. Snapshots at ${times.map((t) => `${t}s`).join(', ')} of the assembled video.\n\n===== storyboard block =====\n${blockOf(f.frameId)}`,
        imgs,
      );
      return { f, answer: answer.trim() };
    });
    fs.writeFileSync(path.join(dir, `REVIEW-${round}.md`), verdicts.map((v) => `## ${v.f.frameId}\n${v.answer}`).join('\n\n'));
    const failed = verdicts.filter((v) => !/^PASS\b/i.test(v.answer));
    if (!failed.length) break;
    say(`Rebuilding ${failed.length} frame(s) the review failed`);
    await pool(failed, 4, (v) => buildFrame(v.f, v.answer.replace(/^FAIL\s*/i, '')));
    await checkAndFix();
  }

  // ── Step 6: render ───────────────────────────────────────────────────────
  onProgress({ stage: 'rendering', percent: 0 });
  let lastPct = -1;
  const render = await hf(['render', '--quality', 'high', '--output', path.join('renders', 'video.mp4')], (line) => {
    const m = plain(line).match(/(\d{1,3}(?:\.\d+)?)\s*%/);
    if (m && Math.round(+m[1]) !== lastPct) {
      lastPct = Math.round(+m[1]);
      onProgress({ stage: 'rendering', percent: Math.min(100, lastPct) });
    }
  }, 20 * 60_000);
  const file = path.join(dir, 'renders', 'video.mp4');
  if (render.code !== 0 || !fs.existsSync(file)) throw new Error(`Render failed: ${plain(render.out).slice(-800)}`);
  const probe = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], dir);
  const duration = parseFloat(probe.out) || null;
  const posterFile = path.join(dir, 'renders', 'poster.jpg');
  await run('ffmpeg', ['-y', '-ss', String(Math.min(3, (duration || 4) / 2)), '-i', file, '-frames:v', '1', '-q:v', '3', posterFile], dir, undefined, 60_000);

  const finalSb = fs.readFileSync(path.join(dir, 'STORYBOARD.md'), 'utf8');
  const front = (k: string) => finalSb.match(new RegExp(`^${k}:\\s*(.+)$`, 'im'))?.[1]?.replace(/^["']|["']$/g, '').trim() || '';
  const blocks = finalSb.split(/(?=^## Frame\s)/m).filter((b) => /^## Frame\s/.test(b));
  const fieldOf = (b: string, k: string) => b.match(new RegExp(`^-\\s+${k}:\\s*(.+)$`, 'im'))?.[1]?.replace(/^["']|["']$/g, '').trim() || '';
  return {
    file,
    poster: fs.existsSync(posterFile) ? posterFile : null,
    summary: front('message'),
    hook: fieldOf(blocks[0] || '', 'onscreen'),
    throughLine: front('arc'),
    visuals: blocks.map((b) => `${fieldOf(b, 'blueprint') || 'compose'}: ${fieldOf(b, 'scene')}`),
    duration,
  };
}
