/* ============================================================================
   The story film — a product video built from what the brand's site says,
   told with motion-graphic ELEMENTS instead of a copy of the product.

   The images pipeline explains a product with a diagram; this is the same
   thing in motion. A film is a list of BEATS, and every beat is one of a small
   set of general elements, each with its own motion (the HyperFrames
   blueprints, product-agnostic):

     text       kinetic words, the hook / the problem / the turn   (kinetic-type-beats)
     cards      items assemble in a grid, then one is singled out (grid-card-assemble)
     flow       nodes connected by arrows, a pulse runs them, one is flagged
     checklist  a working card: rows arrive and tick off, one is flagged (agent-progress-theater)
     prompt     a question types in, the answer streams back       (prompt-type-submit-generate)
     stat       figures count up                                    (dataviz-countup)
     compare    before | after                                      (comparison-split)
     hub        satellites spring in around a centre                (constellation-hub)
     screen     a screenshot the user uploaded, framed, then one region pointed at

   Nothing here knows any product: the spec carries the words, the brand
   carries the fonts, colours and logo. The ending (closing lines + the mark)
   and the root come from site-scene.mjs, shared with every other film.

   Run: node story-scene.mjs <project dir>   (reads scene.json)
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* one accent phrase per line, written <b>…</b> */
const rich = (s) => esc(s).replace(/&lt;b&gt;/g, '<b>').replace(/&lt;\/b&gt;/g, '</b>');
const words = (s, tag) => rich(s).split(/ (?![^<]*>)/).map((w) => `<span class="w" ${tag}>${w}</span>`).join(' ');

