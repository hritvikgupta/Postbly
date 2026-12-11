import fs from 'fs';
import path from 'path';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { BrandProfile } from '../src/types/brand';
import { CrawlResult, normalizeSiteUrl } from './scraper';
import { learnBrand, visionDataUrl } from './pipeline';
import { getBrand, listBrands, saveBrand } from './brandStore';
import { loadPlan } from './planner';
import { launchBrowser } from './platforms';
import { mediaUrl, runChatTurn, toCard, type ChatEvent, type PostCard } from './chatAgent';
import { saveScreen, toScreen, type Screen } from './screens';
import { handleVideoCallback } from './video/claudeVideo';
import { sessionJobs } from './video/videoQueue';
import { syncBrandLook } from './video/openDesignVideo';
import { getPlan, listPlans } from './contentPlan';
import { CREDIT_PRICES, creditBalance, creditsAvailable } from './credits';
import { PLANS, account, activeSlot, addBrand, brandSlots, creditHistory, ownerOfBrand, ownsBrand, setPlan, switchBrand, updateSlot, type PlanId } from './account';
import { getCookie } from 'hono/cookie';
import { SESSION_COOKIE, userForToken } from './auth';
import { SOCIAL_TOOLKITS, connectLink, disconnect, listConnections, type SocialToolkit } from './social/composio';
import {
  addTimeline,
  deleteScreen,
  getScreen,
  listScreens,
  updateScreen,
  createSession,
  deleteSession,
  getSession,
  getTimeline,
  listPosts,
  listSessions,
  savePost,
  touchSession,
} from './db';

// The app's own API: settings, chat sessions, the agent's turns, the post feed
// and the images in it. Everything a user makes is stored in SQLite (server/db.ts).

export const api = new Hono<{ Variables: { userId: string } }>().basePath('/api/app');

// Every route is the signed-in user's (server/auth.ts), except the plans the landing page shows and the old
// video service's callback.
const OPEN = new Set(['/api/app/plans', '/api/app/video-jobs/callback']);
api.use('*', async (c, next) => {
  if (OPEN.has(c.req.path)) return next();
  const user = userForToken(getCookie(c, SESSION_COOKIE));
  if (!user) return c.json({ error: 'Sign in first.' }, 401);
  c.set('userId', user.id);
  return next();
});

// ---------- the brand behind the account ----------

function brandWithCrawl(id: string | null | undefined): { brand: BrandProfile; crawl: CrawlResult } | null {
  const brand = id ? getBrand(id) : undefined;
  if (!brand?.crawlFile || !fs.existsSync(brand.crawlFile)) return null;
  return { brand, crawl: JSON.parse(fs.readFileSync(brand.crawlFile, 'utf-8')) as CrawlResult };
}

// the brand open in the app: the user's active brand slot
function currentBrand(userId: string): { brand: BrandProfile; crawl: CrawlResult } | null {
  return brandWithCrawl(activeSlot(userId)?.brand_id);
}

// brand slots whose site is being learned, by user and slot
const learning = new Map<string, Promise<void>>();
const learningKey = (userId: string, slot: number) => `${userId}:${slot}`;

// Learning a site takes a minute or two (crawl every page, look at the images,
// write the profile), so it runs in the background and the page polls /settings.
function startLearning(userId: string, slot: number, url: string): void {
  updateSlot(userId, slot, { website_url: url, status: 'learning', error: '' });
  const key = learningKey(userId, slot);
  learning.set(
    key,
    (async () => {
      const browser = await launchBrowser();
      try {
        // a site already learned is reused; a new one is crawled
        let { profile } = await learnBrand(url, { browser, refresh: false });
        // A brand is one user's: its chats, posts, edits and social accounts are theirs. A site another user
        // already has is not crawled again, but this user gets their own copy of the brand.
        const owner = ownerOfBrand(profile.id);
        if (owner && owner !== userId) {
          profile = { ...profile, id: `brand-${Date.now()}` };
          saveBrand(profile);
        }
        updateSlot(userId, slot, { brand_id: profile.id, status: 'ready' });
      } catch (err) {
        updateSlot(userId, slot, { status: 'error', error: (err as Error).message.slice(0, 500) });
      } finally {
        await browser.close();
        learning.delete(key);
      }
    })()
  );
}

const domainOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

api.get('/settings', (c) => {
  const userId = c.get('userId');
  const a = account(userId);
  const slot = activeSlot(userId);
  const found = currentBrand(userId);
  const isLearning = (n: number) => learning.has(learningKey(userId, n));
  const statusOf = (s: { slot: number; status: string }) => (isLearning(s.slot) ? 'learning' : s.status === 'learning' ? 'error' : s.status);
  return c.json({
    websiteUrl: slot?.website_url || '',
    brandStatus: slot ? statusOf(slot) : 'none',
    brandError: slot?.status === 'learning' && !isLearning(slot.slot) ? 'Reading the site was interrupted; save the website again.' : slot?.error || '',
    brand: found
      ? {
          id: found.brand.id,
          name: found.brand.brandName,
          domain: found.crawl.domain,
          logoUrl: found.brand.logoUrl || null,
          colors: found.brand.colors,
        }
      : null,
    // every brand of the account, for the brand switcher
    activeSlot: a.active_slot,
    plan: { id: a.plan, name: a.planInfo.name, brands: a.planInfo.brands },
    brands: brandSlots(userId).map((s) => {
      const b = s.brand_id ? getBrand(s.brand_id) : undefined;
      return {
        slot: s.slot,
        status: statusOf(s),
        name: b?.brandName || (s.website_url ? domainOf(s.website_url) : ''),
        domain: s.website_url ? domainOf(s.website_url) : '',
        logoUrl: b?.logoUrl || null,
        included: s.slot <= a.planInfo.brands,
      };
    }),
  });
});

// another brand (Max): an empty slot is added and opened; its website is asked for as at onboarding
api.post('/brands', (c) => {
  const r = addBrand(c.get('userId'));
  return 'error' in r ? c.json(r, 403) : c.json({ ok: true, slot: r.slot });
});

api.put('/brands/active', async (c) => {
  const { slot } = await c.req.json<{ slot?: number }>();
  if (!Number.isInteger(slot) || !switchBrand(c.get('userId'), slot!)) return c.json({ error: 'That brand is not on this plan.' }, 403);
  return c.json({ ok: true });
});

// ---------- the brand's social accounts (Composio) ----------

