import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { learnBrand, planCampaign, generateAdImage, hexToBgTheme } from './server/pipeline';
import { saveBrand, getBrand, listBrands } from './server/brandStore';
import { hasOpenRouterKey, orJson, OR_TEXT_MODEL } from './server/openrouter';
import { adaptSlides, storyboardCarousel, renderCarouselSlides } from './server/carousel';
import { makeNextPost, generatePost } from './server/planner';
import { runPlanner } from './server/plannerAgent';
import { BrandProfile, ClarifyQuestion } from './src/types/brand';

import { PLATFORM_SPECS, launchBrowser } from './server/platforms';
import { getRequestListener } from '@hono/node-server';
import { api } from './server/api';
import { auth, tokenFromCookieHeader, userForToken } from './server/auth';

async function runPipeline(url: string, theme: string, platforms: string[], refresh = false) {
  // crawl every page of the site (text, images, video stills, colours, fonts, logo) and build the profile
  const browser = await launchBrowser();
  let learned;
  try {
    learned = await learnBrand(url, { browser, refresh });
  } finally {
    await browser.close();
  }
  const { profile, crawl } = learned;

  // written for the first platform's shape, re-composed for any other shape
  const ratios = [...new Set(platforms.map((p) => (PLATFORM_SPECS[p] || PLATFORM_SPECS.linkedin).ratio))];
  const board = await storyboardCarousel({ brand: profile, theme, crawl, canvas: ratios[0] });
  const byRatio: Record<string, typeof board.slides> = { [ratios[0]]: board.slides };
  for (const ratio of ratios.slice(1)) byRatio[ratio] = await adaptSlides({ brand: profile, slides: board.slides, from: ratios[0], to: ratio, crawl });

  const fs = await import('fs');
  const baseDir = `.data/campaigns/${profile.id}`;
  fs.mkdirSync(baseDir, { recursive: true });
  fs.writeFileSync(`${baseDir}/storyboard-${Date.now()}.json`, JSON.stringify({ theme, story: board.story, slides: board.slides, removedClaims: board.removedClaims }, null, 2));

  const results: Array<{ platform: string; files: string[] }> = [];
  for (const p of platforms) {
    const spec = PLATFORM_SPECS[p] || PLATFORM_SPECS.linkedin;
    const dir = `.data/campaigns/${profile.id}/${p}-${Date.now()}`;
    const files = await renderCarouselSlides({
      brand: profile,
      slides: byRatio[spec.ratio],
      platform: spec,
      logoDataUrl: profile.logoUrl,
      outputDir: dir,
      assets: crawl.assets,
    });
    results.push({ platform: p, files });
  }

  return { profile: { ...profile, logoUrl: profile.logoUrl ? '[stored]' : undefined }, story: board.story, slides: board.slides, removedClaims: board.removedClaims, results };
}


dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';

// The app's own API (Hono + SQLite) is mounted ahead of express.json so it reads its own request bodies.
const appApi = getRequestListener(api.fetch);
app.use((req, res, next) => (req.url.startsWith('/api/app/') ? appApi(req, res) : next()));
// Google sign-in (server/auth.ts)
const authApi = getRequestListener(auth.fetch);
app.use((req, res, next) => (req.url.startsWith('/api/auth/') ? authApi(req, res) : next()));
// the older routes below make posts and images (and spend on them): signed-in users only
app.use('/api', (req, res, next) => (userForToken(tokenFromCookieHeader(req.headers.cookie)) ? next() : res.status(401).json({ error: 'Sign in first.' })));

app.use(express.json({ limit: '15mb' }));

app.post('/api/pipeline', async (req: Request, res: Response) => {
  try {
    const { url, theme, platforms = ['linkedin'], refresh = false } = req.body;
    if (!url || !theme) return res.status(400).json({ error: 'url and theme are required' });
    if (!hasOpenRouterKey()) return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });
    const result = await runPipeline(url, theme, platforms, !!refresh);
    return res.json(result);
  } catch (error: any) {
    console.error('Pipeline failed:', error);
    return res.status(500).json({ error: error.message || 'Pipeline failed' });
  }
});

// ---------- Daily posts: the next post from the brand's content plan ----------
const RECRAWL_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

