import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import type { BrandProfile } from '../../src/types/brand';
import type { CrawlResult } from '../scraper';
import { siteText } from '../pipeline';

/**
 * A HyperFrames project for one video, ready for the chat agent to author:
 * `hyperframes init`, then capture/ filled from the brand's crawl the way the
 * product-launch-video workflow's no-capture path describes (tokens.json,
 * visible-text.txt, asset-descriptions.md, assets, font files). No model.
 */
export const HF_CLI = 'hyperframes@0.8.77';
export const SKILLS_ROOT = path.join(process.cwd(), 'server', 'video', 'agent', '.agents', 'skills');

export function run(cmd: string, args: string[], cwd: string, timeoutMs = 15 * 60_000): Promise<{ code: number; out: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd, env: { ...process.env, CI: '1', FORCE_COLOR: '0', NO_COLOR: '1', HYPERFRAMES_SKIP_SKILLS: '1' } });
    let out = '';
    let settled = false;
    const done = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, out });
    };
    child.stdout.on('data', (b: Buffer) => (out += b.toString()));
    child.stderr.on('data', (b: Buffer) => (out += b.toString()));
    child.on('error', (e) => {
      out += e.message;
      done(1);
    });
    child.on('close', (code) => done(code ?? 1));
    const timer = setTimeout(() => {
      out += '\n[timed out]';
      child.kill('SIGKILL');
    }, timeoutMs);
  });
}

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

