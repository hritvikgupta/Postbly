import puppeteer from 'puppeteer';
import fs from 'fs';
import path from 'path';

const BRAND = JSON.parse(fs.readFileSync('.data/brands.json', 'utf-8'))['brand-1790197019394'];
const ADS = JSON.parse(fs.readFileSync('/tmp/ads-rl.json', 'utf-8')).ads;
const OUT = path.join(process.cwd(), 'renders');
fs.mkdirSync(OUT, { recursive: true });

const C = BRAND.colors;
const FONT = `'Inter', -apple-system, 'Helvetica Neue', Arial, sans-serif`;
const MONO = `'SF Mono', 'JetBrains Mono', Menlo, monospace`;

const stripes = (color, opacity = 0.5) => `
  <svg width="220" height="160" viewBox="0 0 220 160" style="position:absolute;top:0;right:0;opacity:${opacity}">
    ${[0, 1, 2, 3, 4, 5, 6].map((i) => `<line x1="${40 + i * 26}" y1="-10" x2="${-20 + i * 26}" y2="60" stroke="${color}" stroke-width="5"/>`).join('')}
  </svg>`;

const terrain = (color) => `
  <svg width="1080" height="300" viewBox="0 0 1080 300" preserveAspectRatio="none" style="position:absolute;bottom:0;left:0;width:100%">
    <defs>
      <pattern id="dots" width="7" height="7" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.3" fill="${color}"/>
      </pattern>
    </defs>
    ${[0, 1, 2, 3].map((k) => {
      const pts = Array.from({ length: 19 }, (_, i) => {
        const x = i * 60;
        const y = 130 + Math.sin(i * 1.1 + k * 2.2) * 55 + Math.cos(i * 0.45 + k) * 40 + k * 34;
        return `${x},${y.toFixed(0)}`;
      }).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="url(#dots)" stroke-width="${6 - k}" opacity="${0.85 - k * 0.18}"/>`;
    }).join('')}
    <rect x="0" y="120" width="1080" height="180" fill="url(#dots)" opacity="0.12"/>
  </svg>`;

const page1 = ({ badge, headline, accentWord, sub, body }) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1080px; height:1350px; background:${C.background}; font-family:${FONT}; color:${C.text}; position:relative; overflow:hidden; }
  .wrap { padding:96px 90px 0; position:relative; z-index:2; }
  .badge { display:inline-block; font-family:${MONO}; font-size:22px; letter-spacing:3px; color:${C.accent}; border:2px solid ${C.accent}; padding:10px 22px; border-radius:6px; margin-bottom:64px; }
  h1 { font-size:96px; font-weight:800; line-height:1.05; letter-spacing:-2.5px; }
  h1 .accent { color:${C.accent}; }
  .sub { margin-top:36px; font-size:42px; font-weight:700; line-height:1.25; color:${C.accent}; letter-spacing:-0.5px; }
  .body { margin-top:48px; font-size:30px; line-height:1.55; color:${C.text}; opacity:0.82; white-space:pre-line; max-width:860px; }
  .footer { position:absolute; bottom:56px; left:90px; z-index:3; font-family:${MONO}; font-size:20px; color:${C.text}; opacity:0.55; letter-spacing:1px; }
</style></head><body>
  ${stripes(C.accent)}
  ${terrain(C.accent)}
  <div class="wrap">
    <div class="badge">${badge}</div>
    <h1>${accentWord ? headline.replace(accentWord, `<span class="accent">${accentWord}</span>`) : headline}</h1>
    <div class="sub">${sub}</div>
    <div class="body">${body}</div>
  </div>
  <div class="footer">${BRAND.brandName.toUpperCase()} · ${BRAND.url.replace('https://', '').toUpperCase()}</div>
</body></html>`;