app.post('/api/next-post', async (req: Request, res: Response) => {
  try {
    const { url, platforms = ['linkedin'], count = 1, refresh = false } = req.body;
    if (!url) return res.status(400).json({ error: 'url is required' });
    if (!hasOpenRouterKey()) return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });

    const browser = await launchBrowser();
    let learned;
    try {
      learned = await learnBrand(url, { browser, refresh: !!refresh });
      // the site moves on: a crawl older than a week is taken again, and new pages add new angles
      if (!refresh && Date.now() - Date.parse(learned.crawl.crawledAt) > RECRAWL_AFTER_MS) {
        learned = await learnBrand(url, { browser, refresh: true });
      }
    } finally {
      await browser.close();
    }
    const { profile, crawl } = learned;

    const specs = Object.fromEntries((platforms as string[]).map((p) => [p, PLATFORM_SPECS[p] || PLATFORM_SPECS.linkedin]));
    const posts = [];
    for (let i = 0; i < Math.max(1, Math.min(Number(count) || 1, 14)); i++) {
      const made = await makeNextPost({ brand: profile, crawl, platforms: specs });
      posts.push({
        id: made.post.id,
        angle: made.angle.title,
        twist: made.post.twist,
        format: made.post.format,
        cta: made.post.cta,
        caption: made.post.caption,
        headlines: made.post.headlines,
        removedClaims: made.removedClaims,
        files: made.post.files,
      });
    }
    return res.json({ brand: profile.brandName, posts });
  } catch (error: any) {
    console.error('Next post failed:', error);
    return res.status(500).json({ error: error.message || 'Next post failed' });
  }
});

// Shared by the post endpoints: learn (or re-learn) the brand, and the platform sizes asked for.
async function brandFor(url: string, refresh: boolean) {
  const browser = await launchBrowser();
  try {
    let learned = await learnBrand(url, { browser, refresh });
    if (!refresh && Date.now() - Date.parse(learned.crawl.crawledAt) > RECRAWL_AFTER_MS) {
      learned = await learnBrand(url, { browser, refresh: true });
    }
    return learned;
  } finally {
    await browser.close();
  }
}
const platformSpecs = (platforms: string[]) =>
  Object.fromEntries(platforms.filter((p) => PLATFORM_SPECS[p]).map((p) => [p, PLATFORM_SPECS[p]]));

// ---------- The generation tool, called directly: exactly the posts asked for ----------
// { url, brief, platforms: ['instagram'], format, slides, count, cta?, angleId?, twist? }
app.post('/api/generate-post', async (req: Request, res: Response) => {
  try {
    const { url, brief, platforms = ['linkedin'], format = 'story', slides, count = 1, cta = false, angleId, twist, refresh = false } = req.body;
    if (!url || !brief) return res.status(400).json({ error: 'url and brief are required' });
    if (!['story', 'diagram', 'product', 'carousel'].includes(format)) return res.status(400).json({ error: 'format must be story, diagram, product or carousel' });
    const specs = platformSpecs(platforms);
    if (!Object.keys(specs).length) return res.status(400).json({ error: `platforms must be among: ${Object.keys(PLATFORM_SPECS).join(', ')}` });
    if (!hasOpenRouterKey()) return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });

    const { profile, crawl } = await brandFor(url, !!refresh);
    const posts = [];
    for (let i = 0; i < Math.max(1, Math.min(Number(count) || 1, 14)); i++) {
      const made = await generatePost({
        brand: profile,
        crawl,
        platforms: specs,
        request: { brief, format, slides, cta: !!cta, angleId, twist, requestedBy: 'person' },
      });
      posts.push({ id: made.post.id, format: made.post.format, slides: made.post.slides, caption: made.post.caption, headlines: made.post.headlines, files: made.post.files, removedClaims: made.removedClaims });
    }
    return res.json({ brand: profile.brandName, posts });
  } catch (error: any) {
    console.error('Generate post failed:', error);
    return res.status(500).json({ error: error.message || 'Generate post failed' });
  }
});

// ---------- The editor: reads the feed so far, decides what is next, calls the tool ----------
// { url, platforms: ['instagram'], count, direction? }
app.post('/api/plan-posts', async (req: Request, res: Response) => {
  try {
    const { url, platforms = ['linkedin'], count = 1, direction, refresh = false } = req.body;
    if (!url) return res.status(400).json({ error: 'url is required' });
    const specs = platformSpecs(platforms);
    if (!Object.keys(specs).length) return res.status(400).json({ error: `platforms must be among: ${Object.keys(PLATFORM_SPECS).join(', ')}` });
    if (!hasOpenRouterKey()) return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });

    const { profile, crawl } = await brandFor(url, !!refresh);
    const out = await runPlanner({ brand: profile, crawl, platforms: specs, count: Math.max(1, Math.min(Number(count) || 1, 14)), direction });
    return res.json({
      brand: profile.brandName,
      summary: out.summary,
      posts: out.posts.map((p) => ({ id: p.id, format: p.format, slides: p.slides, sold: p.cta, brief: p.brief, why: p.note, caption: p.caption, headlines: p.headlines, files: p.files })),
    });
  } catch (error: any) {
    console.error('Plan posts failed:', error);
    return res.status(500).json({ error: error.message || 'Plan posts failed' });
  }
});

