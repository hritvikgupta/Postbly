import type { Browser, Page } from 'puppeteer';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

// The crawler renders the site in a real browser, so JS-only sites (an empty
// HTML shell plus a bundle) come back with their text, images and styles.
// It collects evidence only; nothing here decides what the brand is.

export interface SitePage {
  url: string;
  title: string;
  description: string;
  headings: string[];
  text: string;
}

export type AssetKind = 'image' | 'og-image' | 'video-frame' | 'screenshot' | 'icon' | 'header-logo';

export interface SiteAsset {
  id: string;
  kind: AssetKind;
  source: string;
  file: string;
  page: string;
  alt: string;
  context: string;
  width: number;
  height: number;
  // filled by the vision pass
  category?: string;
  description?: string;
  textInImage?: string;
  quality?: number;
}

export interface WeightedEvidence {
  value: string;
  weight: number;
  roles: string[];
}

export interface CrawlResult {
  url: string;
  origin: string;
  domain: string;
  siteName: string;
  title: string;
  description: string;
  themeColor: string;
  pageBackground: string;
  pages: SitePage[];
  assets: SiteAsset[];
  colors: WeightedEvidence[];
  fonts: WeightedEvidence[];
  fontFaceCss: string;
  source: 'browser' | 'exa';
  crawledAt: string;
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const MAX_PAGES = 10;
const MAX_IMAGES = 24;
const MAX_IMAGES_PER_PAGE = 8;
const MAX_VIDEOS = 2;
const MAX_VIDEO_BYTES = 40_000_000;
const SKIP_PATH =
  /\/(blog|posts?|news|changelog|tags?|author|category|legal|privacy|terms|cookies?|careers|jobs|login|log-in|signin|sign-in|signup|sign-up|register|account|cart|checkout)(\/|$)/i;
const PREFER_PATH = /(product|feature|platform|pricing|about|how|solution|use-?case|customer|why|overview|security|integration)/i;
const RASTER_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function normalizeSiteUrl(raw: string): string {
  let u = raw.trim();
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  const parsed = new URL(u);
  parsed.hash = '';
  return parsed.href;
}

const bareHost = (host: string) => host.replace(/^www\./i, '').toLowerCase();
const canonical = (u: string) => u.replace(/[?#].*$/, '').replace(/\/$/, '').toLowerCase();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url: string, ms = 15000): Promise<string> {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(ms), redirect: 'follow' });
    return r.ok ? await r.text() : '';
  } catch {
    return '';
  }
}

export function imageSize(file: string): { width: number; height: number } {
  try {
    const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', file], { encoding: 'utf-8', timeout: 10000 });
    return {
      width: Number(out.match(/pixelWidth:\s*(\d+)/)?.[1] || 0),
      height: Number(out.match(/pixelHeight:\s*(\d+)/)?.[1] || 0),
    };
  } catch {
    return { width: 0, height: 0 };
  }
}

// ---------- in-page scripts (plain strings so the TS transpiler never rewrites them) ----------

const SCROLL_SCRIPT = `new Promise((res) => {
  let y = 0;
  const step = () => {
    window.scrollBy(0, 700); y += 700;
    if (y < document.body.scrollHeight && y < 24000) setTimeout(step, 140);
    else { window.scrollTo(0, 0); setTimeout(res, 700); }
  };
  step();
})`;

const PAGE_SCRIPT = `(() => {
  const abs = (u, base) => { try { return new URL(u, base || location.href).href } catch (e) { return '' } };
  const meta = (sel) => (document.querySelector(sel) && document.querySelector(sel).getAttribute('content')) || '';

  // Any CSS colour syntax (rgb, oklch, color()) -> hex, via a 1px canvas.
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = {};
  const hex = (c) => {
    if (!c || c === 'transparent') return '';
    if (cache[c] !== undefined) return cache[c];
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const out = d[3] < 128 ? '' : '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    cache[c] = out; return out;
  };

  const colors = {}; const fonts = {};
  const add = (bag, key, w, role) => {
    if (!key) return;
    const e = bag[key] || (bag[key] = { weight: 0, roles: {} });
    e.weight += w; e.roles[role] = (e.roles[role] || 0) + w;
  };

  const els = Array.from(document.querySelectorAll('body *')).slice(0, 5000);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const tag = el.tagName.toLowerCase();
    const area = Math.min(r.width * r.height, 600000);
    const bg = hex(cs.backgroundColor);
    const clickable = tag === 'button' || el.getAttribute('role') === 'button' || tag === 'a';
    if (bg) {
      if (clickable && r.height < 90 && r.width < 420) add(colors, bg, 1500 + area / 10, 'button');
      else add(colors, bg, area / 120, 'surface');
    }
    const ownText = Array.from(el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (ownText.length > 1) {
      const len = Math.min(ownText.length, 240);
      const heading = /^h[1-3]$/.test(tag);
      add(colors, hex(cs.color), heading ? len * 3 : tag === 'a' ? len * 2 : len, heading ? 'heading' : tag === 'a' ? 'link' : 'text');
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim();
      add(fonts, fam, heading ? len * 3 : len, heading ? 'heading' : 'body');
    }
  }
  const bodyBg = hex(getComputedStyle(document.body).backgroundColor) || hex(getComputedStyle(document.documentElement).backgroundColor) || '';

  const ctx = (el) => {
    let n = el;
    for (let i = 0; i < 6 && n; i++) {
      n = n.parentElement; if (!n) break;
      const h = n.querySelector('h1,h2,h3,figcaption');
      if (h && h.textContent.trim()) return h.textContent.trim().replace(/\\s+/g, ' ').slice(0, 160);
    }
    return '';
  };

  const imgs = [];
  document.querySelectorAll('img').forEach((im, i) => {
    const src = im.currentSrc || im.src; if (!src) return;
    const r = im.getBoundingClientRect();
    im.setAttribute('data-na-i', String(i));
    imgs.push({ src: abs(src), alt: im.alt || '', w: im.naturalWidth, h: im.naturalHeight, rw: r.width, rh: r.height,
      sel: 'img[data-na-i="' + i + '"]', context: ctx(im), inHeader: !!im.closest('header,nav') });
  });
  let bi = 0;
  for (const el of els) {
    const m = getComputedStyle(el).backgroundImage.match(/url\\(["']?([^"')]+)["']?\\)/);
    if (!m) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 300 || r.height < 200) continue;
    el.setAttribute('data-na-b', String(bi));
    imgs.push({ src: abs(m[1]), alt: '', w: 0, h: 0, rw: r.width, rh: r.height, sel: '[data-na-b="' + bi + '"]', context: ctx(el), inHeader: false });
    bi++;
  }

  const videos = Array.from(document.querySelectorAll('video')).map((v) => {
    const s = v.querySelector('source');
    return { src: abs(v.currentSrc || v.src || (s && s.src) || ''), poster: v.poster ? abs(v.poster) : '' };
  }).filter((v) => v.src || v.poster);

  const icons = Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"],link[rel="apple-touch-icon-precomposed"],link[rel="mask-icon"]'))
    .map((l) => ({ href: abs(l.getAttribute('href') || ''), sizes: l.getAttribute('sizes') || '', rel: l.getAttribute('rel') || '' }))
    .filter((i) => i.href);
  const manifestEl = document.querySelector('link[rel="manifest"]');

  // The header link back to the homepage is where sites put their logo.
  let logoSel = '';
  const home = Array.from(document.querySelectorAll('header a, nav a, a')).find((a) => {
    try { const u = new URL(a.href); return u.origin === location.origin && (u.pathname === '/' || u.pathname === '') && a.querySelector('img,svg') && a.getBoundingClientRect().top < 200 } catch (e) { return false }
  });
  if (home) { home.setAttribute('data-na-logo', '1'); logoSel = '[data-na-logo="1"]'; }

  const faces = []; const blockedSheets = [];
  for (const sh of Array.from(document.styleSheets)) {
    let rules = null;
    try { rules = sh.cssRules } catch (e) { if (sh.href) blockedSheets.push(sh.href); continue }
    const base = sh.href || location.href;
    for (const r of Array.from(rules || [])) {
      if (r.type === 5) faces.push(r.cssText.replace(/url\\((["']?)([^"')]+)\\1\\)/g, (m, q, u) => 'url("' + abs(u, base) + '")'));
    }
  }

  return {
    finalUrl: location.href,
    title: document.title,
    description: meta('meta[name="description"]') || meta('meta[property="og:description"]'),
    siteName: meta('meta[property="og:site_name"]') || meta('meta[name="application-name"]'),
    ogImage: abs(meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]')),
    themeColor: hex(meta('meta[name="theme-color"]')),
    text: (document.body.innerText || '').replace(/\\n{3,}/g, '\\n\\n').slice(0, 20000),
    headings: Array.from(document.querySelectorAll('h1,h2,h3')).map((h) => h.textContent.trim().replace(/\\s+/g, ' ')).filter(Boolean).slice(0, 40),
    links: Array.from(document.querySelectorAll('a[href]')).map((a) => a.href),
    imgs, videos, icons,
    manifest: manifestEl ? abs(manifestEl.getAttribute('href') || '') : '',
    logoSel, faces, blockedSheets, colors, fonts, bodyBg,
  };
})()`;

interface PageData {
  finalUrl: string;
  title: string;
  description: string;
  siteName: string;
  ogImage: string;
  themeColor: string;
  text: string;
  headings: string[];
  links: string[];
  imgs: Array<{ src: string; alt: string; w: number; h: number; rw: number; rh: number; sel: string; context: string; inHeader: boolean }>;
  videos: Array<{ src: string; poster: string }>;
  icons: Array<{ href: string; sizes: string; rel: string }>;
  manifest: string;
  logoSel: string;
  faces: string[];
  blockedSheets: string[];
  colors: Record<string, { weight: number; roles: Record<string, number> }>;
  fonts: Record<string, { weight: number; roles: Record<string, number> }>;
  bodyBg: string;
}

// ---------- page discovery ----------

async function discoverPages(home: string, homeLinks: string[]): Promise<string[]> {
  const homeUrl = new URL(home);
  const host = bareHost(homeUrl.hostname);
  const candidates = new Set<string>(homeLinks);
  const sitemaps = new Set([`${homeUrl.origin}/sitemap.xml`]);
  const robots = await fetchText(`${homeUrl.origin}/robots.txt`);
  for (const m of robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)) sitemaps.add(m[1]);
  const locsOf = (xml: string) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  for (const sm of [...sitemaps].slice(0, 3)) {
    const xml = await fetchText(sm);
    if (/<sitemapindex/i.test(xml)) {
      for (const child of locsOf(xml).slice(0, 3)) locsOf(await fetchText(child)).forEach((l) => candidates.add(l));
    } else {
      locsOf(xml).forEach((l) => candidates.add(l));
    }
  }