/* A small, general icon set (stroke icons, 24x24). The writer names one. */
export const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  chart: '<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8"/>',
  code: '<path d="m16 18 6-6-6-6M8 6l-6 6 6 6"/>',
  terminal: '<path d="m4 17 6-6-6-6M12 19h8"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  sparkle: '<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  bot: '<rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4M8 16h.01M16 16h.01"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  dollar: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15 6.7L3 16M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M3 21v-5h5"/>',
  arrow: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  star: '<path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12"/>',
};
const icon = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ICONS.sparkle}</svg>`;

/* ── the clock ─────────────────────────────────────────────────────────────
   Every beat: it enters (its elements arrive, paced), it is READ (held still),
   it leaves as the next one arrives. `enter` is how long its own arrival takes,
   so a beat with six cards holds as long after the last card as one with two. */
const ENTER = {
  text: (b) => 0.5 + b.lines.length * 0.55,
  cards: (b) => 0.9 + b.items.length * 0.14 + (b.focus != null ? 1.1 : 0),
  flow: (b) => 0.9 + b.nodes.length * 0.45 + (b.flag != null ? 1.4 : 0.6),
  checklist: (b) => 1.2 + b.rows.length * 0.7,
  prompt: (b) => 1.0 + Math.min(2.2, b.query.length * 0.035) + 0.6 + b.answer.length * 0.35,
  stat: (b) => 0.9 + 1.6,
  compare: () => 2.2,
  hub: (b) => 1.0 + b.items.length * 0.12 + 0.6,
  screen: (b) => 1.2 + (b.focus ? 1.6 : 0),
};
/* How much each element is enlarged to fill the frame: its layout is written at
   a reading size and scaled as one piece, so what moves inside it (the pulse
   along a flow) measures in the same space it is drawn in. */
const SCALE = { text: 1, cards: 1.3, flow: 1.35, checklist: 1.3, prompt: 1.3, stat: 1.3, compare: 1.3, hub: 1.05, screen: 1 };
const HOLD = { text: 1.6, cards: 2.2, flow: 2.2, checklist: 2.2, prompt: 2.2, stat: 2.0, compare: 2.4, hub: 1.8, screen: 2.4 };

function schedule(spec) {
  const T = {};
  let a = spec.textAt ?? 0.4;
  T.beats = spec.beats.map((b) => {
    const enter = ENTER[b.type](b);
    const inAt = a;
    const out = inAt + enter + (b.hold ?? HOLD[b.type]);
    a = out + 0.3;
    return { inAt, enter, out };
  });
  T.end = a + 0.4;
  return T;
}

/* ── the elements ────────────────────────────────────────────────────────── */
const title = (b, i) => (b.title ? `<h2 class="t" id="t-${i}">${rich(b.title)}</h2>` : '');

function markup(b, i, spec) {
  const id = `b${i}`;
  switch (b.type) {
    case 'text':
      return `<div class="kt">${b.lines.map((l, j) => `<div class="kt-l${l.startsWith('*') ? ' acc' : ''}">${words(l.replace(/^\*/, ''), `data-${id}-${j}`)}</div>`).join('')}</div>`;
    case 'cards': {
      const n = b.items.length, cols = n <= 3 ? n : n === 4 ? 2 : 3;
      return `${title(b, i)}<div class="grid" style="grid-template-columns:repeat(${cols},1fr);max-width:${cols === 2 ? 1180 : 1560}px">${b.items.map((c, j) =>
        `<div class="card" id="${id}-c${j}"><div class="card-ic">${icon(c.icon)}</div><div class="card-t">${esc(c.title)}</div>${c.body ? `<div class="card-b">${esc(c.body)}</div>` : ''}${c.tag ? `<div class="tag">${esc(c.tag)}</div>` : ''}</div>`).join('')}</div>`;
    }
    case 'flow':
      return `${title(b, i)}<div class="flow">${b.nodes.map((nd, j) =>
        `${j ? `<div class="wire" id="${id}-w${j}"><i></i></div>` : ''}<div class="node" id="${id}-n${j}"><div class="node-ic">${icon(nd.icon)}</div><div class="node-l">${esc(nd.label)}</div>${nd.sub ? `<div class="node-s">${esc(nd.sub)}</div>` : ''}${b.flag === j && b.flagNote ? `<div class="flag-note" id="${id}-fn">${icon('flag', 'ic-s')}${esc(b.flagNote)}</div>` : ''}</div>`).join('')}<div class="pulse" id="${id}-p"></div></div>`;
    case 'checklist':
      return `${title(b, i)}<div class="panel"><div class="panel-h"><span class="spin" id="${id}-spin"></span><span class="ph-run" id="${id}-run">${esc(b.running || 'Checking…')}</span><span class="ph-done" id="${id}-done">${esc(b.done || 'Done')}</span>${b.header ? `<span class="ph-name">${esc(b.header)}</span>` : ''}</div>${b.rows.map((r, j) =>
        `<div class="row st-${r.status || 'ok'}" id="${id}-r${j}"><span class="rs"><span class="rs-wait"></span><span class="rs-done">${icon(r.status === 'flag' ? 'flag' : r.status === 'warn' ? 'alert' : 'check', 'ic-s')}</span></span><span class="rl">${esc(r.label)}</span>${r.note ? `<span class="rn">${esc(r.note)}</span>` : ''}</div>`).join('')}</div>`;
    case 'prompt':
      return `${title(b, i)}<div class="pr"><div class="pr-in">${icon('search', 'ic-s')}<span class="pr-q">${esc(b.query).split('').map((c) => `<span class="ch" data-${id}-ch>${c === ' ' ? '&nbsp;' : c}</span>`).join('')}</span><span class="caret" id="${id}-caret"></span></div><div class="pr-out" id="${id}-out">${b.answer.map((l, j) =>
        `<div class="pr-l${b.highlight === j ? ' hl' : ''}" id="${id}-a${j}">${icon(b.highlight === j ? 'flag' : 'arrow', 'ic-s')}<span>${rich(l)}</span></div>`).join('')}</div></div>`;
    case 'stat':
      return `${title(b, i)}<div class="stats">${b.items.map((s, j) =>
        `<div class="stat" id="${id}-s${j}"><div class="stat-v" data-v="${esc(s.value)}" id="${id}-v${j}">${esc(s.value)}</div><div class="stat-l">${esc(s.label)}</div></div>`).join('')}</div>`;
    case 'compare': {
      const side = (s, k) => `<div class="cmp cmp-${k}" id="${id}-${k}"><div class="cmp-h">${esc(s.label)}</div>${s.points.map((p) => `<div class="cmp-p">${icon(k === 'l' ? 'x' : 'check', 'ic-s')}<span>${esc(p)}</span></div>`).join('')}</div>`;
      return `${title(b, i)}<div class="cmps">${side(b.left, 'l')}${side(b.right, 'r')}</div>`;
    }
    case 'hub': {
      const n = b.items.length, R = 330;
      return `${title(b, i)}<div class="hub"><svg class="hub-lines" viewBox="-560 -360 1120 720">${b.items.map((_, j) => {
        const a = (-90 + (360 / n) * j) * Math.PI / 180;
        return `<line id="${id}-l${j}" x1="0" y1="0" x2="${(Math.cos(a) * R).toFixed(1)}" y2="${(Math.sin(a) * R * 0.78).toFixed(1)}"/>`;
      }).join('')}</svg><div class="hub-c" id="${id}-hc">${esc(b.center || spec.brand?.name)}</div>${b.items.map((s, j) => {
        const a = (-90 + (360 / n) * j) * Math.PI / 180;
        return `<div class="sat" id="${id}-s${j}" style="left:calc(50% + ${(Math.cos(a) * R).toFixed(1)}px);top:calc(50% + ${(Math.sin(a) * R * 0.78).toFixed(1)}px)">${icon(s.icon)}<span>${esc(s.label)}</span></div>`;
      }).join('')}</div>`;
    }
    case 'screen': {
      const sc = spec.screens[b.screen];
      const f = b.focus;
      /* fits in 1400 x 660 below the title, the screenshot's own proportions */
      const w = Math.round(Math.min(1400, 660 * (sc.w / sc.h)));
      return `${title(b, i)}<div class="shot-wrap"><div class="shot" id="${id}-shot" style="width:${w}px"><div class="shot-bar"><i></i><i></i><i></i></div><div class="shot-img" id="${id}-img"><img src="${sc.src}" alt="">${f ? `<div class="shot-box" id="${id}-box" style="left:${f.x * 100}%;top:${f.y * 100}%;width:${f.w * 100}%;height:${f.h * 100}%"></div>` : ''}</div></div>${f && b.note ? `<div class="shot-note" id="${id}-note">${esc(b.note)}</div>` : ''}</div>`;
    }
  }
  return '';
}

/* ── the motion, per element (runs in the page, on the one timeline) ─────── */
const MOTION = `
function enterBeat(b, i, t0) {
  var id = "b" + i, $ = function (s) { return gsap.utils.toArray(s); };
  var pop = { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: "back.out(1.5)" };
  if (b.type !== "text") { gsap.set("#t-" + i, { opacity: 0, y: 16 }); tl.to("#t-" + i, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, t0); }
  var t = t0 + 0.45;
  if (b.type === "text") {
    b.lines.forEach(function (_, j) {
      var w = $("[data-" + id + "-" + j + "]");
      gsap.set(w, { opacity: 0, y: 22 });
      tl.to(w, { opacity: 1, y: 0, duration: 0.45, stagger: 0.07, ease: "power3.out" }, t0 + 0.15 + j * 0.55);
    });
  }
  if (b.type === "cards") {
    var cards = $("#bt-" + i + " .card");
    gsap.set(cards, { opacity: 0, y: 34, scale: 0.96 });
    tl.to(cards, Object.assign({}, pop, { stagger: 0.14 }), t);
    if (b.focus != null) {
      var at = t + cards.length * 0.14 + 0.7;
      cards.forEach(function (c, j) {
        if (j === b.focus) tl.to(c, { scale: 1.05, borderColor: "var(--accent)", boxShadow: "0 22px 60px rgba(0,0,0,.12)", duration: 0.5, ease: "power3.out" }, at);
        else tl.to(c, { opacity: 0.4, duration: 0.5, ease: "power2.out" }, at);
      });
    }
  }
  if (b.type === "flow") {
    b.nodes.forEach(function (_, j) {
      var n = "#" + id + "-n" + j;
      gsap.set(n, { opacity: 0, y: 20, scale: 0.9 });
      if (j) { gsap.set("#" + id + "-w" + j + " i", { scaleX: 0 }); tl.to("#" + id + "-w" + j + " i", { scaleX: 1, duration: 0.35, ease: "power2.inOut" }, t + j * 0.45 - 0.2); }
      tl.to(n, pop, t + j * 0.45);
    });
    var done = t + b.nodes.length * 0.45 + 0.2;
    var last = b.flag != null ? b.flag : b.nodes.length - 1;
    var p = "#" + id + "-p";
    gsap.set(p, { opacity: 0 });
    var pts = b.nodes.slice(0, last + 1).map(function (_, j) { return centreIn("#" + id + "-n" + j, "#bt-" + i + " .flow"); });
    tl.set(p, { x: pts[0].x, y: pts[0].y }, done);
    tl.to(p, { opacity: 1, duration: 0.2 }, done);
    pts.slice(1).forEach(function (q, k) { tl.to(p, { x: q.x, y: q.y, duration: 0.45, ease: "power1.inOut" }, done + 0.2 + k * 0.45); });
    var hit = done + 0.2 + (pts.length - 1) * 0.45;
    tl.to(p, { opacity: 0, scale: 2.4, duration: 0.35 }, hit);
    if (b.flag != null) {
      tl.to("#" + id + "-n" + b.flag, { borderColor: "var(--accent)", color: "var(--accent)", scale: 1.06, duration: 0.4, ease: "back.out(2)" }, hit);
      b.nodes.forEach(function (_, j) { if (j !== b.flag) tl.to("#" + id + "-n" + j, { opacity: 0.45, duration: 0.5 }, hit + 0.3); });
      if (document.getElementById(id + "-fn")) { gsap.set("#" + id + "-fn", { opacity: 0, y: -8 }); tl.to("#" + id + "-fn", { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, hit + 0.25); }
    }
  }
  if (b.type === "checklist") {
    gsap.set("#bt-" + i + " .panel", { opacity: 0, y: 26 });
    tl.to("#bt-" + i + " .panel", { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, t - 0.2);
    gsap.set("#" + id + "-done", { display: "none" });
    tl.to("#" + id + "-spin", { rotation: 360 * 6, duration: 1 + b.rows.length * 0.7, ease: "none" }, t);
    b.rows.forEach(function (r, j) {
      var row = "#" + id + "-r" + j, at = t + 0.4 + j * 0.7;
      gsap.set(row, { opacity: 0, x: -14 });
      gsap.set(row + " .rs-done", { opacity: 0, scale: 0.4 });
      tl.to(row, { opacity: 1, x: 0, duration: 0.35, ease: "power3.out" }, at);
      tl.to(row + " .rs-wait", { opacity: 0, duration: 0.15 }, at + 0.45);
      tl.to(row + " .rs-done", { opacity: 1, scale: 1, duration: 0.35, ease: "back.out(2.4)" }, at + 0.45);
      if (r.status === "flag") tl.to(row, { backgroundColor: "var(--acc-soft)", duration: 0.3 }, at + 0.45);
    });
    var fin = t + 0.4 + b.rows.length * 0.7;
    tl.set("#" + id + "-run", { display: "none" }, fin);
    tl.set("#" + id + "-done", { display: "inline" }, fin);
    tl.to("#" + id + "-spin", { opacity: 0, duration: 0.2 }, fin);
  }
  if (b.type === "prompt") {
    gsap.set("#bt-" + i + " .pr-in", { opacity: 0, y: 18 });
    tl.to("#bt-" + i + " .pr-in", { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, t - 0.2);
    var ch = $("[data-" + id + "-ch]"), per = Math.min(0.035, 2.2 / Math.max(1, ch.length));
    gsap.set(ch, { display: "none" });
    ch.forEach(function (c, k) { tl.set(c, { display: "inline" }, t + 0.3 + k * per); });
    var sent = t + 0.3 + ch.length * per + 0.35;
    tl.to("#" + id + "-caret", { opacity: 0, duration: 0.1 }, sent);
    b.answer.forEach(function (_, j) {
      var l = "#" + id + "-a" + j;
      gsap.set(l, { opacity: 0, y: 12 });
      tl.to(l, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, sent + 0.25 + j * 0.35);
    });
  }
  if (b.type === "stat") {
    b.items.forEach(function (s, j) {
      var box = "#" + id + "-s" + j, v = document.getElementById(id + "-v" + j), to = numParts(s.value);
      gsap.set(box, { opacity: 0, y: 24 });
      tl.to(box, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, t + j * 0.15);
      if (to) {
        v.textContent = fmt(to, 0);
        var o = { v: 0 };
        tl.to(o, { v: to.n, duration: 1.4, ease: "power2.out", onUpdate: function () { v.textContent = fmt(to, o.v); } }, t + j * 0.15 + 0.1);
      }
    });
  }
  if (b.type === "compare") {
    gsap.set(["#" + id + "-l", "#" + id + "-r"], { opacity: 0, y: 26 });
    tl.to("#" + id + "-l", { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, t);
    tl.to("#" + id + "-r", { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, t + 0.9);
    tl.to("#" + id + "-l", { opacity: 0.55, duration: 0.5 }, t + 1.5);
  }
  if (b.type === "hub") {
    gsap.set("#" + id + "-hc", { opacity: 0, scale: 0.6 });
    tl.to("#" + id + "-hc", { opacity: 1, scale: 1, duration: 0.6, ease: "back.out(1.8)" }, t - 0.1);
    b.items.forEach(function (_, j) {
      gsap.set("#" + id + "-s" + j, { opacity: 0, scale: 0.5 });
      gsap.set("#" + id + "-l" + j, { opacity: 0 });
      tl.to("#" + id + "-l" + j, { opacity: 1, duration: 0.4 }, t + 0.4 + j * 0.12);
      tl.to("#" + id + "-s" + j, { opacity: 1, scale: 1, duration: 0.5, ease: "back.out(2)" }, t + 0.4 + j * 0.12);
    });
  }
  if (b.type === "screen") {
    gsap.set("#" + id + "-shot", { opacity: 0, y: 40, scale: 0.94 });
    tl.to("#" + id + "-shot", { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: "power3.out" }, t - 0.2);
    if (b.focus) {
      var f = b.focus, cx = f.x + f.w / 2, cy = f.y + f.h / 2;
      var z = Math.max(1.4, Math.min(2.4, 0.6 / Math.max(f.w, f.h)));
      /* the content zooms inside its window; the window stays put */
      gsap.set("#" + id + "-img", { transformOrigin: (cx * 100) + "% " + (cy * 100) + "%" });
      tl.to("#" + id + "-img", { scale: z, duration: 1.1, ease: "power3.inOut" }, t + 0.9);
      gsap.set("#" + id + "-box", { opacity: 0 });
      tl.to("#" + id + "-box", { opacity: 1, duration: 0.4 }, t + 1.6);
      if (document.getElementById(id + "-note")) { gsap.set("#" + id + "-note", { opacity: 0, y: 10 }); tl.to("#" + id + "-note", { opacity: 1, y: 0, duration: 0.45 }, t + 1.8); }
    }
  }
}
`;

export function buildStoryScene(dir) {
  const spec = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'));
  for (const [k, b] of spec.beats.entries()) {
    if (!ENTER[b.type]) throw new Error(`beat ${k + 1}: unknown type "${b.type}"`);
    if (b.type === 'screen' && !spec.screens?.[b.screen]) throw new Error(`beat ${k + 1}: no screen "${b.screen}"`);
  }
  const T = schedule(spec);
  const c = spec.colors || {};
  const accent = spec.brand?.accent || c.accent || '#ef4e68';
  const heading = spec.fonts?.heading || spec.font || 'Inter';
  const body = spec.fonts?.body || heading;
  const gf = [...new Set([heading, body])].map((f) => `@import url("https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700&display=block");`).join('\n');
  const paper = c.background || '#ffffff', ink = c.text || '#16161a';

  const html = `<template>
  <style>
    ${gf}
    ${spec.fontFaceCss || ''}
    #root { position:relative; width:100%; height:100%; overflow:hidden; --accent:${accent}; --paper:${paper}; --ink:${ink};
            --muted:color-mix(in srgb, var(--ink) 58%, var(--paper)); --hair:color-mix(in srgb, var(--ink) 12%, var(--paper));
            --surface:color-mix(in srgb, var(--paper) 96%, var(--ink)); --acc-soft:color-mix(in srgb, var(--accent) 12%, var(--paper));
            --hd:"${heading}", system-ui, sans-serif; --bd:"${body}", system-ui, sans-serif;
            font-family:var(--bd); color:var(--ink); background:var(--paper); -webkit-font-smoothing:antialiased; }
    .ground { position:absolute; inset:0; background:var(--paper); }
    .bt { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; }
    .bt-in { display:flex; flex-direction:column; align-items:center; transform-origin:50% 50%; flex:none; }
    .t { font-family:var(--hd); font-weight:500; font-size:56px; line-height:1.15; letter-spacing:-.02em; text-align:center; margin:0 0 64px; max-width:1500px; }
    .t b, .kt-l b, .pr-l b { font-weight:inherit; color:var(--accent); }
    .w { display:inline-block; }
    .kt { text-align:center; }
    .kt-l { font-family:var(--hd); font-weight:500; font-size:72px; line-height:1.18; letter-spacing:-.025em; }
    .kt-l + .kt-l { margin-top:12px; }
    .kt-l.acc { color:var(--accent); }
    .ic { width:34px; height:34px; } .ic-s { width:22px; height:22px; flex:none; }
    .grid { display:grid; gap:28px; width:100%; }
    .card { background:var(--paper); border:1.5px solid var(--hair); border-radius:22px; padding:36px 34px; box-shadow:0 10px 36px rgba(0,0,0,.05); }
    .card-ic { width:64px; height:64px; border-radius:16px; background:var(--acc-soft); color:var(--accent); display:flex; align-items:center; justify-content:center; margin-bottom:26px; }
    .card-t { font-family:var(--hd); font-weight:600; font-size:31px; letter-spacing:-.015em; line-height:1.2; }
    .card-b { margin-top:12px; font-size:22px; line-height:1.45; color:var(--muted); }
    .tag { display:inline-block; margin-top:18px; padding:6px 14px; border-radius:99px; background:var(--surface); border:1px solid var(--hair); font-size:17px; color:var(--muted); }
    .flow { position:relative; display:flex; align-items:center; justify-content:center; width:100%; }
    .node { position:relative; flex:0 0 auto; width:250px; min-height:190px; background:var(--paper); border:2px solid var(--hair); border-radius:22px; padding:28px 22px; text-align:center; color:var(--ink); }
    .node-ic { width:62px; height:62px; margin:0 auto 18px; border-radius:16px; background:var(--surface); display:flex; align-items:center; justify-content:center; color:inherit; }
    .node-l { font-family:var(--hd); font-weight:600; font-size:27px; line-height:1.2; letter-spacing:-.01em; }
    .node-s { margin-top:8px; font-size:19px; line-height:1.35; color:var(--muted); }
    .wire { flex:1 1 40px; max-width:110px; height:3px; position:relative; }
    .wire i { position:absolute; inset:0; background:var(--hair); transform-origin:0 50%; }
    .wire::after { content:""; position:absolute; right:-2px; top:-6px; border:7px solid transparent; border-left:10px solid var(--hair); }
    .pulse { position:absolute; left:0; top:0; width:22px; height:22px; margin:-11px 0 0 -11px; border-radius:99px; background:var(--accent); box-shadow:0 0 0 8px var(--acc-soft); }
    .flag-note { position:absolute; left:50%; top:calc(100% + 22px); transform:translateX(-50%); white-space:nowrap; display:flex; gap:10px; align-items:center;
                 background:var(--accent); color:#fff; font-size:21px; padding:10px 18px; border-radius:12px; }
    .panel { width:1000px; background:var(--paper); border:1.5px solid var(--hair); border-radius:24px; overflow:hidden; box-shadow:0 16px 50px rgba(0,0,0,.07); }
    .panel-h { display:flex; align-items:center; gap:14px; padding:22px 30px; border-bottom:1px solid var(--hair); background:var(--surface); font-size:22px; color:var(--muted); }
    .ph-name { margin-left:auto; font-family:var(--hd); font-weight:600; color:var(--ink); }
    .spin { width:22px; height:22px; border-radius:99px; border:3px solid var(--hair); border-top-color:var(--accent); }
    .row { display:flex; align-items:center; gap:18px; padding:22px 30px; border-bottom:1px solid var(--hair); font-size:25px; }
    .row:last-child { border-bottom:0; }
    .rs { position:relative; width:30px; height:30px; flex:none; }
    .rs > span { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; }
    .rs-wait::before { content:""; width:12px; height:12px; border-radius:99px; background:var(--hair); }
    .st-ok .rs-done { color:#16a34a; } .st-warn .rs-done { color:#d97706; } .st-flag .rs-done { color:var(--accent); }
    .rl { font-family:var(--hd); font-weight:500; }
    .rn { margin-left:auto; font-size:20px; color:var(--muted); text-align:right; }
    .st-flag .rn { color:var(--accent); }
    .pr { width:1060px; }
    .pr-in { display:flex; align-items:center; gap:16px; padding:26px 30px; border:2px solid var(--hair); border-radius:20px; font-size:30px; background:var(--paper); color:var(--muted); }
    .pr-q { color:var(--ink); }
    .caret { width:3px; height:34px; background:var(--accent); }
    .pr-out { margin-top:26px; }
    .pr-l { display:flex; gap:16px; align-items:flex-start; padding:18px 26px; font-size:26px; line-height:1.4; border-radius:16px; color:var(--ink); }
    .pr-l .ic-s { margin-top:6px; color:var(--muted); }
    .pr-l.hl { background:var(--acc-soft); } .pr-l.hl .ic-s { color:var(--accent); }
    .stats { display:flex; gap:44px; justify-content:center; width:100%; }
    .stat { flex:0 1 420px; text-align:center; padding:44px 30px; border:1.5px solid var(--hair); border-radius:24px; background:var(--paper); }
    .stat-v { font-family:var(--hd); font-weight:600; font-size:96px; letter-spacing:-.03em; color:var(--accent); line-height:1; }
    .stat-l { margin-top:18px; font-size:25px; line-height:1.35; color:var(--muted); }
    .cmps { display:flex; gap:40px; width:100%; max-width:1500px; }
    .cmp { flex:1; border-radius:24px; padding:40px 42px; border:1.5px solid var(--hair); background:var(--paper); }
    .cmp-r { border:2px solid var(--accent); }
    .cmp-h { font-family:var(--hd); font-weight:600; font-size:32px; margin-bottom:24px; }
    .cmp-r .cmp-h { color:var(--accent); }
    .cmp-p { display:flex; gap:14px; align-items:flex-start; font-size:25px; line-height:1.4; padding:10px 0; }
    .cmp-p .ic-s { margin-top:5px; } .cmp-l .ic-s { color:var(--muted); } .cmp-r .ic-s { color:var(--accent); }
    .hub { position:relative; width:1120px; height:720px; }
    .hub-lines { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
    .hub-lines line { stroke:var(--hair); stroke-width:2.5; stroke-dasharray:6 8; }
    .hub-c { position:absolute; left:50%; top:50%; width:230px; height:230px; margin:-115px 0 0 -115px; border-radius:99px; background:var(--paper); border:2px solid var(--accent);
             display:flex; align-items:center; justify-content:center; text-align:center; padding:26px; font-family:var(--hd); font-weight:600; font-size:28px; box-shadow:0 0 0 14px var(--acc-soft); }
    .hub-c img { max-width:150px; max-height:90px; }
    .sat { position:absolute; transform:translate(-50%,-50%); display:flex; align-items:center; gap:12px; padding:16px 22px; background:var(--paper); border:1.5px solid var(--hair);
           border-radius:16px; font-size:23px; white-space:nowrap; box-shadow:0 8px 26px rgba(0,0,0,.05); }
    .sat .ic { width:26px; height:26px; color:var(--accent); }
    .shot-wrap { position:relative; width:100%; display:flex; flex-direction:column; align-items:center; }
    .shot { position:relative; overflow:hidden; border-radius:16px; overflow:hidden; border:1.5px solid var(--hair); background:#fff; box-shadow:0 22px 70px rgba(0,0,0,.12); }
    .shot-bar { height:34px; background:var(--surface); border-bottom:1px solid var(--hair); display:flex; gap:8px; align-items:center; padding:0 14px; }
    .shot-bar i { width:11px; height:11px; border-radius:99px; background:var(--hair); display:block; }
    .shot-img { position:relative; overflow:hidden; } .shot img { display:block; width:100%; }
    .shot-box { position:absolute; border:3px solid var(--accent); border-radius:10px; box-shadow:0 0 0 4000px rgba(0,0,0,.18); }
    .shot-note { margin-top:26px; padding:12px 22px; border-radius:12px; background:var(--accent); color:#fff; font-size:24px; }
  </style>

  <div id="root" data-composition-id="${spec.id}" data-width="1920" data-height="1080">
    <div id="st-ground" class="clip ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>
    <div id="st-body" class="clip" data-start="0" data-duration="${T.end}" data-track-index="1">
${spec.beats.map((b, i) => { const k = SCALE[b.type] ?? 1; return `      <section class="bt" id="bt-${i}"><div class="bt-in" style="width:${Math.round(1620 / k)}px;transform:scale(${k})">${markup(b, i, spec)}</div></section>`; }).join('\n')}
    </div>
  </div>

  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      var BEATS = ${JSON.stringify(spec.beats)};
      var T = ${JSON.stringify(T)};
      function numParts(v) {
        var m = String(v).match(/^([^0-9-]*)(-?[0-9][0-9,]*(?:\\.[0-9]+)?)(.*)$/);
        if (!m) return null;
        var n = m[2], dec = (n.split(".")[1] || "").length;
        return { pre: m[1], n: parseFloat(n.replace(/,/g, "")), dec: dec, comma: n.indexOf(",") !== -1, suf: m[3] };
      }
      function fmt(p, v) {
        var t = v.toFixed(p.dec);
        if (p.comma) { var parts = t.split("."); parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); t = parts.join("."); }
        return p.pre + t + p.suf;
      }
      /* the centre of an element inside a container, in the container's pixels */
      function centreIn(sel, box) {
        var e = document.querySelector(sel), c = document.querySelector(box);
        return { x: e.offsetLeft + e.offsetWidth / 2, y: e.offsetTop + e.offsetHeight / 2 };
      }
      ${MOTION}
      BEATS.forEach(function (b, i) {
        var bt = "#bt-" + i, s = T.beats[i];
        gsap.set(bt, { opacity: 0 });
        tl.set(bt, { opacity: 1 }, s.inAt);
        enterBeat(b, i, s.inAt);
        tl.to(bt, { opacity: 0, y: -24, duration: 0.4, ease: "power2.in" }, s.out);
      });
      tl.to({}, { duration: T.end }, 0);
      window.__timelines["${spec.id}"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;
  mkdirSync(join(dir, 'compositions', 'frames'), { recursive: true });
  writeFileSync(join(dir, 'compositions', 'frames', `${spec.id}.html`), html);
  return T;
}

/* Build a project: scene.json → the story, the ending (closing + mark) and the root. */
export async function buildStoryProject(dir) {
  const T = buildStoryScene(dir);
  const { buildMark, buildRoot } = await import('./site-scene.mjs');
  const md = buildMark(dir);
  const total = buildRoot(dir, T.end, md);
  return { T, total };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  buildStoryProject(process.argv[2]).then((r) => console.log(JSON.stringify({ end: r.T.end, total: r.total })));
}