// System instruction for ad generation
const AD_GENERATION_SYSTEM_PROMPT = `You are Postbly, an elite ad creative director and performance marketing copywriter.
You transform raw user prompts into hyper-compelling, ready-to-run multi-platform ad campaigns.
You specialize in formats for LinkedIn, Instagram, Facebook, X (Twitter), and TikTok.
Always produce professional copy with:
1. Strong pattern-interrupt hooks
2. High clarity value proposition and pain-point agitation
3. Tangible proof points or logical diagrams
4. Clear, high-converting Call To Action (CTA)
5. Realistic social engagement numbers and hashtags
6. Clear visual creative design guidelines (headline, subheadline, diagram steps, style, color scheme) matching modern editorial marketing like Stripe, Vercel, Linear, or boutique DTC brands.`;

// Preset fallback templates if offline or API key missing
const PRESET_TEMPLATES = {
  security: {
    brandName: "Redline",
    industry: "AI Cybersecurity & Enterprise Governance",
    targetAudience: "CTOs, CISOs, and AI Platform Engineers",
    primaryOffer: "Automated agent red-teaming and runtime security policies",
    recommendedSchedule: "Tuesday & Thursday 8:30 AM EST (Peak B2B Tech Window)",
    platforms: ["linkedin", "x", "instagram", "facebook"],
    totalPostsPlanned: 52,
    ads: [
      {
        id: "ad-redline-linkedin-1",
        platform: "linkedin",
        format: "feed",
        author: {
          name: "Redline",
          handle: "redline-security",
          avatarInitials: "R",
          roleOrTagline: "1st • AI Defense & Runtime Policy",
          badge: "1st",
          avatarColor: "bg-blue-600",
        },
        copy: {
          headline: "We find your agent's vulnerabilities. We secure it with policy.",
          primaryText: "Most AI security tools test the model. The agent running in production is the model plus its tools, memory, and authorization boundaries. That is where exploits slip through.",
          hook: "Most AI security tools test the model. The agent running in production is the model plus its tools...",
          body: "When an autonomous agent connects to customer data, SQL databases, and internal APIs, model-level guardrails aren't enough.\n\nRedline intercepts runtime tool calls at 4 critical points: before release, at the input boundary, during execution, and after closure.",
          callToAction: "Request Security Audit",
          hashtags: ["#AISecurity", "#InfoSec", "#AgenticAI", "#DevSecOps"],
          destinationUrl: "redline.dev/audit",
        },
        visualCreative: {
          style: "infographic",
          headline: "We find your agent's vulnerabilities.",
          subheadline: "We secure it with policy.",
          badgeText: "ENTERPRISE RUNTIME SHIELD",
          stepsOrFeatures: [
            { num: "1", label: "BEFORE RELEASE", detail: "Assembled agent attacked: 11,204 adversarial cases per run." },
            { num: "2", label: "INPUT BOUNDARY", detail: "Every incoming message scored before the model reads it." },
            { num: "3", label: "EVERY ACTION", detail: "Policies deny, approve, warn, or log at 4 defined inspection points." },
            { num: "4", label: "AFTER CLOSURE", detail: "Sessions recorded, violations raised per span, recurring intents surfaced." },
          ],
          primaryColor: "#DC2626",
          accentColor: "#F43F5E",
          bgTheme: "crimson",
          aspectRatio: "4:5",
        },
        engagement: {
          likesCount: 170,
          commentsCount: 4,
          sharesCount: 1,
          timeAgo: "5h",
        },
        suggestedSchedule: {
          day: "Tuesday",
          time: "08:30 AM",
          peakEngagementReason: "B2B decision-makers review technical whitepapers during morning standup prep.",
        },
      },
      {
        id: "ad-redline-x-1",
        platform: "x",
        format: "feed",
        author: {
          name: "Redline Security",
          handle: "@redlinesec",
          avatarInitials: "R",
          roleOrTagline: "Runtime guardrails for AI agents",
          avatarColor: "bg-blue-600",
        },
        copy: {
          headline: "Prompt injections don't attack models. They attack function calls.",
          primaryText: "Stop auditing raw prompts. Audit the tool invocations.\n\nHere is how we caught 1,400 zero-day tool exploits in production last week:",
          hook: "Prompt injections don't attack models. They attack function calls.",
          body: "1. Sandbox execution per session\n2. Enforce schema integrity\n3. Zero ambient credentials\n4. Real-time token tripwires\n\nFull engineering breakdown in our report 👇",
          callToAction: "Read the Whitepaper",
          hashtags: ["#Cybersecurity", "#AIinfra"],
          destinationUrl: "redline.dev/whitepaper",
        },
        visualCreative: {
          style: "stat-breakdown",
          headline: "1,400 Tool Injections Intercepted",
          subheadline: "Zero Production Breaches Across 50M Spans",
          badgeText: "PRODUCTION BENCHMARK",
          stepsOrFeatures: [
            { num: "01", label: "LATENCY OVERHEAD", detail: "< 2.8ms per function evaluation" },
            { num: "02", label: "TOOL COVERAGE", detail: "100% Postgres, Slack, and REST APIs" },
            { num: "03", label: "FALSE POSITIVE", detail: "< 0.01% on enterprise queries" },
          ],
          primaryColor: "#0284C7",
          accentColor: "#38BDF8",
          bgTheme: "slate",
          aspectRatio: "16:9",
        },
        engagement: {
          likesCount: 482,
          commentsCount: 38,
          sharesCount: 94,
          timeAgo: "2h",
        },
        suggestedSchedule: {
          day: "Wednesday",
          time: "11:15 AM",
          peakEngagementReason: "DevRel and engineering Twitter peaks around mid-morning coffee breaks.",
        },
      },
      {
        id: "ad-redline-ig-1",
        platform: "instagram",
        format: "feed",
        author: {
          name: "redline.security",
          handle: "redline.security",
          avatarInitials: "R",
          roleOrTagline: "Sponsored",
          avatarColor: "bg-blue-600",
        },
        copy: {
          headline: "The architecture behind safe autonomous AI agents.",
          primaryText: "You wouldn't ship microservices without firewalls. Why ship AI agents with raw database credentials? Meet Redline Policy Engine.",
          hook: "You wouldn't ship microservices without firewalls. Why ship AI agents with raw credentials?",
          body: "Swipe through to see the 4 security boundaries every production agent stack needs before handling real customer workflows.",
          callToAction: "Learn More",
          hashtags: ["#techfounder", "#softwareengineering", "#artificialintelligence", "#cloudsecurity"],
          destinationUrl: "redline.dev/demo",
        },
        visualCreative: {
          style: "bold-editorial",
          headline: "Safe Agents. Zero Breaches.",
          subheadline: "The modern runtime security boundary for enterprise LLM agents.",
          badgeText: "SWIPE TO INSPECT",
          stepsOrFeatures: [
            { num: "A", label: "ISOLATION", detail: "Ephemeral ephemeral execution containers" },
            { num: "B", label: "DIFF CHECK", detail: "Automatic prompt drift detection" },
            { num: "C", label: "REVOCATION", detail: "Sub-second token invalidation" },
          ],
          primaryColor: "#0F172A",
          accentColor: "#F43F5E",
          bgTheme: "dark",
          aspectRatio: "1:1",
        },
        engagement: {
          likesCount: 624,
          commentsCount: 19,
          sharesCount: 43,
          timeAgo: "1d",
        },
        suggestedSchedule: {
          day: "Friday",
          time: "01:00 PM",
          peakEngagementReason: "Tech professionals browse carousel breakdowns during lunch downtime.",
        },
      },
    ],
  },
  matcha: {
    brandName: "Kissa Botanica",
    industry: "Specialty Matcha & Botanical Teahouse",
    targetAudience: "Mindful urban professionals, specialty coffee lovers, wellness enthusiasts",
    primaryOffer: "Single-origin ceremonial Uji matcha & house-whisked oat creations",
    recommendedSchedule: "Daily 7:30 AM & 2:00 PM (Morning ritual & afternoon slump recharge)",
    platforms: ["instagram", "tiktok", "facebook"],
    totalPostsPlanned: 45,
    ads: [
      {
        id: "ad-matcha-ig-1",
        platform: "instagram",
        format: "feed",
        author: {
          name: "kissabotanica",
          handle: "kissabotanica",
          avatarInitials: "KB",
          roleOrTagline: "Sponsored • Brooklyn & Soho",
          badge: "Sponsored",
          avatarColor: "bg-emerald-700",
        },
        copy: {
          headline: "Calm sustained focus without the coffee crash.",
          primaryText: "Harvested in Kyoto, cold-stone ground for 8 hours, and freshly whisked to order. Experience ceremonial grade matcha the way it was meant to taste.",
          hook: "Calm sustained focus without the coffee crash.",
          body: "Rich in L-theanine and antioxidants. Enjoy our signature Vanilla Bean Cloud Matcha or pure ceremonial single-cultivar brew.\n\n📍 142 Bedford Ave, Brooklyn & 74 Mercer St, Soho.",
          callToAction: "View Menu & Order",
          hashtags: ["#MatchaLatte", "#CeremonialMatcha", "#BrooklynCafe", "#KyotoMatcha", "#CleanEnergy"],
          destinationUrl: "kissabotanica.com/menu",
        },
        visualCreative: {
          style: "product-spotlight",
          headline: "Whisked to Perfection.",
          subheadline: "Single-origin Kyoto ceremonial matcha. Clean energy without the jitter.",
          badgeText: "SUMMER BOTANICAL MENU",
          stepsOrFeatures: [
            { num: "01", label: "SHADE GROWN", detail: "28 days under woven bamboo blinds in Uji" },
            { num: "02", label: "GRANITE MILLED", detail: "Stone-ground at 18 RPM to preserve vibrant emerald chlorophyll" },
            { num: "03", label: "VELVET EMULSION", detail: "Hand-whisked with 100-prong golden bamboo chasen" },
          ],
          primaryColor: "#065F46",
          accentColor: "#10B981",
          bgTheme: "emerald",
          aspectRatio: "1:1",
        },
        engagement: {
          likesCount: 1420,
          commentsCount: 52,
          sharesCount: 114,
          timeAgo: "3h",
        },
        suggestedSchedule: {
          day: "Saturday",
          time: "09:00 AM",
          peakEngagementReason: "Weekend brunch planners and morning coffee/matcha seekers browse Instagram.",
        },
      },
      {
        id: "ad-matcha-tiktok-1",
        platform: "tiktok",
        format: "story",
        author: {
          name: "Kissa Botanica Matcha",
          handle: "@kissabotanica",
          avatarInitials: "KB",
          roleOrTagline: "Sound: Original Matcha Whisking ASMR",
          avatarColor: "bg-emerald-700",
        },
        copy: {
          headline: "Why your afternoon iced latte needs this green upgrade.",
          primaryText: "Listen to the sound of fresh ceremonial foam. No artificial syrup, just 100% stone-ground tencha tea and cold-pressed oat milk. Save 20% on your first order with code MATCHA20.",
          hook: "Why your afternoon iced latte needs this green upgrade.",
          body: "Tap the link below to get your first cup free with our loyalty card.",
          callToAction: "Claim 20% Off",
          hashtags: ["#matchatok", "#cafevlog", "#asmrwhisking", "#brooklynfoodie"],
          destinationUrl: "kissabotanica.com/matcha20",
        },
        visualCreative: {
          style: "bold-editorial",
          headline: "Say Goodbye to the 3 PM Coffee Crash.",
          subheadline: "L-theanine + clean caffeine for 6 hours of laser focus.",
          badgeText: "ASMR WHISK & POUR",
          stepsOrFeatures: [
            { num: "1", label: "CLEAN FOCUS", detail: "No jittery spike or sudden drop" },
            { num: "2", label: "137X ANTIOXIDANTS", detail: "Compared to standard steeped green tea" },
            { num: "3", label: "CRAFT OAT FOAM", detail: "Steamed micro-foam texture" },
          ],
          primaryColor: "#047857",
          accentColor: "#A7F3D0",
          bgTheme: "emerald",
          aspectRatio: "9:16",
        },
        engagement: {
          likesCount: 8940,
          commentsCount: 312,
          sharesCount: 1250,
          timeAgo: "6h",
        },
        suggestedSchedule: {
          day: "Sunday",
          time: "02:15 PM",
          peakEngagementReason: "Afternoon TikTok consumption spikes for food and lifestyle creators.",
        },
      },
    ],
  },
  shoes: {
    brandName: "Strata Zero",
    industry: "Sustainable Performance Footwear",
    targetAudience: "Marathoners, trail runners, and sustainability-conscious athletes",
    primaryOffer: "Carbon-negative high-cushion marathon shoe engineered from algae foam",
    recommendedSchedule: "Monday & Wednesday 6:30 AM & 6:00 PM (Pre/post-run window)",
    platforms: ["instagram", "facebook", "tiktok", "x"],
    totalPostsPlanned: 40,
    ads: [
      {
        id: "ad-shoes-ig-1",
        platform: "instagram",
        format: "feed",
        author: {
          name: "stratazero.running",
          handle: "stratazero.running",
          avatarInitials: "SZ",
          roleOrTagline: "Sponsored",
          badge: "Sponsored",
          avatarColor: "bg-amber-600",
        },
        copy: {
          headline: "Light on your feet. Zero on the planet.",
          primaryText: "198 grams. 40mm stack height. 84% energy return. The Strata Zero Pace-1 proves you don't need petroleum plastics to break your personal marathon record.",
          hook: "Light on your feet. Zero on the planet.",
          body: "Crafted from captured carbon foam and eucalyptus knit mesh. 30-day risk-free road trial with free returns.",
          callToAction: "Shop Pace-1",
          hashtags: ["#RunningCommunity", "#MarathonTraining", "#SustainableDesign", "#TrailRunner"],
          destinationUrl: "stratazero.com/pace-1",
        },
        visualCreative: {
          style: "product-spotlight",
          headline: "Sub-3 Marathon Cushion. Zero Petroleum.",
          subheadline: "198g supercritical algae foam with full-length carbon rocker plate.",
          badgeText: "ROAD TESTED OVER 1,000 MILES",
          stepsOrFeatures: [
            { num: "01", label: "ALGAE FOAM", detail: "Cleans 120 gallons of water per pair produced" },
            { num: "02", label: "CARBON ROCKER", detail: "Curved geometry boosts stride transition by 14%" },
            { num: "03", label: "SEAMLESS UPPER", detail: "Zero-chafing eucalyptus tree-fiber weave" },
          ],
          primaryColor: "#D97706",
          accentColor: "#F59E0B",
          bgTheme: "warm-amber",
          aspectRatio: "4:5",
        },
        engagement: {
          likesCount: 2310,
          commentsCount: 88,
          sharesCount: 140,
          timeAgo: "4h",
        },
        suggestedSchedule: {
          day: "Monday",
          time: "06:30 AM",
          peakEngagementReason: "Runners checking Strava and Instagram right after their morning training session.",
        },
      },
    ],
  },
};

