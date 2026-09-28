/**
 * The motion-graphics engine: a scene graph (what is on screen and how it relates) → one HyperFrames
 * composition (HTML + a paused GSAP timeline). The model never writes HTML; layout and motion are
 * decided here, by fixed rules, for any content:
 *
 *   layout  — boxes computed for the 1920×1080 frame from the layout kind and the item count
 *   motion  — header words rise → items enter by role, each with its own inner motion (icon draws,
 *             number counts, bubbles pop, terminal lines type) → connectors draw and a pulse travels
 *             them → the result line lands with a marker sweep → the camera pushes to the focus item
 *             → hold
 */

export type Item = {
  kind: 'card' | 'stat' | 'chat' | 'terminal';
  icon?: string;
  title?: string;
  body?: string;
  value?: number;
  prefix?: string;
  suffix?: string;
  lines?: string[];
  messages?: Array<{ from: 'user' | 'agent' | 'system'; text: string }>;
  tone?: 'neutral' | 'good' | 'bad';
};

export type SceneGraph = {
  kicker?: string;
  headline: string;
  accent?: string;
  layout: 'flow' | 'hub' | 'row' | 'compare' | 'split';
  items: Item[];
  result?: string;
  focus?: number;
};

export type Brand = {
  bg: string;
  fg: string;
  brand: string;
  accent: string;
  fontDisplay: string;
  fontBody: string;
  fontMono: string;
  fontFaces: string;
};

type Box = { x: number; y: number; w: number; h: number };

const W = 1920;
const H = 1080;
const M = 120; // side margin

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- layout ----------

function layoutBoxes(g: SceneGraph): { boxes: Box[]; header: Box; result: Box } {
  const n = g.items.length;
  const header: Box = { x: M, y: 96, w: W - 2 * M, h: 250 };
  const result: Box = { x: M, y: 972, w: W - 2 * M, h: 60 };
  const top = 380;
  const bottom = 930;
  const area = bottom - top;
  const tall = (it: Item) => (it.kind === 'chat' || it.kind === 'terminal' ? 1 : 0);

  if (g.layout === 'split') {
    header.w = 700;
    header.y = 300;
    header.h = 420;
    result.x = M;
    result.y = 800;
    result.w = 700;
    const x = 900;
    const w = W - M - x;
    const gap = 28;
    const h = Math.min(260, (bottom + 60 - 150 - gap * (n - 1)) / n);
    const total = h * n + gap * (n - 1);
    const y0 = (H - total) / 2;
    return { header, result, boxes: g.items.map((_, i) => ({ x, y: y0 + i * (h + gap), w, h })) };
  }
  if (g.layout === 'hub') {
    const cw = 440;
    const ch = 230;
    const cx = W / 2;
    const cy = top + area / 2 + 10;
    const boxes: Box[] = [{ x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch }];
    const others = n - 1;
    const ow = 340;
    const oh = 176;
    for (let i = 0; i < others; i++) {
      // spread around the centre: left side, right side, alternating
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const rows = Math.ceil(others / 2);
      const y = rows === 1 ? cy : top + 10 + (row * (area - oh - 20)) / Math.max(1, rows - 1) + oh / 2;
      const x = cx + side * 620;
      boxes.push({ x: x - ow / 2, y: y - oh / 2, w: ow, h: oh });
    }
    return { header, result, boxes };
  }
  if (g.layout === 'compare') {
    const gap = 200;
    const w = (W - 2 * M - gap) / 2;
    const h = g.items.some(tall) ? area : Math.min(area, 380);
    const y = top + (area - h) / 2;
    return { header, result, boxes: g.items.slice(0, 2).map((_, i) => ({ x: M + i * (w + gap), y, w, h })) };
  }
  // row / flow: one row; flow leaves room for the arrows between items
  const gap = g.layout === 'flow' ? 110 : 40;
  const w = (W - 2 * M - gap * (n - 1)) / n;
  const h = g.items.some(tall) ? area : Math.min(area, n <= 3 ? 400 : 340);
  const y = top + (area - h) / 2;
  return { header, result, boxes: g.items.map((_, i) => ({ x: M + i * (w + gap), y, w, h })) };
}

