import { streamText, stepCountIs, tool, type ModelMessage } from 'ai';
import { createOpenRouter } from '@openrouter/ai-sdk-provider';
import { z } from 'zod';
import { BrandProfile } from '../src/types/brand';
import { CrawlResult } from './scraper';
import { storyAssets } from './carousel';
import { TWISTS, ensureAngles, generatePost, loadPlan, savePlan, PostRecord } from './planner';

/**
 * The editor — decides what the brand posts next, and nothing else.
 *
 * It reads what already went out and what the site offers, then writes a brief
 * and hands it to generatePost, the one-shot pipeline, as a single tool call.
 * It never draws or redraws a slide: rendering stays the pipeline's job, so a
 * post takes the pipeline's time plus a few seconds of deciding.
 *
 * Built like Redline's Ask agent: streamText over OpenRouter, tools with zod
 * inputs, a step cap, and a prompt that says what the job is rather than which
 * tool to call when.
 */

export const PLANNER_MODEL = process.env.PLANNER_MODEL || 'openai/gpt-6-luna';
const MAX_STEPS = 24;

const SYSTEM = (brand: BrandProfile, domain: string) => `You are the editor of ${brand.brandName}'s social feed (${domain}). You decide what the brand posts next and write the brief for it; a production pipeline turns your brief into the finished post.

# The job

The feed has to stay worth following for months. Every post is different from the ones before it — a different subject, a different way in, a different shape — and every one is something the buyer cares about. Nobody follows a feed that says the same thing each week in new words.

# Before you decide

READ WHAT WENT OUT. past_posts is the feed so far: what each post argued, how it opened, its format, whether it sold. Look for what is overused and what has never been said. Choose from the gaps.

KNOW WHAT IS AVAILABLE. brand_overview says who the brand is and what the pipeline can make. list_angles is every subject the site supports, with how often each has been posted. search_site finds the facts, pains, outcomes and proof for the post you have in mind. Every fact in a brief comes from the site; never invent a feature, number or customer.

# The brief

A brief is what generate_post follows, so write it like an editor briefing a designer:
- what the post argues, in one sentence
- who it is for, and the moment in their work it speaks to
- the pain or the outcome at its centre, in the buyer's terms
- the facts from the site it should use
- the way in (a twist from brand_overview, or your own)
- what the reader should think, feel or do after it

Pick the format and slide count for what the idea needs: one strong image for a single sharp point, a diagram when the point is how something works, a product shot when the proof is the product itself, a carousel of 3–6 slides when the argument has steps. Most posts inform and ask for nothing; roughly one in four sells — follow the history, and any direction you are given, over that ratio.

# Finishing

Call generate_post once per post. When you have made the number of posts asked for, stop and say in one line per post what you made and why it was next.`;