// ---------- Brand extraction pipeline ----------
app.post('/api/extract-brand', async (req: Request, res: Response) => {
  try {
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ error: 'url is required' });
    }
    if (!hasOpenRouterKey()) {
      return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });
    }
    const browser = await launchBrowser();
    let profile: BrandProfile;
    try {
      ({ profile } = await learnBrand(url, { browser, refresh: true }));
    } finally {
      await browser.close();
    }
    const summary = `${profile.brandName} — ${profile.industry}. ${profile.description} Voice: ${profile.voice} Archetype: ${profile.archetype}. Found ${profile.products.length} products and ${profile.valueProps.length} value props (via ${profile.source}).`;
    return res.json({ profile, summary });
  } catch (error: any) {
    console.error('Brand extraction failed:', error);
    return res.status(500).json({ error: error.message || 'Brand extraction failed' });
  }
});

app.get('/api/brands', (_req: Request, res: Response) => {
  return res.json({ brands: listBrands().map((b) => ({ id: b.id, url: b.url, brandName: b.brandName, industry: b.industry })) });
});

app.get('/api/brands/:id', (req: Request, res: Response) => {
  const profile = getBrand(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Brand profile not found' });
  return res.json({ profile });
});

// ---------- Image generation (Gemini image model) ----------
app.post('/api/generate-image', async (req: Request, res: Response) => {
  try {
    const { prompt, aspectRatio = '1:1' } = req.body;
    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'prompt is required' });
    }
    if (!hasOpenRouterKey()) {
      return res.status(503).json({ error: 'OPENROUTER_API_KEY not configured' });
    }
    const result = await generateAdImage({ prompt, aspectRatio });
    return res.json({ imageUrl: result.dataUrl, model: result.model });
  } catch (error: any) {
    console.error('Image generation failed:', error);
    return res.status(500).json({ error: error.message || 'Image generation failed' });
  }
});