function connectors(g: SceneGraph, boxes: Box[]): Array<{ from: number; to: number; d: string; x1: number; y1: number; x2: number; y2: number }> {
  const out: Array<{ from: number; to: number; d: string; x1: number; y1: number; x2: number; y2: number }> = [];
  const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
  if (g.layout === 'flow' || g.layout === 'compare') {
    for (let i = 0; i + 1 < boxes.length; i++) {
      const a = boxes[i];
      const b = boxes[i + 1];
      const y = a.y + a.h / 2;
      const x1 = a.x + a.w + 14;
      const x2 = b.x - 14;
      out.push({ from: i, to: i + 1, d: `M${x1},${y} L${x2},${y}`, x1, y1: y, x2, y2: y });
    }
  } else if (g.layout === 'hub') {
    const c = boxes[0];
    for (let i = 1; i < boxes.length; i++) {
      const b = boxes[i];
      const p = mid(b);
      const toLeft = p.x < c.x;
      const x1 = toLeft ? c.x : c.x + c.w;
      const y1 = c.y + c.h / 2;
      const x2 = toLeft ? b.x + b.w : b.x;
      const y2 = p.y;
      const cx = (x1 + x2) / 2;
      out.push({ from: 0, to: i, d: `M${x1},${y1} C${cx},${y1} ${cx},${y2} ${x2},${y2}`, x1, y1, x2, y2 });
    }
  }
  return out;
}

// ---------- items ----------

function fit(text: string, max: number, width: number, per = 0.55, lines = 2) {
  // a font size at which `text` fits `lines` lines of `width`
  const len = Math.max(1, text.length);
  return Math.max(18, Math.min(max, Math.floor((width * lines) / (len * per))));
}

function itemHtml(it: Item, i: number, b: Box, icons: Record<string, string>): string {
  const tone = it.tone || 'neutral';
  const icon = it.icon && icons[it.icon] ? `<div class="ic">${icons[it.icon]}</div>` : '';
  const inner = b.w - 72;
  if (it.kind === 'stat') {
    const v = Number(it.value ?? 0);
    return `<div class="item card stat t-${tone}" id="it${i}" data-kind="stat" data-end="${v}" data-dec="${String(v).includes('.') ? String(v).split('.')[1].length : 0}">
      ${icon}
      <div class="num"><span class="pre">${esc(it.prefix || '')}</span><span class="val">0</span><span class="suf">${esc(it.suffix || '')}</span></div>
      ${it.title ? `<div class="ttl" style="font-size:${fit(it.title, 32, inner)}px">${esc(it.title)}</div>` : ''}
      ${it.body ? `<div class="bdy" style="font-size:${fit(it.body, 23, inner, 0.5, 3)}px">${esc(it.body)}</div>` : ''}
    </div>`;
  }
  if (it.kind === 'chat') {
    const msgs = (it.messages || []).slice(0, 4);
    return `<div class="item card chat t-${tone}" id="it${i}" data-kind="chat">
      ${it.title ? `<div class="chat-h">${icon}<span>${esc(it.title)}</span></div>` : ''}
      <div class="msgs">${msgs.map((m, k) => `<div class="msg m-${m.from}" id="it${i}m${k}"><span>${esc(m.text)}</span></div>`).join('')}</div>
    </div>`;
  }
  if (it.kind === 'terminal') {
    const lines = (it.lines || []).slice(0, 7);
    return `<div class="item term t-${tone}" id="it${i}" data-kind="terminal">
      <div class="bar"><i></i><i></i><i></i><span>${esc(it.title || '')}</span></div>
      <div class="lines">${lines
        .map((l, k) => {
          const cls = /^\s*(✓|ok\b|pass|allow)/i.test(l) ? 'ok' : /^\s*(✗|x\b|blocked|deny|denied|fail|error)/i.test(l) ? 'bad' : /^\s*[$>]/.test(l) ? 'cmd' : '';
          return `<div class="ln ${cls}" id="it${i}l${k}" data-len="${l.length}">${esc(l)}</div>`;
        })
        .join('')}</div>
    </div>`;
  }
  return `<div class="item card t-${tone}" id="it${i}" data-kind="card">
    ${icon}
    ${it.title ? `<div class="ttl" style="font-size:${fit(it.title, b.h < 200 ? 28 : 34, inner)}px">${esc(it.title)}</div>` : ''}
    ${it.body ? `<div class="bdy" style="font-size:${fit(it.body, b.h < 200 ? 20 : 24, inner, 0.5, b.h < 200 ? 2 : 4)}px">${esc(it.body)}</div>` : ''}
    ${tone !== 'neutral' ? `<div class="badge b-${tone}">${tone === 'good' ? '✓' : '✕'}</div>` : ''}
  </div>`;
}