// which of LinkedIn, X, Instagram and Facebook the open brand has connected
api.get('/social/accounts', async (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'Add your website first, in settings.' }, 409);
  try {
    const connections = await listConnections(found.brand.id);
    return c.json({
      accounts: SOCIAL_TOOLKITS.map((t) => {
        const conn = connections.find((x) => x.toolkit === t.slug);
        return { toolkit: t.slug, name: t.name, connected: conn?.status === 'ACTIVE', status: conn?.status || null };
      }),
    });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// a sign-in link for one of them; the person comes back to the app afterwards
api.post('/social/connect', async (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'Add your website first, in settings.' }, 409);
  const { toolkit } = await c.req.json<{ toolkit?: string }>();
  if (!SOCIAL_TOOLKITS.some((t) => t.slug === toolkit)) return c.json({ error: 'No such platform.' }, 400);
  const origin = new URL(c.req.url).origin;
  try {
    const url = await connectLink(toolkit as SocialToolkit, found.brand.id, `${origin}/app?connected=${toolkit}`);
    return c.json({ url });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

api.delete('/social/:toolkit', async (c) => {
  const found = currentBrand(c.get('userId'));
  const toolkit = c.req.param('toolkit');
  if (!found || !SOCIAL_TOOLKITS.some((t) => t.slug === toolkit)) return c.json({ error: 'No such platform.' }, 400);
  try {
    return c.json({ ok: await disconnect(toolkit as SocialToolkit, found.brand.id) });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

// ---------- the account: plan and credits (never what things cost us) ----------

// the plans, for the landing page's pricing (what a visitor sees: price, credits, brands)
api.get('/plans', (c) => c.json({ plans: Object.values(PLANS), prices: CREDIT_PRICES }));

api.get('/account', (c) => {
  const userId = c.get('userId');
  const a = account(userId);
  return c.json({
    plan: a.planInfo,
    credits: { left: a.credits_left, available: creditsAvailable(userId), monthly: a.planInfo.credits },
    period: { start: a.period_start, end: a.period_end },
    plans: Object.values(PLANS),
    prices: CREDIT_PRICES,
    brands: { used: brandSlots(userId).filter((s) => s.brand_id).length, included: a.planInfo.brands },
    recent: creditHistory(userId),
  });
});

api.put('/account/plan', async (c) => {
  const { plan } = await c.req.json<{ plan?: string }>();
  if (plan !== 'pro' && plan !== 'max') return c.json({ error: 'No such plan.' }, 400);
  setPlan(c.get('userId'), plan as PlanId);
  return c.json({ ok: true });
});

api.put('/settings/website', async (c) => {
  const { url } = await c.req.json<{ url?: string }>();
  if (!url?.trim()) return c.json({ error: 'url is required' }, 400);
  const userId = c.get('userId');
  const slot = activeSlot(userId);
  if (!slot) return c.json({ error: 'No brand is open.' }, 409);
  if (learning.has(learningKey(userId, slot.slot))) return c.json({ error: 'A website is already being learned; wait for it to finish.' }, 409);
  let normalized: string;
  try {
    normalized = normalizeSiteUrl(url);
  } catch {
    return c.json({ error: `"${url}" is not a website address.` }, 400);
  }
  startLearning(userId, slot.slot, normalized);
  return c.json({ ok: true, websiteUrl: normalized, brandStatus: 'learning' });
});

// ---------- the brand profile, as the user can see and correct it ----------

const HEX = /^#[0-9a-f]{6}$/i;
const LOGO_CATEGORIES = ['logo-mark', 'logo-lockup'];

// Everything the posts are made from, plus what the crawl found to choose from.
api.get('/brand', (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'No website learned yet.' }, 404);
  const { brand, crawl } = found;
  return c.json({
    brand: {
      name: brand.brandName,
      tagline: brand.tagline,
      industry: brand.industry,
      description: brand.description,
      audience: brand.audience,
      voice: brand.voice,
      colors: brand.colors,
      fonts: brand.fonts,
      logoUrl: brand.logoUrl || null,
      logoKind: brand.logoKind || null,
      products: brand.products,
      valueProps: brand.valueProps,
      proofPoints: brand.proofPoints || [],
    },
    found: {
      domain: crawl.domain,
      pages: crawl.pages.length,
      colors: crawl.colors.slice(0, 16).map((x) => ({ value: x.value, roles: x.roles })),
      fonts: crawl.fonts.slice(0, 10).map((x) => x.value),
      // the site's own @font-face rules, so the picker can show its fonts as they are
      fontFaceCss: (crawl.fontFaceCss || '').slice(0, 60000),
      // logos first, then every other icon the site has
      logos: crawl.assets
        .filter((a) => LOGO_CATEGORIES.includes(a.category || '') || a.kind === 'icon')
        .sort((a, b) => Number(LOGO_CATEGORIES.includes(b.category || '')) - Number(LOGO_CATEGORIES.includes(a.category || '')))
        .map((a) => ({ id: a.id, category: a.category || a.kind, url: mediaUrl(a.file) })),
      images: crawl.assets
        .filter((a) => !LOGO_CATEGORIES.includes(a.category || '') && a.kind !== 'icon')
        .map((a) => ({ id: a.id, category: a.category || a.kind, description: a.description || '', url: mediaUrl(a.file) })),
    },
  });
});

// A correction to the profile. Only the fields sent change; the next post uses them.
api.put('/brand', async (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'No website learned yet.' }, 404);
  const body = await c.req.json<Record<string, unknown>>();
  const brand = { ...found.brand };
  const text = (k: string) => (typeof body[k] === 'string' ? (body[k] as string).trim() : undefined);
  const list = (k: string) => (Array.isArray(body[k]) ? (body[k] as unknown[]).map((x) => String(x).trim()).filter(Boolean) : undefined);

  if (text('name')) brand.brandName = text('name')!;
  for (const k of ['tagline', 'industry', 'description', 'audience', 'voice'] as const) if (text(k) !== undefined) brand[k] = text(k)!;
  if (body.colors && typeof body.colors === 'object') {
    const colors = { ...brand.colors };
    for (const [k, v] of Object.entries(body.colors as Record<string, unknown>)) {
      if (!(k in colors)) continue;
      if (typeof v !== 'string' || !HEX.test(v)) return c.json({ error: `${k} must be a colour like #7140bd` }, 400);
      colors[k as keyof typeof colors] = v.toLowerCase();
    }
    brand.colors = colors;
  }
  if (body.fonts && typeof body.fonts === 'object') {
    const f = body.fonts as Record<string, unknown>;
    brand.fonts = {
      heading: typeof f.heading === 'string' && f.heading.trim() ? f.heading.trim() : brand.fonts.heading,
      body: typeof f.body === 'string' && f.body.trim() ? f.body.trim() : brand.fonts.body,
    };
  }
  if (Array.isArray(body.products))
    brand.products = (body.products as Array<Record<string, unknown>>)
      .map((p) => ({ name: String(p?.name ?? '').trim(), description: String(p?.description ?? '').trim() }))
      .filter((p) => p.name);
  if (list('valueProps')) brand.valueProps = list('valueProps')!;
  if (list('proofPoints')) brand.proofPoints = list('proofPoints')!;

  // the logo: one the crawl found, or an image the user uploaded
  if (typeof body.logoAssetId === 'string') {
    const asset = found.crawl.assets.find((a) => a.id === body.logoAssetId);
    if (!asset) return c.json({ error: 'No such image on the site.' }, 400);
    brand.logoUrl = visionDataUrl(asset.file, 512);
  }
  if (typeof body.logoDataUrl === 'string') {
    if (!/^data:image\/(png|jpeg|webp);base64,/.test(body.logoDataUrl)) return c.json({ error: 'The logo must be a PNG, JPEG or WebP image.' }, 400);
    if (body.logoDataUrl.length > 3_000_000) return c.json({ error: 'The logo is too large; use one under 2 MB.' }, 400);
    brand.logoUrl = body.logoDataUrl;
  }
  if (body.logoKind === 'mark' || body.logoKind === 'lockup') brand.logoKind = body.logoKind;

  saveBrand(brand);
  // the new look goes to OpenDesign at once, so the next video already follows it
  syncBrandLook(brand).catch((err) => console.warn('[opendesign] brand sync failed:', (err as Error).message));
  return c.json({ ok: true });
});

// ---------- product screens: screenshots of the brand's own product, for videos ----------

const screenCard = (sc: Screen) => ({ ...sc, url: mediaUrl(sc.file) });

api.get('/screens', (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ screens: [] });
  return c.json({ screens: listScreens(found.brand.id).map(toScreen).map(screenCard) });
});