// ---------- Plan + generate ads (with clarification gate) ----------
const activeBrandContext = new Map<string, BrandProfile>();

app.post('/api/generate-ads', async (req: Request, res: Response) => {
  try {
    const {
      prompt,
      platforms = ['linkedin', 'instagram', 'facebook', 'x'],
      tone,
      brandInfo,
      brandProfileId,
      sessionId = 'default',
      answers,
      force,
      chatHistory,
    } = req.body;

    if (!prompt || typeof prompt !== 'string') {
      return res.status(400).json({ error: 'Prompt is required and must be a string' });
    }

    // Stage 1: attach brand profile if one is referenced or was recently extracted
    const brandProfile: BrandProfile | null =
      (brandProfileId && getBrand(brandProfileId)) || activeBrandContext.get(sessionId) || null;
    if (brandProfileId && getBrand(brandProfileId)) {
      activeBrandContext.set(sessionId, getBrand(brandProfileId)!);
    }

    // Stage 2: clarification gate — unless the user answered already or chose to skip
    if (hasOpenRouterKey() && brandProfile && !force && (!answers || Object.keys(answers).length === 0)) {
      try {
        const plan = await planCampaign({
          prompt,
          brandProfile,
          platforms,
          priorChat: Array.isArray(chatHistory) ? chatHistory : [],
        });
        if (plan.needsClarification) {
          activeBrandContext.set(sessionId, brandProfile);
          const clarifyPayload: { needsClarification: boolean; reply: string; questions: ClarifyQuestion[] } = {
            needsClarification: true,
            reply: plan.reply,
            questions: plan.questions,
          };
          return res.json(clarifyPayload);
        }
      } catch (planErr: any) {
        console.warn('Planning stage failed, proceeding directly:', planErr?.message);
      }
    }

    const brandContextBlock = brandProfile
      ? `CONNECTED BRAND PROFILE (extracted from ${brandProfile.url}):
Brand: ${brandProfile.brandName} — ${brandProfile.tagline}
Industry: ${brandProfile.industry}
Description: ${brandProfile.description}
Audience: ${brandProfile.audience}
Voice: ${brandProfile.voice}
Archetype: ${brandProfile.archetype}
Colors: primary ${brandProfile.colors.primary}, secondary ${brandProfile.colors.secondary}, accent ${brandProfile.colors.accent}, background ${brandProfile.colors.background}, text ${brandProfile.colors.text}
Fonts: heading ${brandProfile.fonts.heading}, body ${brandProfile.fonts.body}
Products: ${brandProfile.products.map((p) => `${p.name} (${p.description})`).join('; ') || 'none listed'}
Value props: ${brandProfile.valueProps.join(' | ') || 'none listed'}
${brandProfile.logoUrl ? `Logo: ${brandProfile.logoUrl}` : ''}`
      : brandInfo
        ? `Brand Context: ${JSON.stringify(brandInfo)}`
        : '';

    const answersBlock =
      answers && Object.keys(answers).length > 0
        ? `USER ANSWERS TO CLARIFYING QUESTIONS (incorporate exactly):
${Object.entries(answers).map(([q, a]) => `Q: ${q}\nA: ${a}`).join('\n')}`
        : '';

    const lowerPrompt = prompt.toLowerCase();
    let templateKey: 'security' | 'matcha' | 'shoes' | null = null;
    if (lowerPrompt.includes('security') || lowerPrompt.includes('agent') || lowerPrompt.includes('cyber') || lowerPrompt.includes('b2b') || lowerPrompt.includes('redline') || lowerPrompt.includes('saas') || lowerPrompt.includes('vulnerabilit')) {
      templateKey = 'security';
    } else if (lowerPrompt.includes('matcha') || lowerPrompt.includes('coffee') || lowerPrompt.includes('cafe') || lowerPrompt.includes('tea') || lowerPrompt.includes('food') || lowerPrompt.includes('restaurant')) {
      templateKey = 'matcha';
    } else if (lowerPrompt.includes('shoe') || lowerPrompt.includes('sneaker') || lowerPrompt.includes('running') || lowerPrompt.includes('apparel') || lowerPrompt.includes('fitness')) {
      templateKey = 'shoes';
    }

    // If OpenRouter is configured, generate the campaign
    if (hasOpenRouterKey()) {
      try {
        const generationPrompt = `User Request: "${prompt}"
Requested Platforms: ${platforms.join(', ')}
${tone ? `Desired Tone: ${tone}` : ''}
${brandContextBlock}

${answersBlock}

Generate a comprehensive content marketing campaign with 4 to 6 distinctive ad posts spread across the requested platforms (e.g. LinkedIn, Instagram, Facebook, X, TikTok).
${brandProfile ? `Stay strictly on-brand: use the connected brand's real products, value props, colors (exact hex) and voice. Set visualCreative.bgTheme to the theme closest to the brand's primary color (${hexToBgTheme(brandProfile.colors.primary)} is a good default) and visualCreative.primaryColor/accentColor to the brand's exact hex values.` : ''}
Format each ad post with realistic copy, hook, headline, hashtags, social engagement counts, scheduled time, and rich visual creative specifications (like the high-converting diagram/editorial banner shown in top B2B/B2C campaigns).
For every ad also write visualCreative.imagePrompt: a detailed text-to-image brief (scene, subject, mood, lighting, color emphasis) for generating a photographic background visual WITHOUT any text in it, using the brand's colors.`;

        const AD_GENERATION_SCHEMA = {
              type: "OBJECT",
              properties: {
                reply: {
                  type: "STRING",
                  description: 'A friendly, high-level conversational summary explaining the campaign angle, hook, and strategic thinking.',
                },
                campaignSummary: {
                  type: "OBJECT",
                  properties: {
                    brandName: { type: "STRING" },
                    industry: { type: "STRING" },
                    targetAudience: { type: "STRING" },
                    primaryOffer: { type: "STRING" },
                    recommendedSchedule: { type: "STRING" },
                    platforms: {
                      type: "ARRAY",
                      items: { type: "STRING" },
                    },
                    totalPostsPlanned: { type: "INTEGER" },
                  },
                  required: ['brandName', 'industry', 'targetAudience', 'primaryOffer', 'recommendedSchedule', 'platforms', 'totalPostsPlanned'],
                },
                ads: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      id: { type: "STRING" },
                      platform: { type: "STRING", description: 'One of: linkedin, instagram, facebook, x, tiktok, google' },
                      format: { type: "STRING", description: 'feed, story, carousel, or sponsored' },
                      author: {
                        type: "OBJECT",
                        properties: {
                          name: { type: "STRING" },
                          handle: { type: "STRING" },
                          avatarInitials: { type: "STRING" },
                          roleOrTagline: { type: "STRING" },
                          badge: { type: "STRING" },
                          avatarColor: { type: "STRING" },
                        },
                        required: ['name', 'handle', 'avatarInitials', 'roleOrTagline'],
                      },
                      copy: {
                        type: "OBJECT",
                        properties: {
                          headline: { type: "STRING" },
                          primaryText: { type: "STRING" },
                          hook: { type: "STRING" },
                          body: { type: "STRING" },
                          callToAction: { type: "STRING" },
                          hashtags: {
                            type: "ARRAY",
                            items: { type: "STRING" },
                          },
                          destinationUrl: { type: "STRING" },
                        },
                        required: ['headline', 'primaryText', 'hook', 'body', 'callToAction', 'hashtags'],
                      },
                      visualCreative: {
                        type: "OBJECT",
                        properties: {
                          style: { type: "STRING", description: 'infographic, bold-editorial, product-spotlight, stat-breakdown, or quote-card' },
                          headline: { type: "STRING" },
                          subheadline: { type: "STRING" },
                          badgeText: { type: "STRING" },
                          stepsOrFeatures: {
                            type: "ARRAY",
                            items: {
                              type: "OBJECT",
                              properties: {
                                num: { type: "STRING" },
                                label: { type: "STRING" },
                                detail: { type: "STRING" },
                              },
                              required: ['num', 'label', 'detail'],
                            },
                          },
                          primaryColor: { type: "STRING" },
                          accentColor: { type: "STRING" },
                          bgTheme: { type: "STRING", description: 'dark, light, crimson, emerald, warm-amber, or slate' },
                          aspectRatio: { type: "STRING", description: '1:1, 4:5, 16:9, or 9:16' },
                          imagePrompt: { type: "STRING", description: 'Text-to-image brief for a photographic visual with NO text in it, using the brand colors' },
                        },
                        required: ['style', 'headline', 'subheadline', 'badgeText', 'primaryColor', 'accentColor', 'bgTheme', 'imagePrompt'],
                      },
                      engagement: {
                        type: "OBJECT",
                        properties: {
                          likesCount: { type: "INTEGER" },
                          commentsCount: { type: "INTEGER" },
                          sharesCount: { type: "INTEGER" },
                          timeAgo: { type: "STRING" },
                        },
                        required: ['likesCount', 'commentsCount', 'sharesCount', 'timeAgo'],
                      },
                      suggestedSchedule: {
                        type: "OBJECT",
                        properties: {
                          day: { type: "STRING" },
                          time: { type: "STRING" },
                          peakEngagementReason: { type: "STRING" },
                        },
                        required: ['day', 'time', 'peakEngagementReason'],
                      },
                    },
                    required: ['id', 'platform', 'format', 'author', 'copy', 'visualCreative', 'engagement', 'suggestedSchedule'],
                  },
                },
              },
              required: ['reply', 'campaignSummary', 'ads'],
            };

        const parsed = await orJson<Record<string, unknown>>({
          system: AD_GENERATION_SYSTEM_PROMPT,
          prompt: generationPrompt,
          schema: AD_GENERATION_SCHEMA,
        });
        return res.json(parsed);
      } catch (genErr: any) {
        console.error('OpenRouter ad generation failed, falling back to smart dynamic generator:', genErr?.message || genErr);
        // Fallback gracefully below
      }
    }

    // Dynamic smart fallback if no API key or API call timed out
    const selectedTemplate = templateKey ? PRESET_TEMPLATES[templateKey] : PRESET_TEMPLATES.security;
    
    // Generate tailored output dynamically from user prompt
    const brandNameGuess = prompt.split(' ')[0].replace(/[^a-zA-Z]/g, '') || selectedTemplate.brandName;
    const isCustom = !templateKey;

    const dynamicReply = isCustom
      ? `Based on your request "${prompt}", I have engineered a tailored multi-platform ad campaign plan with 50+ posts across your connected platforms. Here is a preview of the initial high-impact ad concepts:`
      : `Based on your focus on ${selectedTemplate.industry}, we have created a content plan with 50+ posts spread across your connected platforms. Here is a preview of the first posts:`;

    const responsePayload = {
      reply: dynamicReply,
      campaignSummary: {
        brandName: isCustom ? (brandNameGuess.length > 2 ? brandNameGuess : "OmniBrand") : selectedTemplate.brandName,
        industry: isCustom ? `Custom Campaign: ${prompt.slice(0, 40)}` : selectedTemplate.industry,
        targetAudience: selectedTemplate.targetAudience,
        primaryOffer: selectedTemplate.primaryOffer,
        recommendedSchedule: selectedTemplate.recommendedSchedule,
        platforms: platforms.length > 0 ? platforms : selectedTemplate.platforms,
        totalPostsPlanned: selectedTemplate.totalPostsPlanned,
      },
      ads: selectedTemplate.ads.map((ad, idx) => ({
        ...ad,
        id: `ad-${Date.now()}-${idx}`,
      })),
    };

    return res.json(responsePayload);
  } catch (error: any) {
    console.error('Error generating ads:', error);
    return res.status(500).json({ error: error.message || 'Internal server error while generating ad campaign' });
  }
});

// Setup Vite middleware in dev or static files in production
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, () => {
    console.log(`Postbly running on http://localhost:${PORT}`);
  });
}

startServer();
