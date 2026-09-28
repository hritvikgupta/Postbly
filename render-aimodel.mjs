import fs from 'fs';
import path from 'path';

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.error('OPENROUTER_API_KEY missing'); process.exit(1); }

const BRAND = JSON.parse(fs.readFileSync('.data/brands.json', 'utf-8'))['brand-1790197019394'];
const ADS = JSON.parse(fs.readFileSync('/tmp/ads-rl.json', 'utf-8')).ads;
const OUT = path.join(process.cwd(), 'renders-aimodel');
fs.mkdirSync(OUT, { recursive: true });

const MODEL = process.env.IMAGE_MODEL || 'google/gemini-3-pro-image';

function slidePrompt(ad) {
  const v = ad.visualCreative;
  const c = BRAND.colors;
  const dark = v.bgTheme === 'dark';
  const steps = (v.stepsOrFeatures || []).map((s) => `- Step ${s.num} "${s.label}": ${s.detail}`).join('\n');
  return `Create a single finished social media ad slide, 4:5 portrait, for the brand ${BRAND.brandName} (${BRAND.industry}).

DESIGN SYSTEM:
- Background: ${dark ? 'near-black (#0A0A0C), dark premium editorial' : 'clean white / warm off-white'}
- Primary brand color: ${c.primary} (crimson red) — use for accents, highlighted words, badges
- Typography: modern geometric sans-serif, bold tight-tracked headlines, professional marketing aesthetic like Stripe or Linear
- Motifs: thin diagonal stripe cluster in a top corner, subtle dotted topographic terrain texture along the bottom edge

SLIDE CONTENT (render this text EXACTLY, letter for letter):
${v.badgeText ? `Badge pill (small, letterspaced, top-left): "${v.badgeText}"` : ''}
Headline (large, bold): "${v.headline}"${v.headline.match(/(\w+)\./) ? '' : ''}
${v.subheadline ? `Subheadline (medium, in ${c.primary} red): "${v.subheadline}"` : ''}
${steps ? `Diagram section: a clean process visualization with rounded white cards connected by curved dashed red arrows:\n${steps}` : ''}
${v.style === 'stat-breakdown' ? 'Present the steps as a row of stat cards with large numbers.' : ''}
${!steps && ad.copy.body ? `Body paragraph (small, readable): "${ad.copy.body.split('\n')[0]}"` : ''}
Footer (tiny, monospace, bottom-left): "${BRAND.brandName.toUpperCase()} · TRYREDLINEAI.CO"

QUALITY BAR: pixel-crisp typography with zero spelling errors, generous whitespace, professional art direction, no watermark, no extra text beyond what is specified.`;
}

async function generate(ad, name) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'http://localhost:3000',
      'X-Title': 'Native AI Ad Studio',
    },
    body: JSON.stringify({
      model: MODEL,
      modalities: ['image', 'text'],
      messages: [{ role: 'user', content: slidePrompt(ad) }],
    }),
    signal: AbortSignal.timeout(240000),
  });
  const data = await res.json();
  if (data.error || !data.choices?.[0]?.message?.images?.length) {
    console.error(`${name} FAILED:`, data.error?.message || 'no image');
    return;
  }
  const url = data.choices[0].message.images[0].image_url.url;
  let buf;
  if (url.startsWith('data:')) {
    buf = Buffer.from(url.split(',', 2)[1] ?? '', 'base64');
  } else {
    const imgRes = await fetch(url, { signal: AbortSignal.timeout(60000) });
    buf = Buffer.from(await imgRes.arrayBuffer());
  }
  if (!buf.length) {
    console.error(`${name} FAILED: empty image buffer`);
    return;
  }
  fs.writeFileSync(path.join(OUT, `${name}.png`), buf);
  console.log('rendered', `${name}.png`, buf.length, 'bytes');
}

for (const [i, ad] of ADS.entries()) {
  await generate(ad, `${i + 1}-${ad.platform}-${ad.visualCreative.style}`);
}
