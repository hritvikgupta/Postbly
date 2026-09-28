import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../../src/types/brand';
import type { CrawlResult } from '../../scraper';
import { siteText } from '../../pipeline';
import { orJson } from '../../openrouter';
import { HF_CLI, fetchFont, run } from '../hfWorkspace';
import { compile, type SceneGraph } from './engine';

/**
 * One motion-graphics scene: the model writes the scene graph (what is on screen and how it relates),
 * the engine (engine.ts) lays it out and animates it, HyperFrames renders it.
 */

const MODEL = process.env.MOTION_MODEL || 'xiaomi/mimo-v2.6-flash';
const REASONING = process.env.MOTION_REASONING || 'low';
const LUCIDE = 'https://cdn.jsdelivr.net/npm/lucide-static@latest';

async function iconNames(): Promise<string[]> {
  const cache = path.resolve('.data', 'lucide-tags.json');
  if (!fs.existsSync(cache)) fs.writeFileSync(cache, await (await fetch(`${LUCIDE}/tags.json`)).text());
  return Object.keys(JSON.parse(fs.readFileSync(cache, 'utf8')));
}

async function iconSvg(name: string): Promise<string> {
  const svg = await (await fetch(`${LUCIDE}/icons/${name}.svg`)).text();
  return svg.replace(/<!--[\s\S]*?-->/g, '').replace(/\s(width|height)="24"/g, '').trim();
}

export const SCHEMA = (icons: string[]) => ({
  type: 'object',
  properties: {
    kicker: { type: 'string', description: 'A 1–4 word label above the headline.' },
    headline: { type: 'string', description: 'What this scene says, at most 9 words.' },
    accent: { type: 'string', description: 'The 1–2 words of the headline that carry it, shown in the brand colour.' },
    layout: {
      type: 'string',
      enum: ['flow', 'hub', 'row', 'compare', 'split'],
      description: 'flow: steps left to right joined by arrows. hub: one centre item joined to the others. row: parallel items side by side. compare: two items, before → after. split: headline on the left, items stacked on the right.',
    },
    items: {
      type: 'array',
      description: '2–5 items (compare: exactly 2).',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: ['card', 'stat', 'chat', 'terminal'], description: 'card: an icon, title and one line. stat: a number that counts up. chat: a short exchange of messages. terminal: a few lines of commands and output.' },
          icon: { type: 'string', description: `A Lucide icon name that shows the item (e.g. ${icons.slice(0, 0).join('')}shield-check, bot, file-lock, git-branch, gauge).` },
          title: { type: 'string', description: 'At most 5 words.' },
          body: { type: 'string', description: 'card/stat: at most 12 words.' },
          value: { type: 'number', description: 'stat: the number.' },
          prefix: { type: 'string' },
          suffix: { type: 'string', description: 'stat: unit after the number, e.g. %, ms, cases.' },
          lines: { type: 'array', items: { type: 'string' }, description: 'terminal: 3–6 short lines; commands start with $, results with ✓ or ✗.' },
          messages: {
            type: 'array',
            description: 'chat: 2–4 messages.',
            items: { type: 'object', properties: { from: { type: 'string', enum: ['user', 'agent', 'system'] }, text: { type: 'string', description: 'At most 14 words.' } }, required: ['from', 'text'] },
          },
          tone: { type: 'string', enum: ['neutral', 'good', 'bad'], description: 'good: a success or allowed result. bad: a failure, attack or blocked action.' },
        },
        required: ['kind'],
      },
    },
    result: { type: 'string', description: 'The line the scene lands on, at most 10 words.' },
    focus: { type: 'number', description: 'Index of the item the camera pushes toward at the end.' },
  },
  required: ['headline', 'layout', 'items'],
});

export async function makeMotionScene(args: { brand: BrandProfile; crawl: CrawlResult; scene: string }) {
  const { brand, crawl } = args;
  const t0 = Date.now();
  const names = await iconNames();
  const facts = [
    `Brand: ${brand.brandName} — ${brand.tagline}`,
    `What it is: ${brand.description}`,
    `Audience: ${brand.audience}`,
    `Products:\n${(brand.products || []).map((p) => `- ${p.name}: ${p.description}`).join('\n')}`,
    `Proof:\n${(brand.proofPoints || []).map((v) => `- ${v}`).join('\n')}`,
    `The site's text:\n${siteText(crawl, 12000)}`,
  ].join('\n\n');
  const graph = await orJson<SceneGraph>({
    model: MODEL,
    reasoning: REASONING,
    system: `You describe one scene of an animated product video as data: what is on screen and how the pieces relate. You never design or animate — an engine lays it out and moves it. Pick the layout and item kinds that show this scene's idea most clearly; keep every text short. Every fact comes from the brand material.`,
    prompt: `The scene: ${args.scene}\n\n${facts}`,
    schema: SCHEMA(names),
  });
  const tPlan = (Date.now() - t0) / 1000;

  // icons: a name the model wrote that Lucide does not have falls back to a plain circle
  const known = new Set(names);
  const icons: Record<string, string> = {};
  for (const it of graph.items) {
    if (!it.icon) continue;
    if (!known.has(it.icon)) it.icon = 'circle';
    if (!icons[it.icon]) icons[it.icon] = await iconSvg(it.icon);
  }
  for (const it of graph.items) if (it.icon && !icons[it.icon]) icons[it.icon] = await iconSvg(it.icon);

  const dir = path.resolve('.data', 'videos', brand.id, `motion-${Date.now()}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  await run('npx', ['--yes', HF_CLI, 'init', dir, '--non-interactive', '--example=blank'], path.dirname(dir), 5 * 60_000);
  const fontDir = path.join(dir, 'assets', 'fonts');
  fs.mkdirSync(fontDir, { recursive: true });
  const faces: string[] = [];
  const families: Array<[string, number[]]> = [
    [brand.fonts.heading, [500, 600, 700]],
    [brand.fonts.body, [400, 500]],
    ['JetBrains Mono', [400, 500]],
  ];
  for (const [f, w] of families) {
    for (const x of await fetchFont(f, w, fontDir)) faces.push(`@font-face { font-family: "${f}"; font-weight: ${x}; font-display: block; src: url("assets/fonts/${f.replace(/[^A-Za-z0-9]/g, '')}-${x}.woff2") format("woff2"); }`);
  }
  const c = brand.colors;
  const { html, duration } = compile(graph, { bg: c.background, fg: c.text, brand: c.primary, accent: c.accent, fontDisplay: `"${brand.fonts.heading}", ui-sans-serif, sans-serif`, fontBody: `"${brand.fonts.body}", ui-sans-serif, sans-serif`, fontMono: `"JetBrains Mono", ui-monospace, monospace`, fontFaces: faces.join('\n      ') }, icons);
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'scene.json'), JSON.stringify(graph, null, 2));

  const lint = await run('npx', ['--yes', HF_CLI, 'lint'], dir, 5 * 60_000);
  const snap = await run('npx', ['--yes', HF_CLI, 'snapshot', '--at', [0.6, duration * 0.3, duration * 0.55, duration * 0.8, duration - 0.3].map((x) => x.toFixed(1)).join(',')], dir, 5 * 60_000);
  const t1 = Date.now();
  const render = await run('npx', ['--yes', HF_CLI, 'render', '--quality', 'high', '--output', 'renders/scene.mp4'], dir, 10 * 60_000);
  return { dir, graph, duration, lint: lint.out.slice(-600), snapshot: snap.out.slice(-300), render: render.code, timings: { plan: tPlan, render: (Date.now() - t1) / 1000, total: (Date.now() - t0) / 1000 } };
}