// one image per request; it is looked at (page name, where its tabs and rows are) before it is stored
api.post('/screens', async (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'Add your website first, in settings.' }, 409);
  const { dataUrl } = await c.req.json<{ dataUrl?: string }>();
  if (!dataUrl) return c.json({ error: 'dataUrl is required' }, 400);
  try {
    return c.json({ screen: screenCard(await saveScreen(found.brand.id, dataUrl)) });
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

api.patch('/screens/:id', async (c) => {
  const cur = getScreen(c.req.param('id'));
  if (!cur || !ownsBrand(c.get('userId'), cur.brand_id)) return c.json({ error: 'No such screen' }, 404);
  const body = await c.req.json<{ label?: string; approved?: boolean; position?: number }>();
  updateScreen(cur.id, {
    ...(typeof body.label === 'string' && body.label.trim() ? { label: body.label.trim().slice(0, 40) } : {}),
    ...(typeof body.approved === 'boolean' ? { approved: body.approved ? 1 : 0 } : {}),
    ...(Number.isInteger(body.position) ? { position: body.position } : {}),
  });
  return c.json({ screen: screenCard(toScreen(getScreen(cur.id)!)) });
});

api.delete('/screens/:id', (c) => {
  const cur = getScreen(c.req.param('id'));
  if (cur && ownsBrand(c.get('userId'), cur.brand_id)) {
    deleteScreen(cur.id);
    fs.rmSync(cur.file, { force: true });
  }
  return c.json({ ok: true });
});

// ---------- chat sessions ----------

// the chats of the brand that is open
api.get('/sessions', (c) => {
  const found = currentBrand(c.get('userId'));
  return c.json({ sessions: found ? listSessions(found.brand.id) : [] });
});

api.post('/sessions', (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ error: 'Add your website first, in settings.' }, 409);
  return c.json({ session: createSession(found.brand.id) });
});

