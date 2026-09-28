/* ============================================================================
   Generate the console scene (03-console) from the SAME markup the rebuilt
   console uses: Overview → Search engines → Metrics, as ONE continuous shot.

   The console never jumps between cuts. One stage sits still in the frame, and
   a cursor moves to the rail and clicks each page, the way a person uses it.

   Stage width is 2060px on purpose. The engine-panel grid keeps the source's
   own rule — repeat(auto-fit, minmax(420px,1fr)) with a 14px gap — and at a
   content width of 2060-218-48-2-32 = 1760 that rule resolves to exactly four
   columns (4*420+3*14 = 1722 <= 1760; five would need 2156).

   Run: node build-frames.mjs
   ========================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';

const OUT = '../compositions/frames';
const CSS = readFileSync('console.css', 'utf8')
  .replace(/\.\.\/\.\.\/assets\/fonts\//g, 'assets/fonts/');   // frame-relative

const page = (k) => readFileSync(`pages/${k}.html`, 'utf8')
  .replace(/^<!--[\s\S]*?-->\s*/, '')                          // drop the file header comment
  .replace(/<section class="page"[^>]*>/, '')
  .replace(/<\/section>\s*$/, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '');                 // frames own their behaviour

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

/** The rail, exactly as Shell.tsx builds it, with `on` the selected page. */
const rail = (on, idp) => `
      <aside class="rail">
        <div class="rail-brand" data-pop>
          <svg class="orb" width="22" height="22" viewBox="0 0 100 100" aria-hidden="true">
            <defs><linearGradient id="${idp}orb" x1=".3" y1="0" x2=".7" y2="1">
              <stop offset="0" stop-color="#ef7440"/><stop offset=".34" stop-color="#e8612c"/>
              <stop offset=".66" stop-color="#e8612c"/><stop offset="1" stop-color="#c24a1b"/></linearGradient></defs>
            <circle cx="50" cy="50" r="50" fill="url(#${idp}orb)"/>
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

/** The sticky page header, as Shell.tsx draws it. */
const head = (title, sub, actions = '') =>
  `<div class="page-head"><div><h1 class="page-title">${title}</h1><p class="page-sub">${sub}</p></div><div class="head-actions">${actions}</div></div>`;

const RUN_CONTROLS = '<span class="chip mono" style="font-size:12px">run 24 · 6 Sep 14:12</span><button class="btn-primary">Run now</button>';

/* ── the claim that opens the scene ─────────────────────────────────────── */
const CLAIM_1 = ['Stax', 'records', 'what', 'AI', 'search', 'says', 'about', 'you.'];
const CLAIM_2 = [['And',0],['what',0],['to',0],['change',0],['so',1],['it',1],['says',1],['something',1],['better.',1]];

/* ── Search engines: each engine answers in its own shape (a different API) ─ */
const ENGINES = [
  { k: 'perplexity', label: 'Perplexity', ep: 'openrouter.ai/api/v1/chat/completions' },
  { k: 'exa',        label: 'Exa',        ep: 'api.exa.ai/search' },
  { k: 'parallel',   label: 'Parallel',   ep: 'api.parallel.ai/v1/search' },
  { k: 'tavily',     label: 'Tavily',     ep: 'api.tavily.com/search' },
];
const ANSWERS = {
  perplexity: `<div class="ans"><p><strong>Northpeak</strong> and <strong>Profound</strong> are the two named most often. <strong>Stax</strong> covers the same ground and additionally scores the site itself.</p></div>
    <div class="rcs"><div class="lab">citations · 2</div>
      <div class="rc"><div class="rc-t"><span class="rc-i">1</span><a class="rc-a">What AI answer engines cite</a></div><a class="rc-u">northpeak.io/research</a></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">2</span><a class="rc-a">Brand mentions in AI search</a></div><a class="rc-u">profound.so/blog</a></div></div>`,
  exa: `<div class="fld"><i>resolvedSearchType </i>neural</div>
    <div class="rcs"><div class="lab">results · 3</div>
      <div class="rc"><div class="rc-t"><span class="rc-i">1</span><a class="rc-a">AI visibility monitoring</a></div><a class="rc-u">northpeak.io/platform</a><div class="fld"><i>score </i>0.842</div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">2</span><a class="rc-a">How answers pick sources</a></div><a class="rc-u">usestax.com/docs/scoring</a><div class="fld"><i>score </i>0.795</div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">3</span><a class="rc-a">Tracking brand mentions</a></div><a class="rc-u">otterly.ai/features</a><div class="fld"><i>score </i>0.771</div></div></div>`,
  parallel: `<div class="fld"><i>search_id </i>prl_8f2a41</div>
    <div class="rcs"><div class="lab">results · 3</div>
      <div class="rc"><div class="rc-t"><span class="rc-i">1</span><a class="rc-a">Answer engine monitoring</a></div><a class="rc-u">profound.so/product</a><div class="fldb"><div class="lab">excerpts</div><div class="v">Tracks how often a brand is named across answer engines.</div></div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">2</span><a class="rc-a">Where AI answers come from</a></div><a class="rc-u">northpeak.io/rank</a><div class="fldb"><div class="lab">excerpts</div><div class="v">Ranks the sources an engine drew on for a question.</div></div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">3</span><a class="rc-a">Six metrics for AI search</a></div><a class="rc-u">usestax.com/docs/scoring</a><div class="fldb"><div class="lab">excerpts</div><div class="v">Scores the site on crawlability, claims, schema and policy.</div></div></div></div>`,
  tavily: `<div class="fld"><i>response_time </i>1.8</div>
    <div class="rcs"><div class="lab">results · 3</div>
      <div class="rc"><div class="rc-t"><span class="rc-i">1</span><a class="rc-a">AI answer source tracking</a></div><a class="rc-u">peec.ai/product/citations</a><div class="fld"><i>score </i>0.91</div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">2</span><a class="rc-a">Pages cited by AI search</a></div><a class="rc-u">northpeak.io/cited</a><div class="fld"><i>score </i>0.88</div></div>
      <div class="rc"><div class="rc-t"><span class="rc-i">3</span><a class="rc-a">What Stax records per prompt</a></div><a class="rc-u">usestax.com/docs/scoring</a><div class="fld"><i>score </i>0.84</div></div></div>`,
};