// ---------- the composition ----------

export function compile(graph: SceneGraph, brand: Brand, icons: Record<string, string>): { html: string; duration: number } {
  // at most 5 items (compare: 2) — more would not fit the frame at a readable size
  const g: SceneGraph = { ...graph, items: graph.items.slice(0, graph.layout === 'compare' ? 2 : 5) };
  const { boxes, header, result } = layoutBoxes(g);
  const items = g.items.slice(0, boxes.length);
  const links = connectors(g, boxes);
  const words = g.headline.split(/\s+/).filter(Boolean);
  const accent = new Set((g.accent || '').toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')));
  const hSize = fit(g.headline, g.layout === 'split' ? 72 : 80, header.w, 0.5, 2);

  // ---- the timeline, in seconds ----
  const T: string[] = [];
  let t = 0.2;
  if (g.kicker) T.push(`tl.fromTo("#kicker", { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, ${t});`);
  t += 0.15;
  T.push(`tl.fromTo(".hw > span", { yPercent: 110 }, { yPercent: 0, duration: 0.75, ease: "power3.out", stagger: 0.06 }, ${t.toFixed(2)});`);
  t += 0.06 * words.length + 0.55;

  const entered: number[] = [];
  items.forEach((it, i) => {
    const at = t;
    T.push(`tl.fromTo("#it${i}", { opacity: 0, y: 36, scale: 0.965 }, { opacity: 1, y: 0, scale: 1, duration: 0.7, ease: "power3.out" }, ${at.toFixed(2)});`);
    T.push(`tl.fromTo("#it${i} .ic path, #it${i} .ic line, #it${i} .ic circle, #it${i} .ic rect, #it${i} .ic polyline, #it${i} .ic polygon, #it${i} .ic ellipse", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9, ease: "power2.inOut", stagger: 0.05 }, ${(at + 0.15).toFixed(2)});`);
    T.push(`tl.fromTo("#it${i} .ttl, #it${i} .bdy, #it${i} .chat-h", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.5, ease: "power2.out", stagger: 0.08 }, ${(at + 0.25).toFixed(2)});`);
    let inner = 0.8;
    if (it.kind === 'stat') {
      T.push(`countUp("#it${i}", ${(at + 0.2).toFixed(2)}, 1.3);`);
      inner = 1.5;
    } else if (it.kind === 'chat') {
      (it.messages || []).slice(0, 4).forEach((m, k) => {
        T.push(`tl.fromTo("#it${i}m${k}", { opacity: 0, scale: 0.86, y: 12 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: "back.out(1.6)" }, ${(at + 0.45 + k * 0.7).toFixed(2)});`);
      });
      inner = 0.45 + Math.min(4, it.messages?.length || 0) * 0.7;
    } else if (it.kind === 'terminal') {
      let lt = at + 0.45;
      (it.lines || []).slice(0, 7).forEach((l, k) => {
        const d = Math.min(1.1, 0.25 + l.length * 0.025);
        T.push(`tl.fromTo("#it${i}l${k}", { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: ${d.toFixed(2)}, ease: "steps(${Math.max(4, Math.min(40, l.length))})" }, ${lt.toFixed(2)});`);
        lt += d + 0.18;
      });
      inner = lt - at;
    }
    if (it.tone === 'bad') T.push(`tl.fromTo("#it${i}", { x: 0 }, { keyframes: { x: [0, -9, 8, -6, 4, 0] }, duration: 0.5, ease: "none" }, ${(at + inner).toFixed(2)});`);
    if (it.tone && it.tone !== 'neutral') T.push(`tl.fromTo("#it${i} .badge", { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(2)" }, ${(at + inner).toFixed(2)});`);
    entered[i] = at + 0.7;
    t = at + (g.layout === 'flow' || g.layout === 'hub' ? Math.max(0.55, Math.min(inner, 1.6)) : 0.35 + Math.min(inner, 1.2) * 0.5);
  });

  links.forEach((l, k) => {
    const at = Math.max(entered[l.from], entered[l.to]) + 0.05;
    T.push(`tl.fromTo("#ln${k}", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.6, ease: "power2.inOut" }, ${at.toFixed(2)});`);
    T.push(`tl.fromTo("#hd${k}", { opacity: 0 }, { opacity: 1, duration: 0.2 }, ${(at + 0.5).toFixed(2)});`);
    T.push(`pulse(${k}, ${(at + 0.65).toFixed(2)});`);
  });
  const lastLink = links.length ? Math.max(...links.map((l) => Math.max(entered[l.from], entered[l.to]))) + 1.6 : 0;
  t = Math.max(t + 0.4, lastLink);

  if (g.result) {
    T.push(`tl.fromTo("#result .rt", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, ${t.toFixed(2)});`);
    T.push(`tl.fromTo("#result .mk", { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: "power2.inOut" }, ${(t + 0.35).toFixed(2)});`);
    t += 1.1;
  }
  const focus = Math.min(Math.max(0, g.focus ?? 0), boxes.length - 1);
  const fb = boxes[focus];
  T.push(`tl.fromTo("#stage", { scale: 1 }, { scale: 1.07, duration: 1.6, ease: "power2.inOut" }, ${t.toFixed(2)});`);
  const duration = Math.round((t + 1.6 + 1.8) * 10) / 10; // push, then hold

  const headline = words
    .map((w) => `<span class="hw"><span class="${accent.has(w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')) ? 'acc' : ''}">${esc(w)}</span></span>`)
    .join(' ');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <style>
      ${brand.fontFaces}
      :root {
        --bg: ${brand.bg}; --fg: ${brand.fg}; --brand: ${brand.brand}; --accent: ${brand.accent};
        --surface: color-mix(in srgb, var(--fg) 3.5%, var(--bg)); --muted: color-mix(in srgb, var(--fg) 60%, var(--bg));
        --border: color-mix(in srgb, var(--fg) 12%, var(--bg)); --good: #16a34a; --bad: #e5484d;
        --font-display: ${brand.fontDisplay}; --font-body: ${brand.fontBody}; --font-mono: ${brand.fontMono};
      }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: 1920px; height: 1080px; overflow: hidden; background: var(--bg); color: var(--fg); font-family: var(--font-body); }
      #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; background: var(--bg); }
      .grid { position: absolute; inset: 0; background-image: radial-gradient(color-mix(in srgb, var(--fg) 10%, transparent) 1.2px, transparent 1.2px); background-size: 36px 36px; mask-image: radial-gradient(ellipse at 50% 55%, #000 30%, transparent 75%); }
      .glow { position: absolute; width: 1400px; height: 900px; left: 260px; top: 200px; background: radial-gradient(closest-side, color-mix(in srgb, var(--brand) 9%, transparent), transparent); }
      #stage { position: absolute; inset: 0; transform-origin: ${(fb.x + fb.w / 2).toFixed(0)}px ${(fb.y + fb.h / 2).toFixed(0)}px; }
      #header { position: absolute; left: ${header.x}px; top: ${header.y}px; width: ${header.w}px; ${g.layout === 'split' ? '' : 'text-align: center;'} }
      #kicker { font-family: var(--font-mono); font-size: 22px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--brand); margin-bottom: 22px; }
      #headline { font-family: var(--font-display); font-size: ${hSize}px; line-height: 1.06; font-weight: 600; letter-spacing: -0.025em; }
      .hw { display: inline-block; overflow: hidden; vertical-align: bottom; padding-bottom: 0.08em; }
      .hw > span { display: inline-block; }
      .acc { color: var(--brand); }
      .item { position: absolute; }
      .card { background: var(--surface); border: 1.5px solid var(--border); border-radius: 22px; padding: 30px 34px; box-shadow: 0 18px 50px -24px color-mix(in srgb, var(--fg) 30%, transparent); display: flex; flex-direction: column; gap: 12px; overflow: hidden; }
      .card.t-bad { border-color: color-mix(in srgb, var(--bad) 55%, var(--border)); }
      .card.t-good { border-color: color-mix(in srgb, var(--good) 55%, var(--border)); }
      .ic { width: 64px; height: 64px; border-radius: 16px; display: grid; place-items: center; background: color-mix(in srgb, var(--brand) 11%, var(--bg)); color: var(--brand); flex: none; }
      .ic svg { width: 36px; height: 36px; }
      .ic svg * { stroke-dasharray: 1; stroke-dashoffset: 1; }
      .ttl { font-family: var(--font-display); font-weight: 600; line-height: 1.15; letter-spacing: -0.01em; }
      .bdy { color: var(--muted); line-height: 1.4; }
      .badge { position: absolute; top: 22px; right: 22px; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-weight: 700; font-size: 22px; }
      .b-good { background: var(--good); } .b-bad { background: var(--bad); }
      .stat .num { font-family: var(--font-display); font-weight: 600; font-size: 92px; line-height: 1; letter-spacing: -0.03em; color: var(--brand); font-variant-numeric: tabular-nums; }
      .stat .suf, .stat .pre { font-size: 0.5em; margin-left: 4px; color: var(--fg); }
      .chat { padding: 26px; gap: 16px; }
      .chat-h { display: flex; align-items: center; gap: 14px; font-weight: 600; font-size: 24px; }
      .chat-h .ic { width: 46px; height: 46px; border-radius: 12px; } .chat-h .ic svg { width: 26px; height: 26px; }
      .msgs { display: flex; flex-direction: column; gap: 14px; }
      .msg { display: flex; } .msg span { max-width: 82%; padding: 16px 22px; border-radius: 20px; font-size: 24px; line-height: 1.35; }
      .m-user { justify-content: flex-end; transform-origin: right bottom; } .m-user span { background: var(--brand); color: var(--bg); border-bottom-right-radius: 6px; }
      .m-agent { transform-origin: left bottom; } .m-agent span { background: color-mix(in srgb, var(--fg) 7%, var(--bg)); border-bottom-left-radius: 6px; }
      .m-system { justify-content: center; } .m-system span { background: transparent; border: 1.5px dashed color-mix(in srgb, var(--brand) 60%, var(--border)); color: var(--brand); font-family: var(--font-mono); font-size: 19px; }
      .term { background: color-mix(in srgb, var(--fg) 94%, #000); color: #e6e6e6; border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px -26px rgba(0,0,0,.55); }
      .term .bar { height: 48px; display: flex; align-items: center; gap: 9px; padding: 0 20px; background: rgba(255,255,255,.06); font-family: var(--font-mono); font-size: 17px; color: rgba(255,255,255,.55); }
      .term .bar i { width: 13px; height: 13px; border-radius: 50%; background: rgba(255,255,255,.22); } .term .bar span { margin-left: 12px; }
      .term .lines { padding: 26px 30px; display: flex; flex-direction: column; gap: 12px; font-family: var(--font-mono); font-size: 23px; line-height: 1.35; }
      .ln { white-space: pre-wrap; } .ln.cmd { color: #fff; } .ln.ok { color: #4ade80; } .ln.bad { color: #ff6b6b; }
      svg.links { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
      svg.links path.ln-path { fill: none; stroke: color-mix(in srgb, var(--brand) 70%, var(--border)); stroke-width: 3; stroke-dasharray: 1; stroke-dashoffset: 1; }
      svg.links .head { fill: color-mix(in srgb, var(--brand) 70%, var(--border)); }
      svg.links .dot { fill: var(--brand); }
      #result { position: absolute; left: ${result.x}px; top: ${result.y}px; width: ${result.w}px; ${g.layout === 'split' ? '' : 'text-align: center;'} }
      #result .rw { position: relative; display: inline-block; }
      #result .rt { position: relative; font-family: var(--font-display); font-size: ${fit(g.result || '', 40, result.w, 0.5, 1)}px; font-weight: 600; letter-spacing: -0.015em; }
      #result .mk { position: absolute; left: -10px; right: -10px; bottom: 2px; height: 38%; background: color-mix(in srgb, var(--brand) 22%, transparent); transform-origin: left center; border-radius: 4px; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="1920" data-height="1080">
      <div class="glow"></div>
      <div class="grid"></div>
      <div id="stage">
        <div id="header">
          ${g.kicker ? `<div id="kicker">${esc(g.kicker)}</div>` : ''}
          <div id="headline">${headline}</div>
        </div>
        <svg class="links" viewBox="0 0 1920 1080" width="1920" height="1080">
          ${links
            .map((l, k) => {
              const ang = Math.atan2(l.y2 - l.y1, l.x2 - l.x1);
              const hx = l.x2;
              const hy = l.y2;
              const a1 = ang + Math.PI - 0.45;
              const a2 = ang + Math.PI + 0.45;
              const head = g.layout === 'hub' ? '' : `<polygon class="head" id="hd${k}" points="${hx},${hy} ${hx + 16 * Math.cos(a1)},${hy + 16 * Math.sin(a1)} ${hx + 16 * Math.cos(a2)},${hy + 16 * Math.sin(a2)}"/>`;
              return `<path class="ln-path" id="ln${k}" pathLength="1" d="${l.d}"/>${head || `<g id="hd${k}"></g>`}<circle class="dot" id="dt${k}" r="7" cx="${l.x1}" cy="${l.y1}" opacity="0"/>`;
            })
            .join('\n          ')}
        </svg>
        ${items.map((it, i) => `<div class="item-wrap" style="position:absolute;left:${boxes[i].x}px;top:${boxes[i].y}px;width:${boxes[i].w}px;height:${boxes[i].h}px">${itemHtml(it, i, boxes[i], icons).replace('class="item ', 'style="position:relative;width:100%;height:100%" class="item ')}</div>`).join('\n        ')}
        ${g.result ? `<div id="result"><span class="rw"><span class="mk"></span><span class="rt">${esc(g.result)}</span></span></div>` : ''}
      </div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      function countUp(sel, at, dur) {
        const el = document.querySelector(sel);
        const end = Number(el.dataset.end), dec = Number(el.dataset.dec);
        const val = el.querySelector(".val");
        const o = { v: 0 };
        const show = () => (val.textContent = o.v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
        show();
        tl.fromTo(o, { v: 0 }, { v: end, duration: dur, ease: "power2.out", onUpdate: show }, at);
      }
      function pulse(k, at) {
        const path = document.getElementById("ln" + k), dot = document.getElementById("dt" + k);
        const len = path.getTotalLength();
        const o = { p: 0 };
        const place = () => { const pt = path.getPointAtLength(o.p * len); dot.setAttribute("cx", pt.x); dot.setAttribute("cy", pt.y); };
        tl.fromTo(dot, { opacity: 0 }, { opacity: 1, duration: 0.15 }, at);
        tl.fromTo(o, { p: 0 }, { p: 1, duration: 0.9, ease: "power1.inOut", onUpdate: place }, at);
        tl.to(dot, { opacity: 0, duration: 0.2 }, at + 0.9);
      }
      document.querySelectorAll(".ic svg *").forEach((el) => el.setAttribute("pathLength", "1"));
      ${T.join('\n      ')}
      tl.fromTo(".glow", { x: -40 }, { x: 40, duration: ${duration}, ease: "none" }, 0);
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
`;
  return { html, duration };
}