// a chat is the user's when its brand is
const ownSession = (userId: string, id: string) => {
  const session = getSession(id);
  return session && ownsBrand(userId, session.brand_id) ? session : undefined;
};

api.get('/sessions/:id', (c) => {
  const session = ownSession(c.get('userId'), c.req.param('id'));
  if (!session) return c.json({ error: 'No such session' }, 404);
  // videos still queued or being made in this chat: the page keeps checking until they arrive
  const videos = sessionJobs(session.id).filter((j) => j.status === 'queued' || j.status === 'running').length;
  return c.json({ session, timeline: getTimeline(session.id), busy: busy.has(session.id), videos });
});

api.delete('/sessions/:id', (c) => {
  if (ownSession(c.get('userId'), c.req.param('id'))) deleteSession(c.req.param('id'));
  return c.json({ ok: true });
});

const busy = new Set<string>();

// One turn of the conversation, streamed as server-sent events: the agent's
// text as it is written, each step it takes, and every post it makes.
api.post('/sessions/:id/messages', async (c) => {
  const userId = c.get('userId');
  const session = ownSession(userId, c.req.param('id'));
  if (!session) return c.json({ error: 'No such session' }, 404);
  const { text, platform = '', size: asked = '' } = await c.req.json<{ text?: string; platform?: string; size?: string }>();
  const size = ['4:5', '1:1', '16:9', '9:16'].includes(asked) ? asked : '';
  if (!text?.trim()) return c.json({ error: 'text is required' }, 400);
  // a chat speaks for the brand it was started for
  const found = brandWithCrawl(session.brand_id);
  if (!found) return c.json({ error: 'Add your website first, in settings.' }, 409);
  if (busy.has(session.id)) return c.json({ error: 'This chat is still working on the last message.' }, 409);

  addTimeline(session.id, 'user', { text, platform, size });
  touchSession(session.id, session.title === 'New chat' ? text.trim().split('\n')[0].slice(0, 60) : undefined);
  busy.add(session.id);

  return streamSSE(c, async (stream) => {
    // the turn keeps going if the page is closed; what it makes is stored either way
    const emit = (e: ChatEvent) => {
      if (!stream.aborted) stream.writeSSE({ data: JSON.stringify(e) }).catch(() => {});
    };
    try {
      await runChatTurn({ sessionId: session.id, text, platform, size, brand: found.brand, crawl: found.crawl, userId, emit });
    } finally {
      busy.delete(session.id);
      touchSession(session.id);
    }
  });
});