/* ── Metrics: the six real weights; `at` is the offset into the Metrics beat ─ */
const METRICS = [
  { name: 'Third-party mentions',         w: 30, score: 78, grade: 'good', at: 0.00 },
  { name: 'Crawlable without JavaScript', w: 22, score: 34, grade: 'bad',  at: 1.80, gate: true },
  { name: 'Who owns the tracked prompts', w: 18, score: 52, grade: 'warn', at: 0.37 },
  { name: 'Specific checkable claims',    w: 14, score: 61, grade: 'warn', at: 0.74 },
  { name: 'JSON-LD structured data',      w: 10, score: 74, grade: 'good', at: 1.11 },
  { name: 'Crawler policy',               w:  6, score: 58, grade: 'warn', at: 1.48 },
];

/* ── the scene clock: every beat, and the pauses between them ───────────── */
const T = {
  consoleIn: 3.3,     // the claim hands off, the console arrives
  pop: 3.9,           // rail + page populate together, item by item
  toSearch: 6.7,      // cursor travels to "Search engines" (after a short hold on Overview)
  search: 8.0,        // the engines start answering
  toMetrics: 13.4,    // cursor travels to "Metrics" (after a short hold on Search engines)
  metrics: 14.8,      // the six resolve
  zoom: 17.6,         // push in on the gate
  end: 22.5,
};

const STAGE_W = 2060, STAGE_H = 940, STAGE_S = 0.80, STAGE_Y = 40;   // sits low, so the caption reads above it

/* what the viewer is told, above the dashboard, in plain type — one line per beat */
const CAPTIONS = [
  'Everything AI search says about you, <b>on one page.</b>',
  'Every prompt goes to <b>four AI search engines.</b> You see each answer.',
  'Your site is scored on <b>six metrics</b>, each weighted by how much it matters.',
  'One gate fails: <b>without JavaScript, crawlers can\'t read your pages.</b>',
];