const pageStat = ({ badge, headline, sub, steps }) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1080px; height:1350px; background:#FFFFFF; font-family:${FONT}; color:#111; position:relative; overflow:hidden; }
  .wrap { padding:96px 90px 0; position:relative; z-index:2; }
  .badge { display:inline-block; font-family:${MONO}; font-size:22px; letter-spacing:3px; color:${C.primary}; background:${C.accent}14; padding:10px 22px; border-radius:6px; margin-bottom:60px; }
  h1 { font-size:92px; font-weight:800; line-height:1.04; letter-spacing:-2.5px; color:#0A0A0A; }
  h1 .accent { color:${C.primary}; }
  .sub { margin-top:32px; font-size:38px; font-weight:600; line-height:1.3; color:#444; }
  .grid { display:grid; grid-template-columns:1fr 1fr 1fr; gap:28px; margin-top:80px; }
  .card { border:2px solid #EAE6DE; border-radius:18px; padding:44px 34px; background:#FDFCFA; }
  .num { font-family:${MONO}; font-size:56px; font-weight:700; color:${C.primary}; }
  .lab { margin-top:18px; font-family:${MONO}; font-size:19px; letter-spacing:2.5px; color:#888; }
  .det { margin-top:16px; font-size:24px; line-height:1.45; color:#333; }
  .footer { position:absolute; bottom:56px; left:90px; z-index:3; font-family:${MONO}; font-size:20px; color:#999; letter-spacing:1px; }
</style></head><body>
  ${stripes(C.accent, 0.35)}
  <div class="wrap">
    <div class="badge">${badge}</div>
    <h1>${headline}</h1>
    <div class="sub">${sub}</div>
    <div class="grid">
      ${steps.map((s) => `<div class="card"><div class="num">${s.num}</div><div class="lab">${s.label}</div><div class="det">${s.detail}</div></div>`).join('')}
    </div>
  </div>
  <div class="footer">${BRAND.brandName.toUpperCase()} · ${BRAND.url.replace('https://', '').toUpperCase()}</div>
</body></html>`;

const pageDiagram = ({ badge, headline, sub, steps }) => {
  const pos = [
    'top:0;left:50%;transform:translateX(-50%);width:400px;',
    'top:50%;right:0;transform:translateY(-58%);width:360px;',
    'bottom:0;left:50%;transform:translateX(-50%);width:400px;',
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1080px; height:1350px; background:linear-gradient(180deg,#FFFFFF 0%,#FDF9F5 70%,#F7F0EA 100%); font-family:${FONT}; color:#111; position:relative; overflow:hidden; }
  .wrap { padding:88px 90px 0; position:relative; z-index:2; }
  .badge { display:inline-block; font-family:${MONO}; font-size:21px; letter-spacing:3px; color:${C.primary}; background:${C.accent}12; padding:9px 20px; border-radius:6px; margin-bottom:44px; }
  h1 { font-size:74px; font-weight:800; line-height:1.06; letter-spacing:-2px; color:#0A0A0A; }
  h1 .accent { color:${C.primary}; }
  .sub { margin-top:26px; font-size:34px; font-weight:600; color:${C.primary}; }
  .diagram { position:relative; height:600px; margin-top:50px; }
  .center { position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); width:150px; height:150px; border-radius:50%; background:${C.accent}1A; border:4px solid ${C.primary}; display:flex; align-items:center; justify-content:center; font-size:64px; }
  .card { position:absolute; background:#fff; border:2px solid #E7E2D8; border-radius:14px; padding:22px 24px; box-shadow:0 10px 30px rgba(0,0,0,0.06); }
  .head { display:flex; gap:10px; align-items:center; margin-bottom:10px; }
  .num { font-family:${MONO}; font-size:17px; font-weight:700; color:#fff; background:${C.primary}; padding:3px 9px; border-radius:5px; }
  .lab { font-family:${MONO}; font-size:17px; letter-spacing:2px; color:#555; font-weight:600; }
  .det { font-size:21px; line-height:1.4; color:#444; }
  .det code { font-family:${MONO}; font-size:17px; color:#777; display:block; margin-top:8px; }
  svg.arrows { position:absolute; inset:0; width:100%; height:100%; }
  .footer { position:absolute; bottom:56px; left:90px; z-index:3; font-family:${MONO}; font-size:20px; color:#999; letter-spacing:1px; }
</style></head><body>
  ${stripes(C.accent, 0.35)}
  <div class="wrap">
    <div class="badge">${badge}</div>
    <h1>${headline}</h1>
    <div class="sub">${sub}</div>
    <div class="diagram">
      <svg class="arrows" viewBox="0 0 900 600" fill="none">
        <defs><marker id="ah" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><polygon points="0 0, 6 3, 0 6" fill="${C.primary}"/></marker></defs>
        <path d="M 660 90 C 790 110, 840 200, 845 260" stroke="${C.primary}" stroke-width="3" stroke-dasharray="8 7" marker-end="url(#ah)" opacity="0.7"/>
        <path d="M 845 340 C 830 430, 720 500, 620 520" stroke="${C.primary}" stroke-width="3" stroke-dasharray="8 7" marker-end="url(#ah)" opacity="0.7"/>
        <path d="M 280 525 C 170 490, 90 420, 62 345" stroke="${C.primary}" stroke-width="3" stroke-dasharray="8 7" marker-end="url(#ah)" opacity="0.7"/>
      </svg>
      <div class="center">🛡️</div>
      ${steps.map((s, i) => `<div class="card" style="${pos[i]}"><div class="head"><span class="num">${s.num}</span><span class="lab">${s.label}</span></div><div class="det">${s.detail}<code>${['one container per run', 'before the model reads it', 'at four defined points'][i] || ''}</code></div></div>`).join('')}
    </div>
  </div>
  <div class="footer">${BRAND.brandName.toUpperCase()} · ${BRAND.url.replace('https://', '').toUpperCase()}</div>
</body></html>`;
  pos[3] = '';
  return `<!doctype html><html><body>unused</body></html>`;
};

const pageComposite = ({ badge, headline, sub, body }) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { width:1080px; height:1350px; background:#0A0A0C; font-family:${FONT}; color:#fff; position:relative; overflow:hidden; }
  .photo { position:absolute; bottom:0; left:0; width:100%; height:620px; object-fit:cover; }
  .fade { position:absolute; bottom:0; left:0; width:100%; height:620px; background:linear-gradient(180deg, #0A0A0C 0%, rgba(10,10,12,0.25) 55%, rgba(10,10,12,0.05) 100%); }
  .wrap { padding:90px 84px 0; position:relative; z-index:2; }
  .badge { display:inline-block; font-family:${MONO}; font-size:21px; letter-spacing:3px; color:${C.accent}; border:2px solid ${C.accent}; padding:9px 20px; border-radius:6px; }
  h1 { margin-top:56px; font-size:86px; font-weight:800; line-height:1.06; letter-spacing:-2px; }
  h1 .accent { color:${C.accent}; }
  .sub { margin-top:30px; font-size:36px; font-weight:600; line-height:1.35; color:${C.accent}; }
  .body { margin-top:36px; font-size:27px; line-height:1.55; color:#E8E8E8; opacity:0.88; white-space:pre-line; max-width:900px; }
  .footer { position:absolute; bottom:52px; left:84px; z-index:3; font-family:${MONO}; font-size:19px; color:#fff; opacity:0.6; letter-spacing:1px; }
</style></head><body>
  <img class="photo" src="file:///tmp/redline-ad.png"/>
  <div class="fade"></div>
  <div class="wrap">
    <div class="badge">${badge}</div>
    <h1>${headline}</h1>
    <div class="sub">${sub}</div>
    <div class="body">${body}</div>
  </div>
  <div class="footer">${BRAND.brandName.toUpperCase()} · ${BRAND.url.replace('https://', '').toUpperCase()}</div>
</body></html>`;

const accentOf = (headline) => {
  const words = headline.split(' ');
  return words.find((w) => w.length > 6 && /[A-Z]/.test(w)) || '';
};

const jobs = [
  { ad: ADS[0], html: pageDiagram({ badge: ADS[0].visualCreative.badgeText, headline: ADS[0].visualCreative.headline, sub: ADS[0].visualCreative.subheadline, steps: ADS[0].visualCreative.stepsOrFeatures }), name: '1-linkedin-diagram' },
  { ad: ADS[1], html: pageStat({ badge: ADS[1].visualCreative.badgeText, headline: ADS[1].visualCreative.headline, sub: ADS[1].visualCreative.subheadline, steps: ADS[1].visualCreative.stepsOrFeatures }), name: '2-instagram-stats' },
  { ad: ADS[2], html: page1({ badge: ADS[2].visualCreative.badgeText, headline: ADS[2].visualCreative.headline, accentWord: 'Boundaries', sub: ADS[2].visualCreative.subheadline, body: ADS[2].copy.body }), name: '3-linkedin-editorial-dark' },
  { ad: ADS[3], html: pageComposite({ badge: ADS[3].visualCreative.badgeText, headline: ADS[3].visualCreative.headline, accentWord: '', sub: ADS[3].visualCreative.subheadline, body: ADS[3].copy.body }), name: '4-instagram-composite' },
];

const browser = await puppeteer.launch({ headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 1 });

for (const job of jobs) {
  const file = path.join('/tmp', `${job.name}.html`);
  fs.writeFileSync(file, job.html);
  await page.goto(`file://${file}`, { waitUntil: 'networkidle0' });
  await page.screenshot({ path: path.join(OUT, `${job.name}.png`), clip: { x: 0, y: 0, width: 1080, height: 1350 } });
  console.log('rendered', `${job.name}.png`);
}
await browser.close();