  const seen = new Set([canonical(home)]);
  const ranked: Array<{ url: string; score: number }> = [];
  for (const c of candidates) {
    let u: URL;
    try {
      u = new URL(c, homeUrl.origin);
    } catch {
      continue;
    }
    if (bareHost(u.hostname) !== host) continue;
    if (/\.(pdf|xml|png|jpe?g|gif|svg|webp|zip|mp4|txt|json|ico)$/i.test(u.pathname)) continue;
    if (SKIP_PATH.test(u.pathname)) continue;
    u.hash = '';
    u.search = '';
    const key = canonical(u.href);
    if (seen.has(key)) continue;
    seen.add(key);
    const depth = u.pathname.split('/').filter(Boolean).length;
    ranked.push({ url: u.href, score: depth * 10 - (PREFER_PATH.test(u.pathname) ? 6 : 0) });
  }
  ranked.sort((a, b) => a.score - b.score);
  return ranked.slice(0, MAX_PAGES - 1).map((r) => r.url);
}

// ---------- asset capture ----------

async function downloadRaster(src: string, destBase: string): Promise<string | null> {
  try {
    let buf: Buffer;
    let type: string;
    if (src.startsWith('data:')) {
      const m = src.match(/^data:([^;,]+)(;base64)?,(.*)$/);
      if (!m) return null;
      type = m[1].toLowerCase();
      buf = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    } else {
      const r = await fetch(src, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000), redirect: 'follow' });
      if (!r.ok) return null;
      type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      buf = Buffer.from(await r.arrayBuffer());
    }
    const ext = RASTER_TYPES[type];
    if (!ext || buf.length < 1500) return null;
    const file = `${destBase}.${ext}`;
    fs.writeFileSync(file, buf);
    return file;
  } catch {
    return null;
  }
}

