import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

async function cropTopLeft(dataUrl: string, cropH: number, cropW: number, offY: number, offX: number): Promise<string> {
  const tmp = path.join(os.tmpdir(), `logo-${Date.now()}`);
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return dataUrl;
  const inFile = `${tmp}-in.${m[1].includes('png') ? 'png' : 'jpg'}`;
  fs.writeFileSync(inFile, Buffer.from(m[2], 'base64'));
  const outFile = `${tmp}-out.png`;
  try {
    execFileSync('sips', ['-c', String(cropH), String(cropW), '--cropOffset', String(offY), String(offX), inFile, '-o', outFile], { timeout: 10000 });
    const buf = fs.readFileSync(outFile);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return dataUrl;
  } finally {
    try { fs.unlinkSync(inFile); } catch {}
    try { fs.unlinkSync(outFile); } catch {}
  }
}

export async function fetchLogoDataUrl(siteUrl: string, html: string, extraCandidates: string[] = []): Promise<{ dataUrl: string; source: string } | null> {
  let domain: string;
  try {
    domain = new URL(siteUrl).hostname;
  } catch {
    return null;
  }
  const candidates: Array<{ url: string; source: string }> = [];

  for (const extra of extraCandidates) {
    if (extra) {
      try {
        candidates.unshift({ url: new URL(extra, siteUrl).href, source: 'exa-image' });
      } catch {
        // invalid URL, skip
      }
    }
  }
  const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)
    || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (og?.[1]) candidates.push({ url: new URL(og[1], siteUrl).href, source: 'og:image' });

  const appleIcon = html.match(/<link[^>]+rel=["'][^"']*apple-touch-icon[^"']*["'][^>]+href=["']([^"']+)["']/i);
  if (appleIcon?.[1]) candidates.push({ url: new URL(appleIcon[1], siteUrl).href, source: 'apple-touch-icon' });

  const iconLink = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i);
  if (iconLink?.[1]) candidates.push({ url: new URL(iconLink[1], siteUrl).href, source: 'link[icon]' });

  candidates.push({ url: `https://${domain}/apple-touch-icon.png`, source: 'apple-touch-icon.png' });
  candidates.push({ url: `https://${domain}/favicon.ico`, source: 'favicon.ico' });
  candidates.push({ url: `https://www.google.com/s2/favicons?domain=${domain}&sz=256`, source: 'google-favicon' });

  for (const c of candidates) {
    try {
      const res = await fetch(c.url, {
        signal: AbortSignal.timeout(10000),
        headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' },
      });
      if (!res.ok) continue;
      const ct = res.headers.get('content-type') || '';
      const isGoogle = c.url.startsWith('https://www.google.com/s2');
      if (!ct.startsWith('image/') && !isGoogle) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 500) continue;
      let dataUrl = `data:${ct || 'image/png'};base64,${buf.toString('base64')}`;
      if ((c.source === 'og:image' || c.source === 'exa-image') && !ct.includes('svg')) {
        dataUrl = await cropTopLeft(dataUrl, 90, 300, 25, 25);
      }
      return { dataUrl, source: c.source };
    } catch {
      continue;
    }
  }
  return null;
}
