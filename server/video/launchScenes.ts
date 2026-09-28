import fs from 'fs';
import path from 'path';
import type { BrandProfile } from '../../src/types/brand';
import type { CrawlResult } from '../scraper';
import { siteText } from '../pipeline';
import { run } from './hfWorkspace';

/**
 * The launch-video scene engine (server/video/doodle/launch/scene_images.py): for the user's request it
 * writes the whole story — a new one each time, told against the brand's earlier stories — and draws
 * every scene as one coloured, vectorisable image (diagrams, charts, numbers), all in parallel.
 * It stops at the images, for approval; animating them comes after.
 */
export type LaunchScenes = { dir: string; story: string; images: string[]; scenes: Array<{ id: number; layout: string; headline: string }> };

export async function makeLaunchScenes(args: { brand: BrandProfile; crawl: CrawlResult; ask: string; scenes?: number }): Promise<LaunchScenes> {
  const { brand, crawl } = args;
  const dir = path.resolve('.data', 'videos', brand.id, `launch-${Date.now()}`);
  fs.mkdirSync(dir, { recursive: true });
  const job = {
    brand: {
      name: brand.brandName,
      url: brand.url,
      tagline: brand.tagline,
      description: brand.description,
      audience: brand.audience,
      colors: brand.colors,
      fonts: brand.fonts,
      logo: brand.logoUrl,
      products: brand.products,
      proof: brand.proofPoints,
      site: siteText(crawl, 10000),
    },
    out_dir: dir,
    scenes: args.scenes ?? 6,
    ask: args.ask,
    history: path.resolve('.data', 'brands', brand.id, 'launch-stories.json'),
  };
  const jobFile = path.join(dir, 'job.json');
  fs.writeFileSync(jobFile, JSON.stringify(job));
  const r = await run('python3', [path.resolve('server', 'video', 'doodle', 'launch', 'scene_images.py'), jobFile], dir, 10 * 60_000);
  fs.writeFileSync(path.join(dir, 'scene_images.log'), r.out);
  const last = r.out.trim().split('\n').pop() || '';
  let out: Omit<LaunchScenes, 'dir'>;
  try {
    out = JSON.parse(last);
  } catch {
    throw new Error(`the scene engine failed: ${r.out.slice(-800)}`);
  }
  return { dir, ...out };
}
