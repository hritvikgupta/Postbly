import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../../src/types/brand';
import type { CrawlResult } from '../../scraper';
import { siteText } from '../../pipeline';
import { orImage, orJson } from '../../openrouter';
import { HF_CLI, fetchFont, run } from '../hfWorkspace';

/**
 * One motion-graphics scene made from a vectorised illustration (Doodle AI's SVG rendering, used for
 * motion instead of draw-on):
 *   1. the model writes the scene's line and an illustration prompt for this brand and idea
 *   2. an image model draws the illustration (flat, separate objects, brand colours, no text)
 *   3. vectorize.py turns it into SVG split into objects
 *   4. every object moves on its own — pops in on its own centre in reading order, then floats; the
 *      largest takes an emphasis pulse; the camera drifts in; the words rise beside it
 */

const MODEL = process.env.MOTION_MODEL || 'deepseek/deepseek-v4-flash';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Vec = { w: number; h: number; bg: string; objects: Array<{ id: number; bbox: [number, number, number, number]; paths: Array<{ d: string; fill: string }> }> };

export async function makeSvgScene(args: { brand: BrandProfile; crawl: CrawlResult; scene: string }) {
  const { brand, crawl } = args;
  const t: Record<string, number> = {};
  let t0 = Date.now();
  const c = brand.colors;
  const plan = await orJson<{ kicker: string; headline: string; accent: string; caption: string; illustration: string }>({
    model: MODEL,
    reasoning: 'low',
    system: `You write one scene of an animated product video: its words and the illustration behind them. The illustration is drawn by an image model, cut into separate objects and each object is animated, so describe 4–7 distinct, clearly separated objects (things, people, devices, symbols) arranged with space between them that together show the scene's idea as a little story — no text or letters anywhere in the picture. Every fact comes from the brand material.`,
    prompt: `The scene: ${args.scene}\n\nBrand: ${brand.brandName} — ${brand.tagline}\nWhat it is: ${brand.description}\nAudience: ${brand.audience}\n\n${siteText(crawl, 8000)}`,
    schema: {
      type: 'object',
      properties: {
        kicker: { type: 'string', description: '1–4 words above the headline.' },
        headline: { type: 'string', description: 'At most 8 words.' },
        accent: { type: 'string', description: '1–2 words of the headline in the brand colour.' },
        caption: { type: 'string', description: 'One short sentence under the headline, at most 16 words.' },
        illustration: { type: 'string', description: 'The picture: its objects, where each sits, and how they relate.' },
      },
      required: ['headline', 'caption', 'illustration'],
    },
  });
  t.plan = (Date.now() - t0) / 1000;

  t0 = Date.now();
  const img = await orImage({
    system: 'You draw clean flat vector illustrations.',
    prompt: `${plan.illustration}\n\nStyle: clean flat vector illustration, landscape 16:9, pure white background, bold flat colour shapes with crisp edges, no gradients, no shadows, no texture, no text, no letters, no numbers. Objects clearly separated with white space between them. Palette: ${c.primary}, ${c.secondary}, ${c.accent}, ${c.text} and light greys.`,
  });
  t.image = (Date.now() - t0) / 1000;

  const dir = path.resolve('.data', 'videos', brand.id, `svgmotion-${Date.now()}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  const init = run('npx', ['--yes', HF_CLI, 'init', dir, '--non-interactive', '--example=blank'], path.dirname(dir), 5 * 60_000);
  await init;
  const png = path.join(dir, 'illustration.png');
  fs.writeFileSync(png, Buffer.from(img.dataUrl.split(',')[1], 'base64'));

  t0 = Date.now();
  const vecFile = path.join(dir, 'vector.json');
  const v = await run('python3', [path.resolve('server', 'video', 'motion', 'vectorize.py'), png, vecFile, '10'], dir, 120_000);
  if (!fs.existsSync(vecFile)) throw new Error(`vectorize failed: ${v.out.slice(-500)}`);
  const vec = JSON.parse(fs.readFileSync(vecFile, 'utf8')) as Vec;
  t.vectorize = (Date.now() - t0) / 1000;

  // fonts
  const fontDir = path.join(dir, 'assets', 'fonts');
  fs.mkdirSync(fontDir, { recursive: true });
  const faces: string[] = [];
  for (const [f, w] of [[brand.fonts.heading, [500, 600]], [brand.fonts.body, [400]], ['JetBrains Mono', [500]]] as Array<[string, number[]]>) {
    for (const x of await fetchFont(f, w, fontDir)) faces.push(`@font-face { font-family: "${f}"; font-weight: ${x}; font-display: block; src: url("assets/fonts/${f.replace(/[^A-Za-z0-9]/g, '')}-${x}.woff2") format("woff2"); }`);
  }

  // ---- layout: words on the left, the illustration on the right ----
  const art = { x: 760, y: 120, w: 1060, h: 840 };
  const scale = Math.min(art.w / vec.w, art.h / vec.h);
  const ox = art.x + (art.w - vec.w * scale) / 2;
  const oy = art.y + (art.h - vec.h * scale) / 2;
  const objs = vec.objects;
  const biggest = objs.reduce((a, o) => (o.bbox[2] * o.bbox[3] > a.bbox[2] * a.bbox[3] ? o : a), objs[0]);
  const words = plan.headline.split(/\s+/);
  const accent = new Set((plan.accent || '').toLowerCase().split(/\s+/));

  // ---- motion ----
  const T: string[] = [];
  T.push(`tl.fromTo("#kicker", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0.2);`);
  T.push(`tl.fromTo(".hw > span", { yPercent: 110 }, { yPercent: 0, duration: 0.8, ease: "power3.out", stagger: 0.07 }, 0.35);`);
  T.push(`tl.fromTo("#caption", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out" }, ${(0.5 + words.length * 0.07).toFixed(2)});`);
  const start = 0.5;
  const step = Math.min(0.28, 2.6 / Math.max(1, objs.length));
  objs.forEach((o, i) => {
    const at = start + i * step;
    const [x, y, w, h] = o.bbox;
    const cx = x + w / 2;
    const cy = y + h / 2;
    // each object: pops up on its own centre, then keeps a slow float of its own
    T.push(`tl.fromTo("#o${o.id}", { scale: 0.2, opacity: 0, y: 70, rotation: ${i % 2 ? 8 : -8} }, { scale: 1, opacity: 1, y: 0, rotation: 0, duration: 0.8, ease: "back.out(1.7)", svgOrigin: "${cx} ${cy}" }, ${at.toFixed(2)});`);
    T.push(`tl.to("#o${o.id}", { y: ${i % 2 ? 9 : -9}, rotation: ${i % 3 === 0 ? 1.4 : -1.2}, duration: ${(1.6 + (i % 3) * 0.35).toFixed(2)}, ease: "sine.inOut", yoyo: true, repeat: 3, svgOrigin: "${cx} ${cy}" }, ${(at + 0.8).toFixed(2)});`);
  });
  const settled = start + objs.length * step + 0.8;
  if (biggest) {
    const [x, y, w, h] = biggest.bbox;
    T.push(`tl.to("#o${biggest.id}", { scale: 1.08, duration: 0.35, ease: "power2.out", yoyo: true, repeat: 1, svgOrigin: "${x + w / 2} ${y + h / 2}" }, ${(settled + 0.3).toFixed(2)});`);
  }
  const duration = Math.max(8, Math.round((settled + 3.2) * 10) / 10);
  T.push(`tl.fromTo("#art", { scale: 1, x: 0 }, { scale: 1.07, x: -30, duration: ${duration}, ease: "none" }, 0);`);

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      ${faces.join('\n      ')}
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: 1920px; height: 1080px; overflow: hidden; background: #fff; }
      #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; background: ${vec.bg}; color: ${c.text}; font-family: "${brand.fonts.body}", sans-serif; }
      #words { position: absolute; left: 120px; top: 0; bottom: 0; width: 620px; display: flex; flex-direction: column; justify-content: center; }
      #kicker { font-family: "JetBrains Mono", monospace; font-size: 22px; letter-spacing: 0.16em; text-transform: uppercase; color: ${c.primary}; margin-bottom: 26px; }
      #headline { font-family: "${brand.fonts.heading}", sans-serif; font-weight: 600; font-size: ${words.length > 6 ? 72 : 84}px; line-height: 1.05; letter-spacing: -0.025em; }
      .hw { display: inline-block; overflow: hidden; vertical-align: bottom; padding-bottom: 0.08em; } .hw > span { display: inline-block; } .acc { color: ${c.primary}; }
      #caption { margin-top: 30px; font-size: 30px; line-height: 1.4; color: color-mix(in srgb, ${c.text} 62%, ${vec.bg}); max-width: 580px; }
      #art { position: absolute; left: ${ox.toFixed(0)}px; top: ${oy.toFixed(0)}px; width: ${(vec.w * scale).toFixed(0)}px; height: ${(vec.h * scale).toFixed(0)}px; transform-origin: 50% 50%; }
      #art svg { width: 100%; height: 100%; overflow: visible; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="1920" data-height="1080">
      <div id="art">
        <svg viewBox="0 0 ${vec.w} ${vec.h}" xmlns="http://www.w3.org/2000/svg">
${objs.map((o) => `          <g id="o${o.id}">${o.paths.map((p) => `<path d="${p.d}" fill="${p.fill}" fill-rule="evenodd"/>`).join('')}</g>`).join('\n')}
        </svg>
      </div>
      <div id="words">
        ${plan.kicker ? `<div id="kicker">${esc(plan.kicker)}</div>` : ''}
        <div id="headline">${words.map((w) => `<span class="hw"><span class="${accent.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')) ? 'acc' : ''}">${esc(w)}</span></span>`).join(' ')}</div>
        <div id="caption">${esc(plan.caption)}</div>
      </div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      ${T.join('\n      ')}
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify({ plan, objects: objs.length }, null, 2));

  t0 = Date.now();
  await run('npx', ['--yes', HF_CLI, 'render', '--quality', 'high', '--output', 'renders/scene.mp4'], dir, 10 * 60_000);
  t.render = (Date.now() - t0) / 1000;
  return { dir, plan, objects: objs.length, duration, timings: t, rendered: fs.existsSync(path.join(dir, 'renders', 'scene.mp4')) };
}
