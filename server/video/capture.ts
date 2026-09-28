import fs from 'fs';
import path from 'path';
import type { Browser } from 'puppeteer';

/**
 * The replica a website video is filmed on: the site itself.
 *
 * Every page is rendered in Chrome at the stage's size and 2x density — so a
 * push-in walks toward 1:1 instead of magnifying a blurry plate (the reason the
 * Stax console is built at 2x) — and saved whole, top to bottom. Beside each
 * capture goes a map of what is on the page and where: the nav links a cursor
 * can click, the headings and the sections they head, the buttons, the images.
 * The scene engine turns each into a box the camera and the cursor can aim at.
 */

export const VIEWPORT = { w: 1500, h: 944 };
const MAX_HEIGHT = 8000; // 2x → 16000px, under Chrome's 16384px capture limit

export interface Target {
  id: string;
  kind: 'nav' | 'heading' | 'section' | 'button' | 'image' | 'anchor';
  text: string;
  href?: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CapturedPage {
  key: string;
  url: string;
  display: string;
  title: string;
  file: string;
  height: number;
  /** the page's own background is dark */
  dark: boolean;
  targets: Target[];
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28) || 'x';

export async function capturePages(
  browser: Browser,
  pages: Array<{ key: string; url: string }>,
  outDir: string
): Promise<CapturedPage[]> {
  fs.mkdirSync(outDir, { recursive: true });
  const out: CapturedPage[] = [];
  for (const { key, url } of pages) {
    const page = await browser.newPage();
    try {
      await page.setViewport({ width: VIEWPORT.w, height: VIEWPORT.h, deviceScaleFactor: 2 });
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
      await new Promise((r) => setTimeout(r, 1200));

      // cookie and consent banners: accept them the way a visitor would
      await page.evaluate(() => {
        const words = /^(accept( all)?|allow( all)?|agree|i agree|got it|ok(ay)?|continue|dismiss|close)$/i;
        for (const b of Array.from(document.querySelectorAll('button, a, [role="button"]'))) {
          const t = (b.textContent || '').trim();
          if (t && t.length < 24 && words.test(t)) (b as HTMLElement).click();
        }
      });
      // lazy content loads as it scrolls into view
      await page.evaluate(async (max) => {
        for (let y = 0; y < Math.min(document.body.scrollHeight, max); y += 600) {
          window.scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 120));
        }
        window.scrollTo(0, 0);
      }, MAX_HEIGHT);
      await new Promise((r) => setTimeout(r, 900));

      // floating widgets (chat bubbles, sticky promo bars at the bottom) are not the page
      await page.evaluate(() => {
        for (const el of Array.from(document.querySelectorAll('body *')) as HTMLElement[]) {
          const cs = getComputedStyle(el);
          if (cs.position !== 'fixed') continue;
          const r = el.getBoundingClientRect();
          if (r.top > 120 || r.height > window.innerHeight * 0.6) el.style.setProperty('display', 'none', 'important');
        }
        // a fixed header is drawn once, at the top, where a visitor first sees it
        for (const el of Array.from(document.querySelectorAll('body *')) as HTMLElement[]) {
          const cs = getComputedStyle(el);
          if (cs.position === 'fixed' || cs.position === 'sticky') el.style.setProperty('position', 'absolute', 'important');
        }
        document.documentElement.style.scrollBehavior = 'auto';
      });
      await page.evaluate(() => document.fonts?.ready);

      const found = (await page.evaluate(`((maxH) => {
        const H = Math.min(document.documentElement.scrollHeight, maxH);
        const vis = (el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 4 && r.height > 4 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05 && r.top + scrollY < H;
        };
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) };
        };
        const text = (el) => (el.textContent || '').replace(/\\s+/g, ' ').trim();
        const items = [];

        // nav: links in the top band of the page
        for (const a of Array.from(document.querySelectorAll('a, button'))) {
          const b = box(a);
          const t = text(a);
          if (!vis(a) || b.y < 0 || b.y > 150 || !t || t.length > 28) continue;
          items.push({ kind: 'nav', text: t, href: a.href || undefined, ...b });
        }
        // headings, and the section each one heads
        for (const h of Array.from(document.querySelectorAll('h1, h2, h3'))) {
          const t = text(h);
          if (!vis(h) || !t) continue;
          const hb = box(h);
          items.push({ kind: 'heading', text: t.slice(0, 90), ...hb });
          if (h.tagName === 'H3') continue;
          let s = h.parentElement;
          let best = null;
          while (s && s !== document.body) {
            const b = box(s);
            if (b.w >= 600 && b.h > hb.h + 80 && b.h <= 1500) best = s;
            if (b.h > 1500) break;
            s = s.parentElement;
          }
          if (best) items.push({ kind: 'section', text: t.slice(0, 90), ...box(best) });
        }
        // buttons: short labels on a filled background
        for (const el of Array.from(document.querySelectorAll('a, button'))) {
          const t = text(el);
          const b = box(el);
          if (!vis(el) || !t || t.length > 30 || b.y <= 150 || b.h < 28) continue;
          const bg = getComputedStyle(el).backgroundColor;
          if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') items.push({ kind: 'button', text: t, href: el.href || undefined, ...b });
        }
        // images large enough to be the subject of a shot
        for (const el of Array.from(document.querySelectorAll('img, video, canvas, picture, svg'))) {
          const b = box(el);
          if (!vis(el) || b.w < 320 || b.h < 180) continue;
          items.push({ kind: 'image', text: (el.alt || '').slice(0, 80), ...b });
        }
        // in-page anchors the site's own links jump to ("#pricing"): a click there scrolls this page
        const seen = new Set();
        for (const a of Array.from(document.querySelectorAll('a[href*="#"]'))) {
          const u = new URL(a.href, location.href);
          if (u.origin + u.pathname !== location.origin + location.pathname || !u.hash || u.hash.length < 2) continue;
          const id = decodeURIComponent(u.hash.slice(1));
          if (seen.has(id)) continue;
          seen.add(id);
          const el = document.getElementById(id);
          if (!el) continue;
          const b = box(el);
          if (b.y >= H || b.h < 20) continue;
          items.push({ kind: 'anchor', text: id, x: b.x, y: b.y, w: b.w, h: Math.min(b.h, H - b.y) });
        }
        // is the page dark? (the highlight veil darkens a dark page instead of washing it grey)
        let bg = '';
        for (const el of [document.body, document.documentElement, document.querySelector('main')]) {
          const c = el && getComputedStyle(el).backgroundColor;
          if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
        }
        const m = (bg || 'rgb(255,255,255)').match(/\\d+(\\.\\d+)?/g) || [255, 255, 255];
        const lum = (0.2126 * +m[0] + 0.7152 * +m[1] + 0.0722 * +m[2]) / 255;
        return { items, height: H, title: document.title, dark: lum < 0.4 };
})(${MAX_HEIGHT})`)) as { items: Array<Omit<Target, 'id'>>; height: number; title: string; dark: boolean };

      // ids a storyboard can name: <page>-<kind>-<what it says>
      const used = new Set<string>();
      const targets: Target[] = [];
      for (const it of found.items) {
        if (it.x + it.w <= 0 || it.x >= VIEWPORT.w) continue;
        const base = `${key}-${({ heading: 'h', section: 'sec', button: 'btn' } as Record<string, string>)[it.kind] || it.kind}-${slug(it.text || it.kind)}`;
        let id = base;
        for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
        used.add(id);
        targets.push({ ...it, id, x: Math.max(0, it.x), w: Math.min(it.w, VIEWPORT.w - Math.max(0, it.x)) } as Target);
      }

      const file = `${key}.jpg`;
      await page.screenshot({
        path: path.join(outDir, file),
        type: 'jpeg',
        quality: 88,
        clip: { x: 0, y: 0, width: VIEWPORT.w, height: found.height },
        captureBeyondViewport: true,
      });
      const u = new URL(page.url());
      out.push({
        key,
        url: page.url(),
        display: `${u.hostname.replace(/^www\./, '')}${u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '')}`,
        title: found.title,
        file,
        height: found.height,
        dark: found.dark,
        targets,
      });
    } finally {
      await page.close();
    }
  }
  // pages captured earlier stay; a page captured again replaces its old capture
  const file = path.join(outDir, 'site.json');
  const before: CapturedPage[] = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).pages : [];
  const pagesAll = [...before.filter((p) => !out.some((o) => o.key === p.key)), ...out];
  fs.writeFileSync(file, JSON.stringify({ viewport: VIEWPORT, pages: pagesAll }, null, 1));
  return out;
}