/** The Latin face of a Google font, saved once per weight (Family-400.woff2 …) so build-frame.mjs names and stages them. */
export async function fetchFont(family: string, weights: number[], dir: string): Promise<number[]> {
  try {
    const q = encodeURIComponent(family).replace(/%20/g, '+');
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${q}:wght@${Math.min(...weights)}..${Math.max(...weights)}&display=block`, { headers: { 'User-Agent': UA } })).text();
    const url = css.match(/\/\*\s*latin\s*\*\/\s*@font-face\s*\{[^}]*?url\((https:[^)]+)\)/)?.[1];
    if (!url) return [];
    const data = Buffer.from(await (await fetch(url)).arrayBuffer());
    const name = family.replace(/[^A-Za-z0-9]/g, '');
    for (const w of weights) fs.writeFileSync(path.join(dir, `${name}-${w}.woff2`), data);
    return weights;
  } catch {
    return [];
  }
}

/**
 * The brand's stored assets as the video agent sees them: the colour roles and
 * fonts from the brand profile, the site's colours with where the site uses
 * them, the logo, and every captured image with its description — each file
 * named as start_video places it in the project (capture/assets/<name>).
 */
export function brandAssets(brand: BrandProfile, crawl: CrawlResult) {
  const logoExt = brand.logoUrl?.startsWith('data:image/') ? (brand.logoUrl.includes('svg') ? 'svg' : brand.logoUrl.includes('jpeg') ? 'jpg' : 'png') : null;
  return {
    brand: brand.brandName,
    site: brand.url,
    colors: {
      roles: brand.colors,
      page_background: crawl.pageBackground || brand.colors.background,
      from_site: (crawl.colors || []).slice(0, 12).map((c) => ({ value: c.value, used_as: c.roles })),
    },
    fonts: {
      heading: brand.fonts.heading,
      body: brand.fonts.body,
      from_site: (crawl.fonts || []).slice(0, 6).map((f) => ({ family: f.value, used_as: f.roles })),
    },
    logo: logoExt ? { file: `capture/assets/brand-logo.${logoExt}`, kind: brand.logoKind || 'logo' } : null,
    images: (crawl.assets || [])
      .filter((a) => a.file && fs.existsSync(a.file) && /\.(png|jpe?g|webp|gif|svg)$/i.test(a.file))
      .map((a) => ({
        file: `capture/assets/${path.basename(a.file)}`,
        kind: a.kind,
        category: a.category || null,
        size: `${a.width}×${a.height}`,
        description: a.description || a.alt || a.context || '',
        text_in_image: a.textInImage || '',
      })),
  };
}

/**
 * The brand's theme as HyperFrames' frame.md, written from the brand's own assets —
 * never from a preset: its colour roles, its fonts (files in assets/fonts), its
 * logo file, its background image, and HyperFrames' frame type scale (cqw of the
 * 1920 frame, the ramp every HyperFrames frame preset uses). The same brand gives
 * the same theme, video after video.
 */
function brandFrame(brand: BrandProfile, crawl: CrawlResult, fonts: Array<{ family: string; weights: number[] }>, logo: string | null, background: { file: string; description: string } | null): string {
  const c = brand.colors;
  // panels sit on the canvas: the site's surface colour nearest the background in lightness (a light site gets a light panel)
  const lum = (hex: string) => {
    const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
    return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  };
  const surface =
    (crawl.colors || [])
      .filter((x) => x.roles.includes('surface') && /^#[0-9a-f]{6}$/i.test(x.value) && x.value.toLowerCase() !== c.background.toLowerCase())
      .filter((x) => Math.abs(lum(x.value) - lum(c.background)) < 40)
      .sort((a, b) => Math.abs(lum(a.value) - lum(c.background)) - Math.abs(lum(b.value) - lum(c.background)))[0]?.value || c.background;
  const display = brand.fonts.heading;
  const body = brand.fonts.body;
  const mono = fonts.find((f) => /mono/i.test(f.family))?.family || body;
  const faces = fonts
    .flatMap((f) => f.weights.map((w) => `@font-face { font-family: "${f.family}"; font-weight: ${w}; font-style: normal; font-display: block; src: url("assets/fonts/${f.family.replace(/[^A-Za-z0-9]/g, '')}-${w}.woff2") format("woff2"); }`))
    .join('\n');
  return `---
name: ${brand.brandName} — frame
description: ${brand.brandName}'s own theme for every video, from its site (${brand.url}).
unit: the frame — 1920×1080
colors:
  canvas: "${c.background}"
  surface: "${surface}"
  ink: "${c.text}"
  ink-strong: "${c.secondary}"
  brand: "${c.primary}"
  accent: "${c.accent}"
typography:
  body:        { fontFamily: "${body}", cqw: 1.5, weight: 400, lineHeight: 1.5 }
  lead:        { fontFamily: "${body}", cqw: 2.08, weight: 400, lineHeight: 1.5 }
  card-title:  { fontFamily: "${display}", cqw: 2.3, weight: 500, lineHeight: 1.25 }
  button:      { fontFamily: "${body}", cqw: 1.46, weight: 500, lineHeight: 1.0 }
  label:       { fontFamily: "${mono}", cqw: 1.35, weight: 500 }
  code:        { fontFamily: "${mono}", cqw: 1.67, weight: 400, lineHeight: 1.6 }
  headline:    { fontFamily: "${display}", cqw: 4.6, weight: 500, lineHeight: 1.06, tracking: "-0.018em" }
  display:     { fontFamily: "${display}", cqw: 7.3, weight: 500, lineHeight: 1.02, tracking: "-0.022em" }
  number-hero: { fontFamily: "${display}", cqw: 9.4, weight: 500, lineHeight: 0.95, tracking: "-0.025em" }
logo: ${logo ? `"${logo}"` : 'none'}
background_image: ${background ? `"${background.file}"` : 'none'}
---

# ${brand.brandName} — theme

${brand.brandName}'s own look, taken from its site. Every scene of every video uses it; it is not rebuilt per video.

## Colours

- \`canvas\` ${c.background} — the site's background — the video's background
- \`surface\` ${surface} — panels and cards
- \`ink\` ${c.text} — text
- \`ink-strong\` ${c.secondary} — headings and dark surfaces
- \`brand\` ${c.primary} — the brand colour, for what matters most
- \`accent\` ${c.accent} — the second accent

## Fonts

${[...new Set([display, body, mono])].map((f) => `- ${f}`).join('\n')}

## Logo

${logo ? `\`${logo}\` — the brand's own logo file. Use the file as an <img>; never redraw it or type the name in its place.` : 'The brand has no stored logo file.'}

## Background image

${background ? `\`${background.file}\` — ${background.description}. The brand's background image, the same in every video.` : 'The brand has no background image; the canvas colour is the background.'}

## Font faces

\`\`\`css
${faces}
\`\`\`
`;
}

