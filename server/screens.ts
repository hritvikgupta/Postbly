import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { orJson } from './openrouter';
import { visionDataUrl } from './pipeline';
import { addScreen, listScreens, type ScreenRow } from './db';

/**
 * Screenshots of the brand's own product, uploaded by the user.
 *
 * A product video is filmed on the product (as the Redline videos are filmed on
 * the console), and a crawler cannot log in, so the user uploads the screens.
 * Each one is looked at once when it arrives: what page of the product it is,
 * and where every clickable or readable thing on it sits — the nav items, tabs,
 * buttons, rows, panels, charts — so the video agent can aim the camera and the
 * cursor at the real tab instead of at a guess. Nothing is used until the user
 * approves it.
 */

export interface ScreenTarget {
  id: string;
  kind: 'nav' | 'tab' | 'button' | 'row' | 'panel' | 'chart' | 'table' | 'heading' | 'field';
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Screen {
  id: string;
  file: string;
  label: string;
  width: number;
  height: number;
  approved: boolean;
  position: number;
  targets: ScreenTarget[];
}

export const toScreen = (r: ScreenRow): Screen => ({
  id: r.id,
  file: r.file,
  label: r.label,
  width: r.width,
  height: r.height,
  approved: !!r.approved,
  position: r.position,
  targets: JSON.parse(r.targets),
});

const KINDS = ['nav', 'tab', 'button', 'row', 'panel', 'chart', 'table', 'heading', 'field'];
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28) || 'x';

function size(file: string): { width: number; height: number } {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf8' });
  return { width: Number(out.match(/pixelWidth: (\d+)/)?.[1]), height: Number(out.match(/pixelHeight: (\d+)/)?.[1]) };
}

// What the screen is and where everything on it sits. Boxes come back on a
// 0–1000 grid over the image (Gemini's detection format) and are turned into
// pixels of the original.
async function look(file: string, width: number, height: number): Promise<{ label: string; targets: ScreenTarget[] }> {
  const res = await orJson<{ page: string; elements: Array<{ label: string; kind: string; box_2d: number[] }> }>({
    system:
      'You look at a screenshot of a software product and locate its interface elements precisely. You only report what is visibly there, with the exact text it shows.',
    prompt: `This is a screenshot of a product's own interface (${width}x${height}px).

page: the name of this screen as the product would call it (its title, or the nav item that is selected), 1–3 words.

elements: every element a viewer could be shown or a cursor could click:
- nav: each item in a sidebar or top navigation
- tab: each tab or segmented-control option
- button: each button or link-styled action
- row: each row of a list or table (text = the row's main label)
- panel: each card or panel (text = its title)
- chart: each chart or graph (text = its title)
- table: each table as a whole (text = its title or header)
- heading: the page title and section titles
- field: search boxes and inputs

For each: label = the exact visible text (for a row, its first cell), kind, and box_2d = [ymin, xmin, ymax, xmax] on a 0–1000 grid over the whole image, tight around the element. At most 60 elements; the most important first.`,
    parts: [{ image: visionDataUrl(file, 1600) }],
    schema: {
      type: 'OBJECT',
      properties: {
        page: { type: 'STRING' },
        elements: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: { label: { type: 'STRING' }, kind: { type: 'STRING' }, box_2d: { type: 'ARRAY', items: { type: 'NUMBER' } } },
            required: ['label', 'kind', 'box_2d'],
          },
        },
      },
      required: ['page', 'elements'],
    },
  });
  const used = new Set<string>();
  const targets: ScreenTarget[] = [];
  for (const e of res.elements || []) {
    const [y0, x0, y1, x1] = (e.box_2d || []).map(Number);
    if (![y0, x0, y1, x1].every((n) => Number.isFinite(n)) || y1 <= y0 || x1 <= x0) continue;
    const kind = (KINDS.includes(e.kind) ? e.kind : 'panel') as ScreenTarget['kind'];
    const base = `${kind}-${slug(e.label || kind)}`;
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    targets.push({
      id,
      kind,
      text: String(e.label || '').slice(0, 80),
      x: Math.round((x0 / 1000) * width),
      y: Math.round((y0 / 1000) * height),
      w: Math.round(((x1 - x0) / 1000) * width),
      h: Math.round(((y1 - y0) / 1000) * height),
    });
  }
  return { label: String(res.page || '').trim().slice(0, 40) || 'Screen', targets };
}

export async function saveScreen(brandId: string, dataUrl: string): Promise<Screen> {
  const m = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,(.+)$/);
  if (!m) throw new Error('A screen must be a PNG, JPEG or WebP image.');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 15_000_000) throw new Error('That image is over 15 MB.');
  const id = `scr-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const dir = path.join('.data', 'screens', brandId);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${id}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`);
  fs.writeFileSync(file, buf);
  const { width, height } = size(file);
  if (!width || !height) throw new Error('That file is not a readable image.');
  const seen = await look(file, width, height);
  const row: ScreenRow = {
    id,
    brand_id: brandId,
    file,
    label: seen.label,
    width,
    height,
    targets: JSON.stringify(seen.targets),
    approved: 0,
    position: listScreens(brandId).length,
    created_at: new Date().toISOString(),
  };
  addScreen(row);
  return toScreen(row);
}