// SVG, ICO, AVIF and anything else a browser can show: draw it in Chrome and keep a PNG.
async function rasterizeInBrowser(browser: Browser, src: string, file: string, box = 512): Promise<boolean> {
  const p = await browser.newPage();
  try {
    await p.setViewport({ width: box, height: box, deviceScaleFactor: 1 });
    await p.setContent(
      `<html><body style="margin:0;background:transparent"><img id="i" src="${src.replace(/"/g, '&quot;')}" style="width:${box}px;height:${box}px;object-fit:contain;display:block"></body></html>`
    );
    await p.waitForFunction('document.getElementById("i").complete', { timeout: 12000 });
    const ok = (await p.evaluate('document.getElementById("i").naturalWidth > 0')) as boolean;
    if (!ok) return false;
    await p.screenshot({ path: file as `${string}.png`, omitBackground: true });
    return true;
  } catch {
    return false;
  } finally {
    await p.close();
  }
}

async function elementShot(page: Page, selector: string, file: string): Promise<boolean> {
  try {
    const el = await page.$(selector);
    if (!el) return false;
    await el.scrollIntoView();
    await sleep(250);
    await el.screenshot({ path: file as `${string}.png`, omitBackground: true });
    return fs.existsSync(file) && fs.statSync(file).size > 1500;
  } catch {
    return false;
  }
}