export function searchSite(crawl: CrawlResult, query: string, limit = 8) {
  const terms = query.toLowerCase().split(/\W+/).filter((t) => t.length > 2);
  const passages: Array<{ url: string; text: string; score: number }> = [];
  for (const p of crawl.pages) {
    for (const chunk of p.text.split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z])/)) {
      const text = chunk.replace(/\s+/g, ' ').trim();
      if (text.length < 30) continue;
      const low = text.toLowerCase();
      const score = terms.reduce((n, t) => n + (low.includes(t) ? 1 : 0), 0);
      if (score) passages.push({ url: p.url, text: text.slice(0, 500), score });
    }
  }
  return passages.sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function runPlanner(args: {
  brand: BrandProfile;
  crawl: CrawlResult;
  platforms: Record<string, { name: string; ratio: string }>;
  count: number;
  direction?: string;
}): Promise<{ posts: PostRecord[]; summary: string }> {
  const { brand, crawl } = args;
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY not configured');
  const model = createOpenRouter({ apiKey: key })(PLANNER_MODEL);

  const plan = loadPlan(brand);
  await ensureAngles(brand, crawl, plan);
  savePlan(brand, plan);
  const hasProductImages = storyAssets(crawl).some((a) => a.category === 'product-ui');
  const made: PostRecord[] = [];

  const tools = {
    brand_overview: tool({
      description: 'Who the brand is, what the pipeline can make for it, and the twists available.',
      inputSchema: z.object({}),
      execute: async () => ({
        brand: brand.brandName,
        tagline: brand.tagline,
        what_it_is: brand.description,
        audience: brand.audience,
        voice: brand.voice,
        products: brand.products,
        value_props: brand.valueProps,
        proof_points: brand.proofPoints || [],
        site: crawl.domain,
        platforms_this_time: Object.keys(args.platforms),
        formats: {
          story: 'one text-led image: headline, a turn in the brand colour, one or two short paragraphs, a background band',
          diagram: 'one image built around a diagram of how something works',
          product: hasProductImages ? 'one image built around a real screenshot of the product from the site' : 'NOT AVAILABLE — the site has no usable product screenshots',
          carousel: '3–6 slides that make one argument, mixing the layouts above',
        },
        twists: TWISTS,
      }),
    }),
    list_angles: tool({
      description: 'Every subject the site supports, with how many times each has been posted and when last.',
      inputSchema: z.object({}),
      execute: async () => {
        const current = loadPlan(brand);
        return current.angles.map((a) => {
          const on = current.posts.filter((p) => p.angleId === a.id);
          return { id: a.id, kind: a.kind, title: a.title, summary: a.summary, posted: on.length, last_posted: on[on.length - 1]?.createdAt || null };
        });
      },
    }),
    past_posts: tool({
      description: 'The feed so far, newest first: what each post was asked to do, its format, its headlines and caption.',
      inputSchema: z.object({ limit: z.number().int().min(1).max(60).default(20) }),
      execute: async ({ limit }) => {
        const current = loadPlan(brand);
        const angleTitle = (id: string) => current.angles.find((a) => a.id === id)?.title || id;
        return current.posts
          .slice(-limit)
          .reverse()
          .map((p) => ({
            when: p.createdAt,
            angle: angleTitle(p.angleId),
            twist: p.twist,
            format: p.format,
            slides: p.slides ?? p.headlines.length,
            platforms: p.platforms,
            sold: p.cta,
            brief: p.brief,
            headlines: p.headlines,
            caption: p.caption.slice(0, 300),
            why: p.note,
          }));
      },
    }),
    search_site: tool({
      description: "Passages from the brand's site that match a query, with the page each came from.",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => searchSite(crawl, query),
    }),
    generate_post: tool({
      description:
        "Makes one finished post from your brief with the production pipeline (writing, fact-check, images) for this run's platforms, and records it in the feed. Takes a minute or two.",
      inputSchema: z.object({
        brief: z.string().describe('The full brief, as described in your instructions.'),
        format: z.enum(['story', 'diagram', 'product', 'carousel']),
        slides: z.number().int().min(1).max(6),
        sells: z.boolean().describe('true when the post ends with a call to action'),
        angle_id: z.string().default('').describe('An id from list_angles, when the post tells one of them.'),
        twist: z.string().default('').describe('A twist id from brand_overview, or your own words.'),
        why: z.string().describe('One sentence: why this post, now, given the history.'),
      }),
      execute: async (input) => {
        if (made.length >= args.count) return { error: `The ${args.count} post(s) asked for are already made.` };
        if (input.format === 'product' && !hasProductImages) return { error: 'The site has no product screenshots; choose another format.' };
        const result = await generatePost({
          brand,
          crawl,
          platforms: args.platforms,
          request: {
            brief: input.brief,
            angleId: input.angle_id || undefined,
            twist: input.twist,
            format: input.format,
            slides: input.format === 'carousel' ? Math.max(3, input.slides) : input.slides,
            cta: input.sells,
            requestedBy: 'planner',
            note: input.why,
          },
        });
        made.push(result.post);
        console.log(`[planner] made ${result.post.id}: ${result.post.headlines[0]}`);
        return { id: result.post.id, headlines: result.post.headlines, caption: result.post.caption, made: made.length, of: args.count };
      },
    }),
  };

  const ask = `Plan and make ${args.count} post(s) for ${Object.keys(args.platforms).join(' and ')}.${
    args.direction ? `\n\nDirection from the brand for this batch: ${args.direction}` : ''
  }`;
  const messages: ModelMessage[] = [{ role: 'user', content: ask }];
  const result = streamText({
    model,
    system: SYSTEM(brand, crawl.domain),
    messages,
    tools,
    stopWhen: [stepCountIs(MAX_STEPS), () => made.length >= args.count],
  });
  let summary = '';
  for await (const part of result.fullStream) {
    const p = part as Record<string, unknown>;
    if (p.type === 'tool-call') console.log(`[planner] → ${String(p.toolName)} ${JSON.stringify(p.input).slice(0, 200)}`);
    else if (p.type === 'tool-error') console.warn(`[planner] ✗ ${String(p.toolName)}: ${String((p as { error?: unknown }).error).slice(0, 300)}`);
    else if (p.type === 'text-delta') summary += String(p.text ?? '');
    else if (p.type === 'error') throw new Error(String((p as { error?: unknown }).error ?? 'planner stream error'));
  }
  if (!made.length) throw new Error(`The planner made no post. It said: ${summary.slice(0, 500) || '(nothing)'}`);
  return { posts: made, summary };
}