// ---------- videos made by the video service ----------

// The video service (video-service/, Claude Code) calls this while it works and when the video is done.
// A delivered video is stored as a post and added to the chat it was asked in, even if that turn has ended.
api.post('/video-jobs/callback', async (c) => {
  const done = await handleVideoCallback(await c.req.json());
  if (!done) return c.json({ error: 'No such video job' }, 404);
  if (done.row) {
    savePost(done.row);
    addTimeline(done.meta.sessionId, 'post', toCard(done.row));
  }
  return c.json({ ok: true });
});

// ---------- the post feed ----------

api.get('/posts', (c) => {
  const found = currentBrand(c.get('userId'));
  if (!found) return c.json({ posts: [] });
  // posts made outside the chat (the plan's rotation, direct calls) join the feed too
  for (const p of loadPlan(found.brand).posts) {
    savePost({
      id: p.id,
      brand_id: found.brand.id,
      session_id: null,
      created_at: p.createdAt,
      format: p.format,
      slides: p.slides ?? p.headlines.length,
      platforms: JSON.stringify(Object.keys(p.files)),
      caption: p.caption,
      headlines: JSON.stringify(p.headlines),
      files: JSON.stringify(p.files),
      brief: p.brief ?? null,
      why: p.note ?? null,
      sells: p.cta ? 1 : 0,
    });
  }
  return c.json({ posts: listPosts(found.brand.id).map(toCard) });
});

// ---------- every post ever made, for every website ----------

const PLATFORM_DIR = /^(linkedin|instagram|twitter|facebook)-(\d+)$/;

// the account's credits and what each thing costs
api.get('/credits', (c) => c.json({ balance: creditBalance(c.get('userId')), prices: CREDIT_PRICES }));

// the brand's weekly content plans (written by the editor agent), newest first
api.get('/content-plans', (c) => {
  const found = currentBrand(c.get('userId'));
  return c.json({ plans: found ? listPlans(found.brand) : [] });
});
api.get('/content-plans/:week', (c) => {
  const found = currentBrand(c.get('userId'));
  const plan = found ? getPlan(found.brand, c.req.param('week')) : null;
  return plan ? c.json({ plan }) : c.json({ error: 'No plan for that week' }, 404);
});