function fileHash(file: string): string {
  return crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
}

async function exaText(url: string): Promise<{ title: string; text: string } | null> {
  const key = process.env.EXA_API_KEY;
  if (!key || key.includes('MY_')) return null;
  try {
    const res = await fetch('https://api.exa.ai/contents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key },
      body: JSON.stringify({ ids: [url], text: true, livecrawl: 'always' }),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: Array<{ title?: string; text?: string }> };
    const r = data.results?.[0];
    return r?.text ? { title: r.title || url, text: r.text } : null;
  } catch {
    return null;
  }
}

// ---------- the crawl ----------

export async function crawlSite(rawUrl: string, opts: { dir: string; browser: Browser }): Promise<CrawlResult> {
  const startUrl = normalizeSiteUrl(rawUrl);
  const assetsDir = path.join(opts.dir, 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  const page = await opts.browser.newPage();
  await page.setUserAgent(UA);
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 2 });

  const pages: SitePage[] = [];
  const assets: SiteAsset[] = [];
  const hashes = new Set<string>();
  const seenSrc = new Set<string>();
  const colorBag = new Map<string, { weight: number; roles: Map<string, number> }>();
  const fontBag = new Map<string, { weight: number; roles: Map<string, number> }>();
  const faces = new Set<string>();
  const blockedSheets = new Set<string>();
  const videos: Array<{ src: string; poster: string; page: string }> = [];
  const iconLinks: Array<{ href: string; sizes: string; rel: string }> = [];
  let manifest = '';
  let home: PageData | null = null;
  let n = 0;

  const merge = (
    bag: Map<string, { weight: number; roles: Map<string, number> }>,
    src: Record<string, { weight: number; roles: Record<string, number> }>
  ) => {
    for (const [k, v] of Object.entries(src)) {
      const e = bag.get(k) || { weight: 0, roles: new Map<string, number>() };
      e.weight += v.weight;
      for (const [r, w] of Object.entries(v.roles)) e.roles.set(r, (e.roles.get(r) || 0) + w);
      bag.set(k, e);
    }
  };

  const keep = (a: Omit<SiteAsset, 'id' | 'width' | 'height'>): void => {
    const h = fileHash(a.file);
    if (hashes.has(h)) {
      fs.unlinkSync(a.file);
      return;
    }
    hashes.add(h);
    const size = imageSize(a.file);
    assets.push({ ...a, id: '', width: size.width, height: size.height });
  };

  const visit = async (pageUrl: string, isHome: boolean): Promise<PageData | null> => {
    try {
      await page.goto(pageUrl, { waitUntil: 'networkidle2', timeout: 45000 });
    } catch {
      // networkidle can time out on sites that keep sockets open; use what rendered
    }
    try {
      await page.evaluate(SCROLL_SCRIPT);
      const d = (await page.evaluate(PAGE_SCRIPT)) as PageData;
      const pagePath = new URL(d.finalUrl).pathname || '/';
      pages.push({ url: d.finalUrl, title: d.title, description: d.description, headings: d.headings, text: d.text });
      merge(colorBag, d.colors);
      merge(fontBag, d.fonts);
      d.faces.forEach((f) => faces.add(f));
      d.blockedSheets.forEach((s) => blockedSheets.add(s));
      d.videos.forEach((v) => videos.push({ ...v, page: pagePath }));
      iconLinks.push(...d.icons);
      if (d.manifest && !manifest) manifest = d.manifest;

      if (isHome) {
        await page.evaluate('window.scrollTo(0, 0)');
        await sleep(400);
        const shot = path.join(assetsDir, 'home-viewport.png');
        await page.screenshot({ path: shot });
        keep({ kind: 'screenshot', source: d.finalUrl, file: shot, page: pagePath, alt: 'Homepage, first screen', context: d.headings[0] || '' });
        if (d.logoSel) {
          const f = path.join(assetsDir, 'header-logo.png');
          if (await elementShot(page, d.logoSel, f)) keep({ kind: 'header-logo', source: d.finalUrl, file: f, page: pagePath, alt: 'Header logo', context: '' });
        }
        if (d.ogImage) {
          const f = await downloadRaster(d.ogImage, path.join(assetsDir, 'og-home'));
          if (f) {
            seenSrc.add(d.ogImage);
            keep({ kind: 'og-image', source: d.ogImage, file: f, page: pagePath, alt: 'Social share image', context: d.title });
          }
        }
      } else if (d.ogImage && !seenSrc.has(d.ogImage)) {
        seenSrc.add(d.ogImage);
        const f = await downloadRaster(d.ogImage, path.join(assetsDir, `og-${++n}`));
        if (f) keep({ kind: 'og-image', source: d.ogImage, file: f, page: pagePath, alt: 'Social share image', context: d.title });
      }

      const big = d.imgs
        .filter((im) => !im.inHeader && !seenSrc.has(im.src))
        .filter((im) => (im.w >= 300 && im.h >= 200) || (im.rw >= 280 && im.rh >= 180))
        .sort((a, b) => Math.max(b.w * b.h, b.rw * b.rh * 4) - Math.max(a.w * a.h, a.rw * a.rh * 4))
        .slice(0, MAX_IMAGES_PER_PAGE);
      for (const im of big) {
        if (assets.filter((a) => a.kind === 'image').length >= MAX_IMAGES) break;
        seenSrc.add(im.src);
        const base = path.join(assetsDir, `img-${++n}`);
        let file = await downloadRaster(im.src, base);
        if (!file && (await elementShot(page, im.sel, `${base}.png`))) file = `${base}.png`;
        if (file) keep({ kind: 'image', source: im.src, file, page: pagePath, alt: im.alt, context: im.context });
      }
      return d;
    } catch (err) {
      console.warn(`crawl: ${pageUrl} failed:`, (err as Error).message);
      return null;
    }
  };

  home = await visit(startUrl, true);
  if (home) {
    for (const u of await discoverPages(home.finalUrl, home.links)) await visit(u, false);
  }
  await page.close();

  // videos: one still frame each (a hero loop is often the brand's own backdrop)
  const seenVideo = new Set<string>();
  for (const v of videos) {
    if (seenVideo.size >= MAX_VIDEOS) break;
    if (v.poster && !seenSrc.has(v.poster)) {
      seenSrc.add(v.poster);
      const f = await downloadRaster(v.poster, path.join(assetsDir, `poster-${++n}`));
      if (f) keep({ kind: 'video-frame', source: v.poster, file: f, page: v.page, alt: 'Video poster', context: '' });
    }
    if (!v.src || seenVideo.has(v.src)) continue;
    seenVideo.add(v.src);
    try {
      const r = await fetch(v.src, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
      const len = Number(r.headers.get('content-length') || 0);
      if (!r.ok || len > MAX_VIDEO_BYTES) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_VIDEO_BYTES) continue;
      const vid = path.join(assetsDir, `video-${++n}.bin`);
      fs.writeFileSync(vid, buf);
      const frame = path.join(assetsDir, `video-${n}-frame.jpg`);
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', '1.5', '-i', vid, '-frames:v', '1', '-q:v', '2', frame], { timeout: 30000 });
      fs.unlinkSync(vid);
      if (fs.existsSync(frame)) keep({ kind: 'video-frame', source: v.src, file: frame, page: v.page, alt: 'Frame from site video', context: '' });
    } catch {
      // a video we cannot fetch or decode is simply not evidence
    }
  }

  // icons: declared links, the web manifest, then the conventional paths
  if (manifest) {
    try {
      const m = JSON.parse(await fetchText(manifest)) as { icons?: Array<{ src: string; sizes?: string }> };
      for (const i of m.icons || []) iconLinks.push({ href: new URL(i.src, manifest).href, sizes: i.sizes || '', rel: 'manifest' });
    } catch {
      // no usable manifest
    }
  }
  const origin = new URL(home?.finalUrl || startUrl).origin;
  iconLinks.push({ href: `${origin}/apple-touch-icon.png`, sizes: '180x180', rel: 'fallback' });
  iconLinks.push({ href: `${origin}/favicon.ico`, sizes: '', rel: 'fallback' });
  const sizeOf = (s: string) => Math.max(0, ...s.split(/\s+/).map((x) => Number(x.split('x')[0]) || 0));
  const orderedIcons = [...new Map(iconLinks.map((i) => [i.href, i])).values()].sort((a, b) => sizeOf(b.sizes) - sizeOf(a.sizes));
  let iconCount = 0;
  for (const icon of orderedIcons) {
    if (iconCount >= 4) break;
    const base = path.join(assetsDir, `icon-${++n}`);
    let file = /\.(svg|ico)(\?|$)/i.test(icon.href) ? null : await downloadRaster(icon.href, base);
    if (!file && (await rasterizeInBrowser(opts.browser, icon.href, `${base}.png`))) file = `${base}.png`;
    if (!file) continue;
    const before = assets.length;
    keep({ kind: 'icon', source: icon.href, file, page: '/', alt: `${icon.rel} ${icon.sizes}`.trim(), context: '' });
    if (assets.length > before) iconCount++;
  }

  // @font-face rules from stylesheets the page could not read (cross-origin)
  for (const href of [...blockedSheets].slice(0, 6)) {
    const css = await fetchText(href);
    for (const m of css.matchAll(/@font-face\s*{[^}]*}/g)) {
      faces.add(m[0].replace(/url\((["']?)([^"')]+)\1\)/g, (_s, _q, u: string) => `url("${new URL(u, href).href}")`));
    }
  }

  const ranked = (bag: Map<string, { weight: number; roles: Map<string, number> }>, limit: number): WeightedEvidence[] =>
    [...bag.entries()]
      .sort((a, b) => b[1].weight - a[1].weight)
      .slice(0, limit)
      .map(([value, e]) => ({
        value,
        weight: Math.round(e.weight),
        roles: [...e.roles.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r]) => r),
      }));
  const fonts = ranked(fontBag, 6);
  const fontNames = new Set(fonts.map((f) => f.value.toLowerCase()));
  const fontFaceCss = [...faces]
    .filter((f) => {
      const fam = f.match(/font-family:\s*["']?([^;"']+)/i)?.[1]?.trim().toLowerCase();
      return !!fam && fontNames.has(fam);
    })
    .slice(0, 40)
    .join('\n');

  let source: CrawlResult['source'] = 'browser';
  const textLength = pages.reduce((s, p) => s + p.text.trim().length, 0);
  if (textLength < 300) {
    const exa = await exaText(startUrl);
    if (exa) {
      source = 'exa';
      pages.unshift({ url: startUrl, title: exa.title, description: '', headings: [], text: exa.text.slice(0, 20000) });
    }
  }
  if (!pages.length) throw new Error(`Could not load ${startUrl} in the browser, and no fallback text was available.`);

  assets.forEach((a, i) => (a.id = `a${i + 1}`));
  const finalUrl = home?.finalUrl || startUrl;
  return {
    url: finalUrl,
    origin,
    domain: bareHost(new URL(finalUrl).hostname),
    siteName: home?.siteName || '',
    title: home?.title || pages[0].title,
    description: home?.description || '',
    themeColor: home?.themeColor || '',
    pageBackground: home?.bodyBg || '',
    pages,
    assets,
    colors: ranked(colorBag, 16),
    fonts,
    fontFaceCss,
    source,
    crawledAt: new Date().toISOString(),
  };
}