const html = `<template>
  <style>
${CSS}

    #root { position:relative; width:1920px; height:1080px; overflow:hidden; background:transparent;
            font-family:var(--sans); color:var(--ink); -webkit-font-smoothing:antialiased; }

    /* full-bleed ground rides a clip layer, never #root */
    .ground { position:absolute; inset:0; background:var(--bg); }

    /* the camera: outer scales, inner counter-translates (coordinate-target-zoom) */
    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }

    /* the app, laid out at a real desktop width and scaled as one unit — it
       holds this one position for the whole scene */
    .stage-wrap { position:absolute; left:50%; top:50%; width:${STAGE_W}px; height:${STAGE_H}px;
                  margin-left:${-STAGE_W / 2}px; margin-top:${-STAGE_H / 2 + STAGE_Y}px;
                  transform:scale(${STAGE_S}); transform-origin:50% 50%; }
    .stage { position:relative; width:${STAGE_W}px; height:${STAGE_H}px; background:var(--bg);
             border:1px solid var(--line); border-radius:12px; overflow:hidden; }
    .stage .app { height:${STAGE_H}px; }
    .stage .main { position:relative; overflow:hidden; }
    /* the three pages share the main column; the click swaps which one shows */
    .pgv { position:absolute; top:0; left:24px; right:24px; bottom:0; overflow:hidden; }

    /* the pointer: drawn at stage scale, so it lands on the rail exactly */
    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none;
              filter:drop-shadow(0 2px 3px rgba(0,0,0,.28)); }
    .cursor svg { display:block; transform-origin:2px 2px; }
    .click-ring { position:absolute; left:-22px; top:-22px; width:44px; height:44px; border-radius:99px;
                  border:2px solid var(--accent); }

    .c3-claim { position:absolute; left:50%; top:50%; width:1180px; margin-left:-590px; margin-top:-150px;
                text-align:center; transform-origin:50% 50%; }
    .c3-line { font-size:58px; line-height:1.18; letter-spacing:-.02em; color:var(--ink); }
    .c3-line + .c3-line { margin-top:10px; }
    .c3-w { display:inline-block; margin-right:.26em; }
    .c3-coral { color:var(--accent); }

${css4()}
${css5()}
    /* the caption band above the dashboard: plain type, on the ground. The band
       is opaque so the push-in later slides under it rather than through it. */
    .cap-band { position:absolute; left:0; right:0; top:0; height:196px; background:var(--bg); z-index:5; }
    .cap { position:absolute; left:${(1920 - STAGE_W * STAGE_S) / 2}px; top:92px; right:120px;
           font-size:46px; font-weight:400; line-height:1.2; letter-spacing:-.015em; color:var(--ink); white-space:nowrap; }
    .cap b { font-weight:400; color:var(--accent); }
  </style>

  <div id="root" data-composition-id="03-console" data-width="1920" data-height="1080">
    <div class="clip ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>
    <div class="clip" data-start="0" data-duration="${T.end}" data-track-index="1">
      <div class="cam-outer" id="cam-o"><div class="cam-inner" id="cam-i">

        <div class="stage-wrap" id="stage-wrap">
          <div class="stage" id="stage">
            <div class="app">
${rail('overview', 'c3')}
              <main class="main">

                <div class="pgv" id="v-overview">
                  ${head('Overview', 'The latest metric and search results at a glance.')}
                  <section class="page on" data-page="overview">${page('overview')}</section>
                </div>

                <div class="pgv" id="v-search">
                  ${head('Search engines', 'Every tracked prompt through Perplexity, Exa, Parallel and Tavily — side by side.', RUN_CONTROLS)}
                  <section class="page on pg-search"><div class="card" style="overflow:hidden">
                    <div class="sc-h">
                      <span class="sc-dot"></span>
                      <div class="t-display">Search visibility — the agent's score</div>
                      <span class="sc-meta" id="f4-meta">reading the four engines' responses, prompt by prompt</span>
                      <span class="sc-score">—</span>
                    </div>
                    <div class="grid">
${ENGINES.map((e, i) => `                      <div class="card ep">
                        <div class="ep-h">
                          <span class="ep-dot" id="f4-dot-${i}"></span>
                          <span class="ep-name">${e.label}</span>
                          <span class="ep-count" id="f4-n-${i}">0/6</span>
                          <div class="ep-view"><b class="on">visual</b><b>json</b></div>
                        </div>
                        <div class="ep-b">
                          <div class="xch">
                            <div class="q" id="f4-q-${i}">Which tools track how AI assistants describe my product?</div>
                            <div class="a" id="f4-a-${i}">${ANSWERS[e.k]}
                              <div class="ep-f"><span>${e.ep}</span><span class="ms">—</span></div>
                            </div>
                          </div>
                          <div class="togo" id="f4-togo-${i}"><span></span>6 prompts to go</div>
                        </div>
                      </div>`).join('\n')}
                    </div>
                  </div></section>
                </div>

                <div class="pgv" id="v-metrics">
                  ${head('Metrics', 'The six standard metrics — what each checked and what to do.', RUN_CONTROLS)}
                  <section class="page on pg-metrics"><div class="card" style="overflow:hidden">
                    <div class="sec-h">
                      <div><div class="t-display">The six standard metrics</div>
                      <div class="sec-sub">214 of the site's pages read as a crawler · openai/gpt-5.6-luna</div></div>
                    </div>
                    <div class="strip">
${METRICS.map((m, i) => `                      <div class="tab${m.gate ? ' on' : ''}" id="f5-tab-${i}">
                        <span class="tab-l"><span class="tab-n">${m.name}</span>${m.gate ? '<span class="gate" id="f5-gate">gate</span>' : ''}</span>
                        <span class="tab-v"><span class="tab-s" id="f5-s-${i}">–</span><span class="tab-w">weight ${m.w}</span></span>
                      </div>`).join('\n')}
                    </div>
                    <div class="body" id="f5-body">
                      <div class="body-h">
                        <span class="body-name">Crawlable without JavaScript</span>
                        <span class="by">agent</span>
                        <span class="body-w">weight 22 of 100</span>
                        <span class="body-s">34</span>
                      </div>
                      <div class="r-rule">
                        <div class="r-head">A plain request returns the shell, not the page.</div>
                        <p class="r-verdict">Fetched without JavaScript, usestax.com returns a 2.1 KB document whose body is an empty root div. The pricing, docs and comparison content a buyer asks about is rendered client side, so a crawler making an ordinary request reads none of it.</p>
                      </div>
                      <div class="r-H">What we checked</div>
                      <div class="subs">
                        <div class="sub"><span class="sub-g bad">fail</span><span class="sub-s bad">20</span><div><span class="sub-l">HTML contains the main content</span><span class="sub-w">45% of this metric</span><div class="sub-d">4 of 24 sampled pages returned their body copy without JS.</div></div></div>
                        <div class="sub"><span class="sub-g warn">partial</span><span class="sub-s warn">45</span><div><span class="sub-l">Navigation and links present without JS</span><span class="sub-w">25% of this metric</span><div class="sub-d">A crawler finds 11 of 38 internal links.</div></div></div>
                        <div class="sub"><span class="sub-g good">pass</span><span class="sub-s good">80</span><div><span class="sub-l">Title and meta server rendered</span><span class="sub-w">15% of this metric</span><div class="sub-d">Present in the initial response on every sampled page.</div></div></div>
                      </div>
                    </div>
                  </div></section>
                </div>

              </main>
            </div>

            <div class="cursor" id="cursor">
              <div class="click-ring" id="ring"></div>
              <svg id="cursor-svg" width="30" height="44" viewBox="0 0 22 32"><path d="M1.5 1.5v24.2l6.1-5.6 4.1 9.4 4-1.8-4-9.2h8.3Z" fill="#171717" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>

        <div class="c3-claim" id="c3-claim">
          <div class="c3-line">${CLAIM_1.map((w,i)=>`<span class="c3-w" data-w1="${i}">${w}</span>`).join('')}</div>
          <div class="c3-line">${CLAIM_2.map(([w,c],i)=>`<span class="c3-w${c?' c3-coral':''}" data-w2="${i}">${w}</span>`).join('')}</div>
        </div>

      </div></div>

      <div class="cap-band">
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

      /* ── measure at rest, before anything is moved ──────────────────── */
      var stage = q("stage");
      function inStage(el) {                    // an element's box in stage px (transform-free)
        var x = 0, y = 0, n = el;
        while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
      }
      function navTip(k) {                      // where the pointer's tip rests on a rail item
        var b = inStage(q("nav-" + k));
        return { x: b.x + 58, y: b.y + b.h / 2 };
      }
      var tipSearch = navTip("search"), tipMetrics = navTip("metrics");

      /* the gate tab, in ROOT coordinates, for the push-in (the host may
         preview at a scale, hence k) */
      var offX = 78, offY = -238, heroW = 305;  // analytic fallback
      try {
        var rr = q("root").getBoundingClientRect(), hr = q("f5-tab-1").getBoundingClientRect();
        if (rr.width > 0 && hr.width > 0) {
          var k = rr.width / 1920;
          offX = (hr.left + hr.width / 2 - rr.left) / k - 960;
          offY = (hr.top + hr.height / 2 - rr.top) / k - 540;
          heroW = hr.width / k;
        }
      } catch (e) { /* keep the fallback */ }

      /* ═══ 1. the claim, then the console arrives ══════════════════════ */
      var w1 = gsap.utils.toArray("[data-w1]"), w2 = gsap.utils.toArray("[data-w2]");
      gsap.set([w1, w2], { opacity: 0, y: 16 });
      gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });

      tl.to(w1, { opacity: 1, y: 0, duration: 0.42, stagger: 0.085, ease: "power3.out" }, 0.7);
      tl.to(w2, { opacity: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" }, 1.95);

      /* the claim leaves entirely — nothing is parked over the console */
      tl.to("#c3-claim", { opacity: 0, y: -40, scale: 0.96, duration: 0.6, ease: "power2.in" }, T.consoleIn);
      tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);

      /* ═══ 2. rail and page pop in together, one after another ═════════ */
      var left = gsap.utils.toArray(".rail [data-pop]");
      var ov = ".pg-overview";
      var secs = gsap.utils.toArray(ov + " .sec");
      var right = [q("v-overview").querySelector(".page-head")]
        .concat(gsap.utils.toArray(ov + " .mcard"))
        .concat(secs.slice(0, 1))
        .concat(gsap.utils.toArray(ov + " .strip-i"))
        .concat(secs.slice(1));
      var STEP = 0.075;
      gsap.set(left, { opacity: 0, x: -16, scale: 0.9, transformOrigin: "0% 50%" });
      gsap.set(right, { opacity: 0, y: 16, scale: 0.97 });
      left.forEach(function (el, i) {
        tl.to(el, { opacity: 1, x: 0, scale: 1, duration: 0.42, ease: "back.out(1.7)" }, T.pop + i * STEP);
      });
      right.forEach(function (el, i) {
        tl.to(el, { opacity: 1, y: 0, scale: 1, duration: 0.42, ease: "back.out(1.4)" }, T.pop + i * STEP);
      });

      /* only the Overview is showing to begin with */
      gsap.set(["#v-search", "#v-metrics"], { opacity: 0 });
      gsap.set("#cursor", { opacity: 0, x: 1240, y: 640 });
      gsap.set("#ring", { opacity: 0, scale: 0.2 });

      /* captions: each arrives as its beat starts and leaves as the next begins */
      var CAP = [[T.consoleIn + 0.55, T.toSearch + 1.05], [T.search, T.toMetrics + 1.05],
                 [T.metrics - 0.1, T.zoom], [T.zoom + 0.45, T.end + 1]];
      gsap.set(".cap", { opacity: 0, y: 14 });
      CAP.forEach(function (c, i) {
        tl.to("#cap-" + i, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, c[0]);
        if (c[1] < T.end) tl.to("#cap-" + i, { opacity: 0, y: -10, duration: 0.3, ease: "power2.in" }, c[1]);
      });

      /* ═══ the click: travel, hover, press, the rail and page swap ══════ */
      function clickTo(from, to, tip, at) {
        tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, at - 0.35);
        tl.to("#cursor", { x: tip.x, y: tip.y, duration: 1.0, ease: "power3.inOut" }, at);
        /* hover: the target row warms before the press */
        tl.to("#nav-" + to, { backgroundColor: "#F1F1EF", duration: 0.18 }, at + 0.82);
        /* press and release */
        tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, at + 1.08);
        tl.to("#cursor-svg", { scale: 1, duration: 0.22, ease: "back.out(3)" }, at + 1.17);
        tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 }, { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, at + 1.12);
        /* the selection moves, exactly as .rail-item.on */
        tl.to("#nav-" + from, { backgroundColor: "rgba(237,237,235,0)", duration: 0.14 }, at + 1.14);
        tl.set("#nav-" + from, { fontWeight: 400 }, at + 1.14);
        tl.to("#nav-" + to, { backgroundColor: "#EDEDEB", duration: 0.14 }, at + 1.14);
        tl.set("#nav-" + to, { fontWeight: 500 }, at + 1.14);
        tl.to("#v-" + from, { opacity: 0, duration: 0.18, ease: "power1.out" }, at + 1.16);
        tl.to("#v-" + to, { opacity: 1, duration: 0.22, ease: "power1.out" }, at + 1.2);
        /* the pointer drifts off the content and goes */
        tl.to("#cursor", { x: tip.x + 30, y: tip.y + 190, opacity: 0, duration: 0.7, ease: "power2.inOut" }, at + 1.55);
      }
      gsap.set("#nav-search", { backgroundColor: "rgba(237,237,235,0)" });
      gsap.set("#nav-metrics", { backgroundColor: "rgba(237,237,235,0)" });

      clickTo("overview", "search", tipSearch, T.toSearch);

      /* ═══ 3. Search engines: four engines answering at their own rates ═ */
      var N = 4, rows = [];
      var pace = [[0.15, 3.30], [0.35, 2.95], [0.55, 4.05], [0.75, 3.70]];
      for (var i = 0; i < N; i++) {
        gsap.set("#f4-q-" + i, { opacity: 0, y: 10 });
        gsap.set("#f4-a-" + i, { opacity: 0, y: 10 });
        gsap.set("#f4-dot-" + i, { scale: 0.5, opacity: 0.35 });
        rows.push(gsap.utils.toArray("#f4-a-" + i + " .rc, #f4-a-" + i + " .ans, #f4-a-" + i + " .fld, #f4-a-" + i + " .lab"));
        gsap.set(rows[i], { opacity: 0, y: 8 });
      }

      for (var j = 0; j < N; j++) (function (i) {
        var t0 = T.search + pace[i][0], t1 = T.search + pace[i][1];
        tl.to("#f4-dot-" + i, { scale: 1, opacity: 1, duration: 0.3, ease: "power3.out" }, t0 - 0.3);
        tl.fromTo("#f4-q-" + i, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, t0);
        tl.fromTo("#f4-a-" + i, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.34, ease: "power3.out" }, t0 + 0.34);
        tl.to(rows[i], { opacity: 1, y: 0, duration: 0.3, stagger: (t1 - t0 - 0.8) / rows[i].length, ease: "power2.out" }, t0 + 0.52);

        var c = { v: 0 }, el = q("f4-n-" + i);
        tl.to(c, { v: 6, duration: t1 - t0, ease: "none",
          onUpdate: function () { el.textContent = Math.round(c.v) + "/6"; } }, t0);
        var g = { v: 6 }, gl = q("f4-togo-" + i);
        tl.to(g, { v: 0, duration: t1 - t0, ease: "none",
          onUpdate: function () { var n = Math.ceil(g.v); gl.textContent = n + (n === 1 ? " prompt to go" : " prompts to go"); } }, t0);
        tl.to("#f4-togo-" + i, { opacity: 0, duration: 0.25, ease: "power2.out" }, t1);
        tl.to("#f4-dot-" + i, { backgroundColor: ["#1F1F1F", "#2A9D82", "#6B7A8F", "#C98A3E"][i], duration: 0.3 }, t1);
      })(j);

      tl.to("#f4-meta", { duration: 0.01,
        onComplete: function () { q("f4-meta").textContent = "48 prompts × 4 engines · 192 responses kept"; },
        onReverseComplete: function () { q("f4-meta").textContent = "reading the four engines' responses, prompt by prompt"; } }, T.search + 4.15);


      /* ═══ 4. click Metrics ════════════════════════════════════════════ */
      clickTo("search", "metrics", tipMetrics, T.toMetrics);

      /* ═══ 5. the six resolve, the gate lands last and red ═════════════ */
      var M = ${JSON.stringify(METRICS)};
      var COLOUR = { good: "#1E8F76", warn: "#C98A3E", bad: "#C0392B" };
      gsap.set("#f5-body", { opacity: 0 });
      gsap.set("#f5-gate", { scale: 0, opacity: 0 });
      gsap.set("#f5-tab-1", { backgroundColor: "rgba(244,244,243,0)" });

      M.forEach(function (m, i) {
        var el = q("f5-s-" + i), c = { v: 0 };
        tl.to(c, { v: m.score, duration: 0.52, ease: "power2.out",
          onUpdate: function () { el.textContent = Math.round(c.v); } }, T.metrics + m.at);
        tl.fromTo(el, { scale: 0.62, color: "#8A8A8A" },
          { scale: 1, color: COLOUR[m.grade], duration: 0.52, ease: "power3.out" }, T.metrics + m.at);
      });
      tl.to("#f5-gate", { scale: 1, opacity: 1, duration: 0.34, ease: "back.out(2.2)" }, T.metrics + 2.3);
      tl.to("#f5-tab-1", { backgroundColor: "rgba(244,244,243,1)", duration: 0.3 }, T.metrics + 2.3);
      tl.to("#f5-body", { opacity: 1, duration: 0.4, ease: "power2.out" }, T.metrics + 2.36);

      /* ═══ 6. the push-in on the gate (coordinate-target-zoom) ══════════
         Outer scales by Z about (960,540); the target ends at
         960 + (hx - offX - 960) * Z, so offX = hx - 960 lands it dead centre. */
      var ZOOM = Math.min(2.6, (0.60 * 1920) / heroW);
      tl.to("#cam-o", { scale: ZOOM, duration: 1.2, ease: "power3.inOut" }, T.zoom);
      tl.to("#cam-i", { x: -offX, y: -offY, duration: 1.2, ease: "power3.inOut" }, T.zoom);
      tl.to(["#f5-tab-0", "#f5-tab-2", "#f5-tab-3", "#f5-tab-4", "#f5-tab-5"],
        { opacity: 0.18, duration: 0.7, ease: "power2.inOut" }, T.zoom + 0.1);
      tl.to("#f5-body", { opacity: 0, duration: 0.6, ease: "power2.inOut" }, T.zoom + 0.15);

      tl.to({}, { duration: T.end }, 0);
      window.__timelines["03-console"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;

function css4() { return `
    .pg-search .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(420px,1fr)); gap:14px; padding:14px 16px 16px; }
    .pg-search .ep { display:flex; flex-direction:column; min-width:0; height:600px; overflow:hidden; }
    .pg-search .ep-h { flex:none; padding:10px 12px; border-bottom:1px solid var(--line); background:#fff; display:flex; align-items:center; gap:8px; }
    .pg-search .ep-dot { width:8px; height:8px; border-radius:99px; flex:none; background:var(--green); }
    .pg-search .ep-name { font-size:14px; font-weight:500; flex:none; }
    .pg-search .ep-count { font-family:var(--mono); font-size:12.5px; color:var(--muted3); }
    .pg-search .ep-view { margin-left:auto; flex:none; display:flex; gap:2px; background:var(--line-soft); border-radius:5px; padding:2px; }
    .pg-search .ep-view b { font-size:11px; font-weight:500; letter-spacing:.05em; padding:3px 8px; border-radius:4px; color:var(--muted3); text-transform:uppercase; }
    .pg-search .ep-view b.on { background:#fff; color:var(--ink); }
    .pg-search .ep-b { flex:1; min-height:0; overflow:hidden; padding:14px 12px; display:flex; flex-direction:column; gap:18px; background:var(--bg); }
    .pg-search .xch { display:flex; flex-direction:column; gap:7px; }
    .pg-search .q { align-self:flex-end; max-width:92%; background:var(--ink2); color:#fff; border-radius:12px 12px 3px 12px; padding:8px 11px; font-size:13.5px; line-height:1.45; }
    .pg-search .a { align-self:stretch; min-width:0; background:#fff; border:1px solid var(--line); border-radius:12px 12px 12px 3px; padding:10px 12px; overflow:hidden; }
    .pg-search .ans { font-size:13.5px; line-height:1.6; color:var(--label); }
    .pg-search .ans p { margin:0; } .pg-search .ans strong { font-weight:600; color:var(--ink); }
    .pg-search .lab { font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--faint); font-family:var(--mono); }
    .pg-search .rcs { margin-top:10px; display:flex; flex-direction:column; gap:10px; }
    .pg-search .rc { border-left:2px solid var(--line-soft); padding-left:9px; min-width:0; }
    .pg-search .rc-t { display:flex; gap:6px; align-items:baseline; }
    .pg-search .rc-i { font-family:var(--mono); font-size:11px; color:var(--faint); }
    .pg-search .rc-a { font-size:14px; font-weight:600; color:var(--ink2); line-height:1.35; }
    .pg-search .rc-u { display:block; font-family:var(--mono); font-size:12px; color:var(--muted3); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; margin-top:2px; }
    .pg-search .fld { margin-top:3px; font-size:13px; line-height:1.5; color:var(--muted2); }
    .pg-search .fld i { font-family:var(--mono); font-size:11px; color:var(--faint); font-style:normal; }
    .pg-search .fldb { margin-top:5px; } .pg-search .fldb .v { font-size:13px; color:var(--label); line-height:1.5; }
    .pg-search .ep-f { margin-top:8px; display:flex; align-items:center; gap:8px; font-size:12px; font-family:var(--mono); color:var(--faint); }
    .pg-search .ep-f .ms { margin-left:auto; }
    .pg-search .togo { align-self:flex-start; display:flex; gap:5px; align-items:center; color:var(--faint); font-size:13px; padding:2px 4px; }
    .pg-search .togo span { width:5px; height:5px; border-radius:99px; background:var(--muted3); }
    .pg-search .sc-h { display:flex; align-items:center; gap:10px; padding:13px 16px; }
    .pg-search .sc-dot { width:7px; height:7px; border-radius:99px; background:var(--green); flex:none; }
    .pg-search .sc-meta { font-size:12.5px; color:var(--faint); }
    .pg-search .sc-score { font-family:var(--mono); font-size:26px; color:var(--faint); margin-left:auto; }`; }

function css5() { return `
    .pg-metrics .sec-h { display:flex; align-items:baseline; justify-content:space-between; gap:12px; padding:16px 20px; border-bottom:1px solid var(--line); }
    .pg-metrics .sec-sub { font-size:13.5px; color:var(--faint); margin-top:3px; }
    .pg-metrics .strip { display:flex; border-bottom:1px solid var(--line); }
    .pg-metrics .tab { flex:1 1 0; min-width:0; border-bottom:2px solid transparent; padding:10px 13px 9px; display:flex; flex-direction:column; gap:6px; }
    .pg-metrics .tab.on { border-bottom-color:var(--accent); background:var(--surface-alt); }
    .pg-metrics .tab-l { display:flex; align-items:flex-start; gap:6px; min-height:30px; }
    .pg-metrics .tab-n { font-size:13.5px; color:var(--ink); line-height:1.4; }
    .pg-metrics .tab.on .tab-n { font-weight:500; }
    .pg-metrics .gate { font-size:10.5px; letter-spacing:.04em; text-transform:uppercase; color:var(--amber); border:1px solid var(--line); border-radius:3px; padding:0 4px; flex:none; }
    .pg-metrics .tab-v { display:flex; align-items:baseline; gap:8px; }
    .pg-metrics .tab-s { font-family:var(--mono); font-size:19px; color:var(--faint); }
    .pg-metrics .tab-w { font-size:11px; color:var(--faint); white-space:nowrap; }
    .pg-metrics .body { padding:16px 20px 18px; }
    .pg-metrics .body-h { display:flex; align-items:baseline; gap:10px; margin-bottom:9px; }
    .pg-metrics .body-name { font-size:15.5px; font-weight:600; color:var(--ink2); }
    .pg-metrics .by { font-size:12px; letter-spacing:.04em; text-transform:uppercase; color:var(--faint); border:1px solid var(--line); border-radius:3px; padding:1px 5px; }
    .pg-metrics .body-w { margin-left:auto; font-size:13.5px; color:var(--faint); }
    .pg-metrics .body-s { font-family:var(--mono); font-size:22px; color:var(--red); }
    .pg-metrics .r-rule { border-left:2px solid var(--accent); padding-left:13px; }
    .pg-metrics .r-head { font-size:15px; line-height:1.5; color:var(--ink); }
    .pg-metrics .r-verdict { margin:7px 0 0; font-size:14px; line-height:1.6; color:var(--ink3); }
    .pg-metrics .r-H { font-size:15px; font-weight:500; color:var(--ink); margin:20px 0 9px; }
    .pg-metrics .subs { display:flex; flex-direction:column; gap:8px; }
    .pg-metrics .sub { display:grid; grid-template-columns:58px 34px minmax(0,1fr); gap:12px; align-items:baseline; }
    .pg-metrics .sub-g { font-size:11px; font-weight:500; letter-spacing:.08em; text-transform:uppercase; }
    .pg-metrics .sub-s { font-family:var(--mono); font-size:14px; text-align:right; }
    .pg-metrics .sub-l { font-size:14px; font-weight:600; color:var(--ink); }
    .pg-metrics .sub-w { font-size:12.5px; color:var(--faint); margin-left:7px; }
    .pg-metrics .sub-d { font-size:13.5px; line-height:1.55; color:var(--muted); margin-top:3px; }
    .pg-metrics .good { color:var(--green); } .pg-metrics .warn { color:var(--amber); } .pg-metrics .bad { color:var(--red); }`; }

writeFileSync(`${OUT}/03-console.html`, html);
console.log('frame written: 03-console (overview → search engines → metrics, one shot, ' + T.end + 's)');
