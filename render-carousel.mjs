import fs from 'fs';
import path from 'path';

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('OPENROUTER_API_KEY missing'); process.exit(1); }

const BRAND = JSON.parse(fs.readFileSync('.data/brands.json', 'utf-8'))['brand-1790197019394'];
const OUT = path.join(process.cwd(), 'renders-carousel');
fs.mkdirSync(OUT, { recursive: true });

const TEXT_MODEL = 'google/gemini-3.8-flash';
const IMAGE_MODEL = 'google/gemini-3-pro-image';

const THEME = process.argv[2] || 'Platform launch: Redline GA — continuous red-teaming turned into permanent runtime policy for autonomous AI agents';

async function chat(body) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Native AI Ad Studio',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(240000),
  });
  const data = await res.json();
  if (data.error) throw new Error(`OpenRouter: ${data.error.message}`);
  return data.choices[0].message;
}

// ---- Stage 1: storyboard the carousel narrative ----
const planner = await chat({
  model: TEXT_MODEL,
  response_format: {
    type: 'json_schema',
    json_schema: {
      name: 'carousel_storyboard',
      strict: false,
      schema: {
        type: 'object',
        properties: {
          story: { type: 'string', description: 'One sentence describing the narrative arc of this carousel.' },
          slides: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                role: { type: 'string', description: 'hook | problem | mechanism | proof | objection | cta' },
                headline: { type: 'string', description: 'Max 8 words. Slide headline.' },
                subheadline: { type: 'string', description: 'Max 14 words, supports the headline.' },
                body: { type: 'string', description: 'Max 30 words of supporting copy. May be empty for the hook slide.' },
                stat: { type: 'string', description: 'Optional single big stat with label, e.g. "11,204 | adversarial cases per run". Empty if none.' },
                visual: { type: 'string', description: 'Art direction for this slide: what diagram, texture or illustration carries the message.' }
              },
              required: ['role', 'headline', 'subheadline', 'body', 'stat', 'visual'],
            },
          },
        },
        required: ['story', 'slides'],
      },
    },
  },
  messages: [
    {
      role: 'system',
      content: 'You are a carousel storyteller for B2B social media. You write 6-slide sequences where each slide advances ONE argument, in order: 1 hook (scroll-stopping claim), 2 problem (the pain, made concrete), 3 mechanism (how it works, simplified), 4 proof (numbers, specifics), 5 objection/edge (why this beats alternatives), 6 CTA (what to do next). Slide text is terse. The headline of slide N must make the reader need slide N+1. Use ONLY facts from the brand context — never invent numbers.',
    },
    {
      role: 'user',
      content: `BRAND: ${JSON.stringify({ name: BRAND.brandName, industry: BRAND.industry, audience: BRAND.audience, voice: BRAND.voice, valueProps: BRAND.valueProps, products: BRAND.products.map((p) => `${p.name}: ${p.description}`) })}

CAROUSEL THEME: ${THEME}

Write the 6-slide storyboard. LinkedIn carousel, developer/security audience.`,
    },
  ],
});

const storyboard = JSON.parse(planner.content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''));
fs.writeFileSync(path.join(OUT, 'storyboard.json'), JSON.stringify(storyboard, null, 2));
console.log('STORY:', storyboard.story);
storyboard.slides.forEach((s, i) => console.log(`  ${i + 1}. [${s.role}] ${s.headline}${s.stat ? ` | stat: ${s.stat}` : ''}`));

// ---- Stage 2: render each slide ----
function slidePrompt(slide, index, total) {
  const c = BRAND.colors;
  const isHook = slide.role === 'hook';
  const isCta = slide.role === 'cta';
  return `Create a single finished social media carousel slide ${index} of ${total}, 4:5 portrait, for ${BRAND.brandName} (${BRAND.industry}).

DESIGN SYSTEM (keep identical across all ${total} slides so the carousel feels like one deck):
- Background: clean warm off-white${isCta ? ' with a subtle crimson gradient lift' : ''}
- Brand accent: ${c.primary} crimson red — highlighted words, badges, arrows
- Typography: modern geometric sans-serif; bold tight-tracked headlines like Stripe/Linear marketing
- Motifs: small diagonal stripe cluster in the top-right corner, subtle dotted topographic terrain texture along the bottom edge
- Slide counter (tiny, monospace, bottom-right): "${index}/${total}"

SLIDE ROLE: ${slide.role.toUpperCase()}${isHook ? ' — this is the cover; make it bold and minimal' : ''}${isCta ? ' — closing slide; clear single action' : ''}

TEXT (render EXACTLY, letter for letter):
${slide.badgePill ? `Badge pill: "${slide.badgePill}"` : ''}
Headline (large): "${slide.headline}"
Subheadline (medium, ${c.primary} red): "${slide.subheadline}"
${slide.body ? `Body (small, max 3 lines): "${slide.body}"` : ''}
${slide.stat ? `Big stat: "${slide.stat}"` : ''}

VISUAL: ${slide.visual}

QUALITY BAR: pixel-crisp typography, zero spelling errors, generous whitespace, professional art direction, no watermark, no text beyond what is specified.`;
}

for (const [i, slide] of storyboard.slides.entries()) {
  const msg = await chat({
    model: IMAGE_MODEL,
    modalities: ['image', 'text'],
    messages: [{ role: 'user', content: slidePrompt(slide, i + 1, storyboard.slides.length) }],
  });
  const imgs = msg.images || [];
  if (!imgs.length) { console.error(`slide ${i + 1}: no image`); continue; }
  const url = imgs[0].image_url.url;
  const buf = url.startsWith('data:')
    ? Buffer.from(url.split(',', 2)[1] ?? '', 'base64')
    : Buffer.from(await (await fetch(url)).arrayBuffer());
  fs.writeFileSync(path.join(OUT, `slide-${i + 1}-${slide.role}.png`), buf);
  console.log(`rendered slide-${i + 1}-${slide.role}.png (${buf.length} bytes)`);
}
