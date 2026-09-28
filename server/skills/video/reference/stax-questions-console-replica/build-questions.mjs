/* ============================================================================
   Generate 02-questions from the SAME replica pages the console uses:
   Overview → Prompts (the questions buyers ask, scored) → Search engines
   (what each engine answered, and the report) — one continuous shot.

   The camera leans in on the rail item the cursor is about to click, then
   pulls back out onto the page it opened.

   The console never jumps between cuts. It sits still in the frame; a cursor
   moves to the rail and clicks each page. Captions sit ABOVE the dashboard in
   plain type (VIDEO-GUIDE.md).

   Stage is 1520 wide: rail 218 + 24px padding each side + the 1254px content
   box every replica page is authored for (CONTRACT.md).

   Run: node build-questions.mjs
   ========================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = '../compositions/frames';
const CSS = readFileSync('console.css', 'utf8')
  .replace(/\.\.\/\.\.\/assets\/fonts\//g, 'assets/fonts/');

const page = (k) => readFileSync(`pages/${k}.html`, 'utf8')
  .replace(/^<!--[\s\S]*?-->\s*/, '')
  .replace(/<section class="page"[^>]*>/, '')
  .replace(/<\/section>\s*$/, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '');

/** Replace exactly one occurrence, or fail the build — a silent miss would animate nothing. */
function once(src, from, to) {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one "${from.slice(0, 60)}", found ${n}`);
  return src.replace(from, to);
}
/** Replace the first occurrence only (the same markup repeats further down the page). */
function first(src, from, to) {
  if (!src.includes(from)) throw new Error(`missing "${from.slice(0, 60)}"`);
  return src.replace(from, to);
}

/* NAV — all eleven, verbatim from ~/geo-console/src/lib/state.ts */
const NAV = [
  ['overview','Overview'],['metrics','Metrics'],['search','Search engines'],
  ['leaderboard','Leaderboard'],['skills','Fix your website'],['traffic','Agent traffic'],
  ['chat','Ask agent'],['evals','Evals'],['prompts','Prompts'],
  ['settings','Settings'],['billing','Billing'],
];
const ICON = {
  overview:'<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M4.8 10.5V7.2M8 10.5V5M11.2 10.5V8.6"/>',
  metrics:'<path d="M2.5 13.5h11"/><rect x="3.2" y="8" width="2.2" height="4.2" rx=".5"/><rect x="6.9" y="4.5" width="2.2" height="7.7" rx=".5"/><rect x="10.6" y="6.4" width="2.2" height="5.8" rx=".5"/>',
  search:'<circle cx="7.2" cy="7.2" r="4.2"/><path d="M10.4 10.4 13.5 13.5M5.4 7.2h3.6"/>',
  leaderboard:'<path d="M2 13.5h12M6 13.5V5.5h4v8M2 13.5V9h4M10 13.5V7.5h4v6"/>',
  skills:'<path d="M9.9 2.6a3 3 0 0 0 3.9 3.9l-6.1 6.1a2 2 0 1 1-2.8-2.8Z"/><path d="M4.6 11.4h.01"/>',
  traffic:'<path d="M1.8 8.5h2.6l1.6-4 2.6 8 1.8-5.2 1.1 1.2h2.7"/>',
  chat:'<path d="M13.5 9.2a2 2 0 0 1-2 2H6l-3 2.3v-2.3a2 2 0 0 1-.5-1.3V4.3a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2Z"/><path d="M5.6 5.9h4.8M5.6 8.1h3"/>',
  evals:'<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="m5.4 8.2 1.8 1.8 3.4-3.6"/>',
  prompts:'<path d="M3 4.2h10M3 8h10M3 11.8h6.5"/>',
  settings:'<circle cx="8" cy="8" r="2.1"/><path d="M8 1.8v1.6M8 12.6v1.6M14.2 8h-1.6M3.4 8H1.8M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7 3.6 3.6"/>',
  billing:'<rect x="1.8" y="3.5" width="12.4" height="9" rx="1.5"/><path d="M1.8 6.6h12.4M4.3 10h2.6"/>',
};
const svg = (k) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" style="flex:none;display:block">${ICON[k]}</svg>`;

const rail = (on) => `
      <aside class="rail">
        <div class="rail-brand" data-pop>
          <svg class="orb" width="22" height="22" viewBox="0 0 100 100" aria-hidden="true">
            <defs><linearGradient id="b2orb" x1=".3" y1="0" x2=".7" y2="1">
              <stop offset="0" stop-color="#ef7440"/><stop offset=".34" stop-color="#e8612c"/>
              <stop offset=".66" stop-color="#e8612c"/><stop offset="1" stop-color="#c24a1b"/></linearGradient></defs>
            <circle cx="50" cy="50" r="50" fill="url(#b2orb)"/>
            <g fill="#fff" transform="translate(0 4)">
              <path d="M35.6 32.4c1.9-2.6 5-2.3 6.3.6 2.6 5.9 4.4 12.3 5.1 18.9.3 3-3 4.9-5.4 3.1a11.9 11.9 0 0 0-11.6-1.4c-2.7 1.2-5.4-1.3-4.4-4.1a54.6 54.6 0 0 1 10-17.1Z"/>
              <path d="M64.4 32.4c-1.9-2.6-5-2.3-6.3.6a72.7 72.7 0 0 0-5.1 18.9c-.3 3 3 4.9 5.4 3.1a11.9 11.9 0 0 1 11.6-1.4c2.7 1.2 5.4-1.3 4.4-4.1a54.6 54.6 0 0 0-10-17.1Z"/></g>
          </svg>
          <span class="rail-brand-name">Stax</span>
        </div>
        <div class="rail-acct" data-pop><span class="rail-acct-name">usestax.com</span><a class="rail-acct-out" href="#">↗</a></div>
        <nav class="rail-nav">${NAV.map(([k, label]) => `
          <button class="rail-item${k === on ? ' on' : ''}" id="nav-${k}" data-pop><span class="rail-item-l"><span class="rail-item-ico">${svg(k)}</span><span class="rail-item-label">${label}</span></span>${k === 'prompts' ? '<span class="rail-item-meta">48</span>' : ''}</button>`).join('')}
        </nav>
        <div class="rail-foot" data-pop>Sign out</div>
      </aside>`;

const head = (title, sub) =>
  `<div class="page-head"><div><h1 class="page-title">${title}</h1><p class="page-sub">${sub}</p></div><div class="head-actions"></div></div>`;



/* ── the pages, with ids on the pieces that move ─────────────────────────── */

let prompts = page('prompts');
let pr = 0;
let zeroRow = null;
prompts = prompts.replace(/<div class="pr"([^>]*)>([\s\S]*?)(?=<div class="pr"|$)/g, (m, attrs, body) => {
  const id = `q-row-${++pr}`;
  // the row nobody returns — the one the camera pushes in on
  if (body.includes('Best way to audit citations')) zeroRow = id;
  return `<div class="pr" id="${id}"${attrs}>${body}`;
});
if (pr < 7) throw new Error(`expected the tracked-question rows, found ${pr}`);
if (!zeroRow) throw new Error('the zero-visibility question is not in the replica any more');

let search = page('search');
let ep = 0;
search = search.replace(/<div class="card ep">/g, () => `<div class="card ep" id="s-ep-${++ep}">`);
if (ep !== 4) throw new Error(`expected 4 engine panels, found ${ep}`);
let tb = 0;
search = search.replace(/<button class="tb( on)?" data-tab="([a-z]+)">/g, (_m, on, k) => `<button class="tb${on ?? ''}" id="s-tab-${k}" data-tab="${k}">`);
if (tb === 0 && !search.includes('s-tab-report')) throw new Error('the search tabs are not in the replica any more');
search = search.replace(/<div class="tabpane( on)?" data-pane="([a-z]+)">/g, (_m, on, k) => `<div class="tabpane${on ?? ''}" id="s-pane-${k}" data-pane="${k}">`);

/* ── the scene clock ────────────────────────────────────────────────────── */
const T = {
  /* timed to assets/audio/voiceover.wav; the scene starts at 10.6s in the video */
  claim2: 2.2,      // "and scores every one of them"
  consoleIn: 4.3,
  pop: 4.9,
  lean1: 6.0,       // lean in on the rail item before the click
  toPrompts: 6.4,   // the page swaps under "each run through Perplexity, Exa…"
  wide1: 7.2,
  prompts: 7.6,     // the tracked questions fill in, each with its score
  zeroIn: 13.1,     // "here's one at zero"
  wide2: 16.9,
  lean2: 16.9,
  toSearch: 17.2,   // "so you read what each engine actually answered"
  wide3: 18.6,
  search: 19.0,     // the four engines' own responses
  zoomPanel: 21.5,  // "the pages it cited, the competitors it named"
  wide4: 24.3,
  tabClick: 24.9,   // the cursor opens the Report tab
  zoomReport: 26.9, // "named on most questions, cited on almost none"
  end: 31.2,
};

const STAGE_W = 1520, STAGE_H = 900, STAGE_S = 0.93, STAGE_Y = 100;

const CAPTIONS = [
  'The questions your buyers actually ask.',
  '<b>48 questions</b>, each scored on four engines.',
  'Zero here. <b>No engine returned you.</b>',
  'So you read what each engine answered instead.',
  'Named, <b>never cited</b> — and what to change.',
];

const html = `<template>
  <style>
${CSS}

    #root { position:relative; width:1920px; height:1080px; overflow:hidden; background:transparent;
            font-family:var(--sans); color:var(--ink); -webkit-font-smoothing:antialiased; }
    .ground { position:absolute; inset:0; background:var(--bg); }

    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }

    .stage-wrap { position:absolute; left:50%; top:50%; width:${STAGE_W}px; height:${STAGE_H}px;
                  margin-left:${-STAGE_W / 2}px; margin-top:${-STAGE_H / 2 + STAGE_Y}px;
                  transform:scale(${STAGE_S}); transform-origin:50% 50%; }
    .stage { position:relative; width:${STAGE_W}px; height:${STAGE_H}px; background:var(--bg);
             border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    .stage .app { height:${STAGE_H}px; }
    .stage .main { position:relative; overflow:hidden; }
    .pgv { position:absolute; top:0; left:24px; right:24px; bottom:0; overflow:hidden; }
    .pgv .page-head { position:relative; z-index:2; background:var(--bg); }

    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none;
              filter:drop-shadow(0 2px 3px rgba(0,0,0,.28)); }
    .cursor svg { display:block; transform-origin:2px 2px; }
    .click-ring { position:absolute; left:-22px; top:-22px; width:44px; height:44px; border-radius:99px;
                  border:2px solid var(--accent); }

    .b2-claim { position:absolute; left:50%; top:50%; width:1400px; margin-left:-700px; margin-top:-80px; text-align:center; }
    .b2-line { font-size:66px; line-height:1.18; letter-spacing:-.02em; color:var(--ink); }
    .b2-w { display:inline-block; margin-right:.26em; }
    .b2-coral { color:var(--accent); }

    .cap-band { position:absolute; left:0; right:0; top:0; height:196px; background:var(--bg); z-index:5; }
    .cap { position:absolute; left:${(1920 - STAGE_W * STAGE_S) / 2}px; top:92px; right:120px;
           font-size:46px; font-weight:400; line-height:1.2; letter-spacing:-.015em; color:var(--ink); white-space:nowrap; }
    .cap b { font-weight:400; color:var(--accent); }
  </style>

  <div id="root" data-composition-id="02-questions" data-width="1920" data-height="1080">
    <div class="clip ground" id="q2-ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>
    <div class="clip" id="q2-scene" data-start="0" data-duration="${T.end}" data-track-index="1">
      <div class="cam-outer" id="cam-o"><div class="cam-inner" id="cam-i">

        <div class="stage-wrap" id="stage-wrap">
          <div class="stage" id="stage">
            <div class="app">
${rail('overview')}
              <main class="main">
                <div class="pgv" id="v-overview">
                  ${head('Overview', 'The latest metric and search results at a glance.')}
                  <section class="page on" data-page="overview">${page('overview')}</section>
                </div>
                <div class="pgv" id="v-prompts">
                  ${head('Prompts', 'Every tracked question and how you place on it.')}
                  <section class="page on" data-page="prompts">${prompts}</section>
                </div>
                <div class="pgv" id="v-search">
                  ${head('Search engines', 'Every tracked prompt through Perplexity, Exa, Parallel and Tavily — side by side.')}
                  <section class="page on" data-page="search">${search}</section>
                </div>
              </main>
            </div>

            <div class="cursor" id="cursor">
              <div class="click-ring" id="ring"></div>
              <svg id="cursor-svg" width="30" height="44" viewBox="0 0 22 32"><path d="M1.5 1.5v24.2l6.1-5.6 4.1 9.4 4-1.8-4-9.2h8.3Z" fill="#171717" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>

        <div class="b2-claim" id="b2-claim">
          <div class="b2-line">${'Stax tracks the questions'.split(' ').map((w, i) => `<span class="b2-w" data-w1="${i}">${w}</span>`).join('')}</div>
          <div class="b2-line">${[['your',0],['buyers',0],['actually',1],['ask.',1]].map(([w, c], i) => `<span class="b2-w${c ? ' b2-coral' : ''}" data-w2="${i}">${w}</span>`).join('')}</div>
        </div>

      </div></div>

      <div class="cap-band" id="cap-band" data-layout-allow-overlap data-layout-allow-occlusion>
${CAPTIONS.map((c, i) => `        <div class="cap" id="cap-${i}">${c}</div>`).join('\n')}
      </div>
    </div>
  </div>

  <script>
    (function () {
      window.__timelines = window.__timelines || {};
      var tl = gsap.timeline({ paused: true });
      var q = function (i) { return document.getElementById(i); };
      var T = ${JSON.stringify(T)};
      var S = ${STAGE_S};

      var stage = q("stage");
      function inStage(el) {
        var x = 0, y = 0, n = el;
        while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
      }
      function navTip(k) { var b = inStage(q("nav-" + k)); return { x: b.x + 58, y: b.y + b.h / 2 }; }
      var tipPrompts = navTip("prompts"), tipSearch = navTip("search");
      var tabBox = inStage(q("s-tab-report"));
      var tipTab = { x: tabBox.x + tabBox.w / 2, y: tabBox.y + tabBox.h / 2 };

      function inRoot(el) {
        var rr = q("root").getBoundingClientRect(), b = el.getBoundingClientRect(), k = rr.width / 1920 || 1;
        return { x: (b.left - rr.left) / k, y: (b.top - rr.top) / k, w: b.width / k, h: b.height / k };
      }
      var navPromptsBox = inRoot(q("nav-prompts")), navSearchBox = inRoot(q("nav-search"));
      var zeroBox = inRoot(q("${zeroRow}"));
      var panelBox = inRoot(q("s-ep-1"));
      /* the report pane is hidden at rest, so it is measured with one flash of display */
      var reportEl = q("s-pane-report");
      reportEl.style.display = "block";
      var reportBox = inRoot(reportEl);
      reportEl.style.display = "";
      var tabRootBox = inRoot(q("s-tab-report"));

      function zoomTo(box, at, maxZ, dur) {
        var Z = Math.min(maxZ, (0.9 * 1920) / box.w);
        var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
        var d = dur || 1.1;
        tl.to("#cam-o", { scale: Z, duration: d, ease: "power3.inOut" }, at);
        tl.to("#cam-i", { x: 960 - cx, y: 560 / Z + 540 * (1 - 1 / Z) - cy, duration: d, ease: "power3.inOut" }, at);
      }
      function zoomOut(at, dur) {
        var d = dur || 1.0;
        tl.to("#cam-o", { scale: 1, duration: d, ease: "power3.inOut" }, at);
        tl.to("#cam-i", { x: 0, y: 0, duration: d, ease: "power3.inOut" }, at);
      }
      function lean(box, at) { zoomTo({ x: box.x - 90, y: box.y - 40, w: box.w + 620, h: box.h + 80 }, at, 1.5, 0.9); }

      /* ═══ 1. the claim, then the console arrives ══════════════════════ */
      var w1 = gsap.utils.toArray("[data-w1]"), w2 = gsap.utils.toArray("[data-w2]");
      gsap.set([w1, w2], { opacity: 0, y: 18 });
      gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });
      tl.to(w1, { opacity: 1, y: 0, duration: 0.45, stagger: 0.09, ease: "power3.out" }, 0.45);
      tl.fromTo(w2, { opacity: 0, scale: 0.6, y: 18 }, { opacity: 1, scale: 1, y: 0, duration: 0.5, stagger: 0.08, ease: "back.out(2)" }, T.claim2);
      tl.to("#b2-claim", { opacity: 0, y: -40, scale: 0.96, duration: 0.6, ease: "power2.in" }, T.consoleIn);
      tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);

      /* ═══ 2. rail and Overview pop in together ═══════════════════════ */
      var left = gsap.utils.toArray(".rail [data-pop]");
      var ov = "#v-overview .pg-overview";
      var secs = gsap.utils.toArray(ov + " .sec");
      var right = [q("v-overview").querySelector(".page-head")]
        .concat(gsap.utils.toArray(ov + " .mcard")).concat(secs.slice(0, 1))
        .concat(gsap.utils.toArray(ov + " .strip-i")).concat(secs.slice(1));
      gsap.set(left, { opacity: 0, x: -16, scale: 0.9, transformOrigin: "0% 50%" });
      gsap.set(right, { opacity: 0, y: 16, scale: 0.97 });
      left.forEach(function (el, i) { tl.to(el, { opacity: 1, x: 0, scale: 1, duration: 0.42, ease: "back.out(1.7)" }, T.pop + i * 0.075); });
      right.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: "back.out(1.4)" }, T.pop + i * 0.075); });

      gsap.set(["#v-prompts", "#v-search"], { opacity: 0 });
      gsap.set("#cursor", { opacity: 0, x: 1100, y: 620 });
      gsap.set("#ring", { opacity: 0, scale: 0.2 });
      gsap.set(["#nav-prompts", "#nav-search"], { backgroundColor: "rgba(237,237,235,0)" });

      var CAP = [[T.consoleIn + 0.55, T.toPrompts + 1.05], [T.prompts, T.zeroIn + 0.1], [T.zeroIn + 0.5, T.wide2 + 0.6],
                 [T.search - 0.2, T.wide4 + 0.6], [T.zoomReport - 0.3, T.end + 1]];
      gsap.set(".cap", { opacity: 0, y: 14 });
      CAP.forEach(function (c, i) {
        tl.to("#cap-" + i, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, c[0]);
        if (c[1] < T.end) tl.to("#cap-" + i, { opacity: 0, y: -10, duration: 0.3, ease: "power2.in" }, c[1]);
      });

      function press(at) {
        tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, at);
        tl.to("#cursor-svg", { scale: 1, duration: 0.22, ease: "back.out(3)" }, at + 0.09);
        tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 }, { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, at + 0.04);
      }
      function clickTo(from, to, tip, at) {
        tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, at - 0.35);
        tl.to("#cursor", { x: tip.x, y: tip.y, duration: 1.0, ease: "power3.inOut" }, at);
        tl.to("#nav-" + to, { backgroundColor: "#F1F1EF", duration: 0.18 }, at + 0.82);
        press(at + 1.08);
        tl.to("#nav-" + from, { backgroundColor: "rgba(237,237,235,0)", duration: 0.14 }, at + 1.14);
        tl.set("#nav-" + from, { fontWeight: 400 }, at + 1.14);
        tl.to("#nav-" + to, { backgroundColor: "#EDEDEB", duration: 0.14 }, at + 1.14);
        tl.set("#nav-" + to, { fontWeight: 500 }, at + 1.14);
        tl.to("#v-" + from, { opacity: 0, duration: 0.18, ease: "power1.out" }, at + 1.16);
        tl.to("#v-" + to, { opacity: 1, duration: 0.22, ease: "power1.out" }, at + 1.2);
        tl.to("#cursor", { x: tip.x + 30, y: tip.y + 190, opacity: 0, duration: 0.7, ease: "power2.inOut" }, at + 1.55);
      }

      /* ═══ 3. Prompts: every tracked question, with its score ══════════ */
      lean(navPromptsBox, T.lean1);
      clickTo("overview", "prompts", tipPrompts, T.toPrompts);
      zoomOut(T.wide1, 0.9);

      var pp = "#v-prompts ";
      var pTop = [q("v-prompts").querySelector(".page-head")].concat(gsap.utils.toArray(pp + ".hd, " + pp + ".lede, " + pp + ".ph"));
      var pRows = gsap.utils.toArray(pp + ".pr");
      var pBars = pRows.map(function (r) { return r.querySelector(".track span"); }).filter(Boolean);
      var pW = pBars.map(function (b) { return b.style.width || "0%"; });
      gsap.set(pTop, { opacity: 0, y: 14, scale: 0.98 });
      gsap.set(pRows, { opacity: 0, y: 12 });
      gsap.set(pBars, { width: "0%" });
      pTop.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.4)" }, T.prompts - 0.2 + i * 0.08); });
      pRows.forEach(function (el, i) {
        var t = T.prompts + 0.35 + i * 0.13;
        tl.to(el, { opacity: 1, y: 0, duration: 0.36, ease: "power3.out" }, t);
        if (pBars[i]) tl.to(pBars[i], { width: pW[i], duration: 0.5, ease: "power2.out" }, t + 0.08);
      });

      zoomTo(zeroBox, T.zeroIn, 1.7);
      tl.to(pRows.filter(function (r) { return r.id !== "${zeroRow}"; }), { opacity: 0.25, duration: 0.5, ease: "power2.inOut" }, T.zeroIn + 0.2);
      zoomOut(T.wide2, 0.9);
      tl.to(pRows, { opacity: 1, duration: 0.4, ease: "power2.inOut" }, T.wide2);

      /* ═══ 4. Search engines: the four responses, then the report ══════ */
      lean(navSearchBox, T.lean2);
      clickTo("prompts", "search", tipSearch, T.toSearch);
      zoomOut(T.wide3, 0.9);

      var ss = "#v-search ";
      var sTop = [q("v-search").querySelector(".page-head")].concat(gsap.utils.toArray(ss + ".tabs, " + ss + ".sc-h"));
      var panels = gsap.utils.toArray(ss + ".ep");
      var answers = panels.map(function (p) { return p.querySelector(".a"); }).filter(Boolean);
      var asks = panels.map(function (p) { return p.querySelector(".q"); }).filter(Boolean);
      gsap.set(sTop, { opacity: 0, y: 14, scale: 0.98 });
      gsap.set(panels, { opacity: 0, y: 14 });
      gsap.set(asks.concat(answers), { opacity: 0, y: 10 });
      sTop.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: "back.out(1.4)" }, T.search - 0.3 + i * 0.09); });
      panels.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, duration: 0.4, ease: "power3.out" }, T.search + i * 0.12); });
      asks.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, duration: 0.32, ease: "power3.out" }, T.search + 0.5 + i * 0.16); });
      answers.forEach(function (el, i) { tl.to(el, { opacity: 1, y: 0, duration: 0.36, ease: "power3.out" }, T.search + 0.95 + i * 0.22); });

      zoomTo({ x: panelBox.x, y: panelBox.y, w: panelBox.w, h: panelBox.h }, T.zoomPanel, 1.75);
      zoomOut(T.wide4, 0.9);

      /* the Report tab, clicked in the page itself */
      gsap.set("#s-pane-report", { opacity: 0 });
      tl.to("#cursor", { opacity: 1, duration: 0.25, ease: "power2.out" }, T.tabClick - 0.3);
      tl.to("#cursor", { x: tipTab.x, y: tipTab.y, duration: 0.95, ease: "power3.inOut" }, T.tabClick);
      press(T.tabClick + 1.0);
      tl.to("#s-tab-responses", { color: "#6E6E6E", borderBottomColor: "rgba(232,97,44,0)", duration: 0.2 }, T.tabClick + 1.1);
      tl.to("#s-tab-report", { color: "#171717", borderBottomColor: "#E8612C", duration: 0.2 }, T.tabClick + 1.1);
      tl.to("#s-pane-responses", { opacity: 0, duration: 0.25, ease: "power1.out" }, T.tabClick + 1.12);
      tl.set("#s-pane-responses", { display: "none" }, T.tabClick + 1.37);
      tl.set("#s-pane-report", { display: "block" }, T.tabClick + 1.37);
      tl.to("#s-pane-report", { opacity: 1, duration: 0.3, ease: "power1.out" }, T.tabClick + 1.4);
      tl.to("#cursor", { x: tipTab.x + 40, y: tipTab.y + 200, opacity: 0, duration: 0.7, ease: "power2.inOut" }, T.tabClick + 1.5);

      zoomTo({ x: reportBox.x, y: tabRootBox.y + 40, w: reportBox.w, h: 420 }, T.zoomReport, 1.6);

      tl.to({}, { duration: T.end }, 0);
      window.__timelines["02-questions"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;

writeFileSync(`${OUT}/02-questions.html`, html);
console.log('frame written: 02-questions (overview → prompts → search engines, one shot, ' + T.end + 's)');