export async function prepareWorkspace(brand: BrandProfile, crawl: CrawlResult, dir: string): Promise<void> {
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const init = await run('npx', ['--yes', HF_CLI, 'init', dir, '--non-interactive', '--example=blank', '--skill=product-launch-video'], path.dirname(dir), 5 * 60_000);
  if (!fs.existsSync(path.join(dir, 'hyperframes.json'))) throw new Error(`hyperframes init failed: ${init.out.slice(-600)}`);
  const cap = path.join(dir, 'capture');
  for (const d of ['extracted', 'assets/fonts']) fs.mkdirSync(path.join(cap, d), { recursive: true });

  // images
  const inventory: string[] = [];
  for (const a of crawl.assets || []) {
    if (!a.file || !fs.existsSync(a.file) || !/\.(png|jpe?g|webp|gif|svg)$/i.test(a.file)) continue;
    const name = path.basename(a.file);
    fs.copyFileSync(a.file, path.join(cap, 'assets', name));
    inventory.push(`- assets/${name} — ${a.kind}${a.category ? `, ${a.category}` : ''}; ${a.width}×${a.height}; ${a.description || a.alt || a.context || 'captured from the site'}`);
  }
  if (brand.logoUrl?.startsWith('data:image/')) {
    const [head, b64] = brand.logoUrl.split(',', 2);
    const ext = head.includes('svg') ? 'svg' : head.includes('jpeg') ? 'jpg' : 'png';
    const buf = Buffer.from(b64, 'base64');
    const same = inventory.find((l) => {
      const f = path.join(cap, l.slice(2).split(' — ')[0]);
      return fs.existsSync(f) && fs.readFileSync(f).equals(buf);
    });
    fs.writeFileSync(path.join(cap, 'assets', `brand-logo.${ext}`), buf);
    inventory.unshift(`- assets/brand-logo.${ext} — the file the crawl stored as the ${brand.brandName} logo (${brand.logoKind || 'logo'})${same ? `; it is the same file as ${same.slice(2).split(' — ')[0]}` : ''}`);
  }
  fs.writeFileSync(path.join(cap, 'extracted', 'asset-descriptions.md'), `# ${brand.brandName} — captured assets\n\nFiles in capture/assets/ (reference them as assets/<name>), from ${crawl.origin}.\n\n${inventory.join('\n') || 'No images were captured.'}\n`);

  // fonts: the brand's heading/body family and a mono the site uses
  const fams = [...new Set([brand.fonts.heading, brand.fonts.body].filter(Boolean))];
  const mono = (crawl.fonts || []).map((f) => f.value).find((f) => /mono/i.test(f) && !/^ui-/i.test(f));
  const fonts: Array<{ family: string; weights: number[] }> = [];
  for (const f of fams) {
    const w = await fetchFont(f, [400, 500, 600, 700], path.join(cap, 'assets', 'fonts'));
    if (w.length) fonts.push({ family: f, weights: w });
  }
  if (mono) {
    const w = await fetchFont(mono, [400, 700], path.join(cap, 'assets', 'fonts'));
    if (w.length) fonts.push({ family: mono, weights: w });
  }

  // tokens + the site's text
  const colors = (crawl.colors || []).map((c) => c.value).filter((v) => /^#[0-9a-f]{6}$/i.test(v)).slice(0, 12);
  fs.writeFileSync(path.join(cap, 'extracted', 'tokens.json'), JSON.stringify({ title: crawl.title, description: crawl.description, roles: brand.colors, pageBackground: crawl.pageBackground || brand.colors.background, colors, fonts }, null, 2));
  fs.writeFileSync(path.join(cap, 'extracted', 'brand-assets.json'), JSON.stringify(brandAssets(brand, crawl), null, 2));
  const facts = [
    `# ${brand.brandName} — ${brand.tagline}`,
    `- Site: ${brand.url}`,
    `- What it is: ${brand.description}`,
    `- Audience: ${brand.audience}`,
    `- Voice: ${brand.voice}`,
    `\n## Products\n${(brand.products || []).map((p) => `- ${p.name}: ${p.description}`).join('\n')}`,
    `\n## Value\n${(brand.valueProps || []).map((v) => `- ${v}`).join('\n')}`,
    `\n## Proof (from the site)\n${(brand.proofPoints || []).map((v) => `- ${v}`).join('\n')}`,
    `\n## The site's text\n${siteText(crawl, 40000)}`,
  ].join('\n');
  fs.writeFileSync(path.join(cap, 'extracted', 'visible-text.txt'), facts);

  // the brand's theme: frame.md from its own assets, with the files it names staged in assets/
  fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.cpSync(path.join(cap, 'assets', 'fonts'), path.join(dir, 'assets', 'fonts'), { recursive: true });
  const logoFile = fs.readdirSync(path.join(cap, 'assets')).find((f) => f.startsWith('brand-logo.'));
  if (logoFile) fs.copyFileSync(path.join(cap, 'assets', logoFile), path.join(dir, 'assets', logoFile));
  const bg = (crawl.assets || []).find((a) => a.category === 'texture-background' && a.file && fs.existsSync(a.file));
  if (bg) fs.copyFileSync(bg.file, path.join(dir, 'assets', path.basename(bg.file)));
  fs.writeFileSync(
    path.join(dir, 'frame.md'),
    brandFrame(brand, crawl, fonts, logoFile ? `assets/${logoFile}` : null, bg ? { file: `assets/${path.basename(bg.file)}`, description: bg.description || bg.alt || '' } : null),
  );
}