// the open brand's posts (Posts and Calendar follow the brand chosen in the switcher)
api.get('/library', (c) => {
  const open = activeSlot(c.get('userId'))?.brand_id;
  const brands = listBrands().filter((b) => b.id === open);
  const posts: Array<PostCard & { brand: { id: string; name: string; domain: string; logoUrl: string | null; colors: BrandProfile['colors'] }; source: string }> = [];
  const seen = new Set<string>();
  const brandOf = (b: BrandProfile) => ({
    id: b.id,
    name: b.brandName,
    domain: (() => {
      try {
        return new URL(b.url).hostname.replace(/^www\./, '');
      } catch {
        return b.url;
      }
    })(),
    logoUrl: b.logoUrl || null,
    colors: b.colors,
  });

  for (const b of brands) {
    const brand = brandOf(b);
    // posts from the chat and the content plan
    const rows = listPosts(b.id);
    const inDb = new Set(rows.map((r) => r.id));
    const plan = b.crawlFile ? loadPlan(b).posts : [];
    for (const r of rows) {
      posts.push({ ...toCard(r), brand, source: r.session_id ? 'chat' : 'plan' });
      seen.add(r.id);
    }
    for (const p of plan) {
      if (inDb.has(p.id)) continue;
      posts.push({
        id: p.id,
        createdAt: p.createdAt,
        format: p.format,
        slides: p.slides ?? p.headlines.length,
        caption: p.caption,
        headlines: p.headlines,
        sells: p.cta,
        brief: p.brief ?? null,
        why: p.note ?? null,
        sessionId: null,
        images: Object.fromEntries(Object.entries(p.files).map(([k, v]) => [k, v.map(mediaUrl)])),
        brand,
        source: 'plan',
      });
    }

    // the launch decks: <platform>-<ts> folders, each drawn from the storyboard written just before it
    const dir = path.join('.data', 'campaigns', b.id);
    if (!fs.existsSync(dir)) continue;
    const entries = fs.readdirSync(dir);
    const boards = entries
      .map((e) => e.match(/^storyboard-(\d+)\.json$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => ({ ts: Number(m[1]), file: path.join(dir, m[0]) }))
      .sort((x, y) => x.ts - y.ts);
    const decks = new Map<number, { ts: number; images: Record<string, string[]> }>();
    for (const e of entries) {
      const m = e.match(PLATFORM_DIR);
      if (!m) continue;
      const ts = Number(m[2]);
      const pngs = fs
        .readdirSync(path.join(dir, e))
        .filter((f) => /^slide-\d+.*\.png$/.test(f))
        .sort((x, y) => Number(x.match(/\d+/)![0]) - Number(y.match(/\d+/)![0]));
      if (!pngs.length) continue;
      const board = [...boards].reverse().find((sb) => sb.ts <= ts);
      const key = board?.ts ?? ts;
      const deck = decks.get(key) || { ts, images: {} };
      deck.images[m[1]] = pngs.map((f) => mediaUrl(path.join(dir, e, f)));
      deck.ts = Math.min(deck.ts, ts);
      decks.set(key, deck);
    }
    for (const [key, deck] of decks) {
      const id = `deck-${b.id}-${key}`;
      if (seen.has(id)) continue;
      let story = '';
      let headlines: string[] = [];
      const board = boards.find((sb) => sb.ts === key);
      if (board) {
        try {
          const j = JSON.parse(fs.readFileSync(board.file, 'utf-8')) as { story?: string; slides?: Array<{ headline?: string }> };
          story = j.story || '';
          headlines = (j.slides || []).map((x) => x.headline || '').filter(Boolean);
        } catch {
          // an unreadable storyboard leaves the deck without words, not out of the library
        }
      }
      const count = Math.max(...Object.values(deck.images).map((v) => v.length));
      posts.push({
        id,
        createdAt: new Date(deck.ts).toISOString(),
        format: 'carousel',
        slides: count,
        caption: story,
        headlines,
        sells: true,
        brief: null,
        why: null,
        sessionId: null,
        images: deck.images,
        brand,
        source: 'deck',
      });
    }
  }
  posts.sort((x, y) => Date.parse(y.createdAt) - Date.parse(x.createdAt));
  return c.json({ posts });
});

// ---------- images the pipeline made ----------

const DATA_ROOT = path.resolve('.data');
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.mp4': 'video/mp4' };

api.get('/media/*', (c) => {
  const rel = decodeURIComponent(c.req.path.slice('/api/app/media/'.length));
  const file = path.resolve(DATA_ROOT, rel);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!file.startsWith(DATA_ROOT + path.sep) || !type || !fs.existsSync(file)) return c.notFound();
  // a video is played in ranges, so the player can start before it has it all and seek
  const range = c.req.header('range');
  if (type === 'video/mp4' && range) {
    const size = fs.statSync(file).size;
    const [a, b] = range.replace(/bytes=/, '').split('-');
    const start = Number(a) || 0;
    const end = b ? Math.min(Number(b), size - 1) : Math.min(start + 4_000_000, size - 1);
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(end - start + 1);
    fs.readSync(fd, buf, 0, buf.length, start);
    fs.closeSync(fd);
    return c.body(buf, 206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': String(buf.length) });
  }
  return c.body(fs.readFileSync(file), 200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=31536000, immutable' });
});
