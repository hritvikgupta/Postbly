/* ============================================================================
   Redline — violations to policy.

   One behaviour, walked across the gap between the two pages:
     Violations  — the rule it broke, fourteen times
     the row     — the conversation it happened in
     Policies    — the rule that runs inside the agent so it cannot happen again

   Built from the shared replica pages (../../../console/pages/*.html), assembled
   here rather than hand-copied. The camera is this file's own: a push-in that is
   CLAMPED to the console, so a zoom can never pan past the stage edge into the
   page behind it — the failure that cropped the rails and left half the frame
   white last time.

   Run: npm run scene
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHARED = resolve(HERE, '..', '..', '..', 'console');
const OUT = resolve(HERE, '..', 'compositions', 'frames');
mkdirSync(OUT, { recursive: true });

const { mainRail, agentRail, crumbs } = await import(resolve(SHARED, 'rails.mjs'));

/** Fonts are staged in this project, so the render never reaches the network. */
const CSS = readFileSync(resolve(SHARED, 'console.css'), 'utf8')
  .replace(/\.\.\/\.\.\/assets\/fonts\//g, 'assets/fonts/')
  .replace(/\.\.\/assets\/fonts\//g, 'assets/fonts/');

/** One replica page, unwrapped — its <section> becomes a stacked view. */
const page = (k) => readFileSync(resolve(SHARED, 'pages', `${k}.html`), 'utf8')
  .replace(/^<!--[\s\S]*?-->\s*/, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '');

/** Replace exactly one occurrence, or fail — a silent miss animates nothing. */
function once(src, from, to) {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one "${String(from).slice(0, 70)}", found ${n}`);
  return src.replace(from, to);
}

/* ── the stage ─────────────────────────────────────────────────────────── */

/*
 * The console sits WHOLE in the frame, a little under full size, with the
 * caption above it — the shape proved on the Stax videos. The viewer sees the
 * whole app for most of the film; a zoom is an occasional push onto one thing
 * and then back out, never the resting state.
 */
const STAGE_W = 1520, STAGE_H = 860;
const BAND_H = 128;
const S = 0.93;
const STAGE_X = Math.round((1920 - STAGE_W * S) / 2);
const STAGE_Y = 138;

const CURSOR_MARKUP = `
  <div class="cursor" id="cursor">
    <svg id="cursor-svg" width="30" height="44" viewBox="0 0 30 44" fill="none">
      <path d="M3 2 L3 31 L10.5 24 L15.5 35.5 L20.5 33.5 L15.5 22.5 L25 22 Z"
            fill="#fff" stroke="#16161a" stroke-width="2.1" stroke-linejoin="round"/>
    </svg>
    <div class="ring" id="ring"></div>
  </div>`;

/** Each page, stacked and switched by opacity — never by a cut. */
const view = (k) => `<div class="view" id="v-${k}">${page(k)}</div>`;

const stage = `
  <div class="stage" id="stage">
    ${CURSOR_MARKUP}
    <div class="app">
      ${mainRail('violations')}
      ${agentRail('violations')}
      <main class="main">
        <div class="crumbs" id="crumbs">${crumbs('violations')}</div>
        <div class="views">
          ${view('violations')}
          ${view('violation-detail')}
          ${view('policies')}
        </div>
      </main>
    </div>
  </div>`;



const html = `<template>
  <style>
@font-face{font-family:'Google Sans Flex';font-style:normal;font-weight:300 800;font-display:block;src:url(assets/fonts/GoogleSansFlex-400.ttf) format('truetype');}
@font-face{font-family:'Google Sans Flex';font-style:normal;font-weight:600;font-display:block;src:url(assets/fonts/GoogleSansFlex-600.ttf) format('truetype');}

${CSS}

    #root {
      position:relative; width:1920px; height:1080px; overflow:hidden; background:#f2f1f0;
      font-family:"Google Sans Flex","Helvetica Neue",Arial,sans-serif; -webkit-font-smoothing:antialiased;
    }
    .ground { position:absolute; inset:0; background:#f2f1f0; }

    /* the camera: outer scales about the frame centre, inner counter-translates */
    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }

    .stage-wrap {
      position:absolute; left:${STAGE_X}px; top:${STAGE_Y}px;
      width:${STAGE_W}px; height:${STAGE_H}px; transform-origin:50% 0%;
      border-radius:10px; overflow:hidden; background:#fff;
      box-shadow:0 18px 60px rgba(22,22,26,.13), 0 2px 8px rgba(22,22,26,.07);
    }
    /* positioned, so it is the offsetParent the cursor and every click target
       are measured against — without this the offset walk runs straight past
       the stage and every click lands somewhere random */
    .stage { position:relative; width:${STAGE_W}px; height:${STAGE_H}px; overflow:hidden; background:var(--paper); }
    .stage .app { height:${STAGE_H}px; }
    .views { position:relative; flex:1; min-height:0; }
    .view { position:absolute; inset:0; overflow:hidden; }
    .view .page { height:100%; overflow:hidden; }

    /* the rows the story is not about go quiet — context, not blacked out */
    .scene-dim { opacity:.32 !important; filter:blur(1.6px); }

    /* the caption band: opaque, so the console can never slide under it unseen */
    /* the caption sits just above the console, not floating in the middle of
       an empty band — a 70px gap between the line and the app read as a hole */
    .band {
      position:absolute; left:0; right:0; top:0; height:${BAND_H}px; background:#f2f1f0; z-index:15;
    }
    .cap {
      font-size:38px; font-weight:400; letter-spacing:-.015em; color:#16161a; text-align:center;
      position:absolute; left:120px; right:120px; bottom:26px;
    }
    .cap b { font-weight:400; color:#ef4e68; }

    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:40; pointer-events:none; }
    .cursor svg { display:block; transform-origin:2px 2px; filter:drop-shadow(0 2px 5px rgba(0,0,0,.24)); }
    .ring {
      position:absolute; left:-17px; top:-17px; width:52px; height:52px; border-radius:99px;
      border:2.5px solid #ef4e68; opacity:0;
    }
  </style>

  <div id="root" data-composition-id="02-console" data-width="1920" data-height="1080">
    <div class="clip ground" data-start="0" data-duration="28.5" data-track-index="0"></div>

    <div class="clip" id="cam-o" style="position:absolute;inset:0" data-start="0" data-duration="28.5" data-track-index="1">
      <div class="cam-inner" id="cam-i">
        <div class="stage-wrap" id="stage-wrap">
          ${stage}
        </div>
      </div>
    </div>

    <div class="band" id="band">
      <div class="cap" id="cap-0">Every rule it broke anyway — <b>and how often</b>.</div>
      <div class="cap" id="cap-1">One of them. <b>Fourteen times today.</b></div>
      <div class="cap" id="cap-2">Open it, and you are in the conversation <b>where it happened</b>.</div>
      <div class="cap" id="cap-3">A policy is the same rule — <b>enforced inside the run</b>.</div>
      <div class="cap" id="cap-4">Some are numbers. <b>Some are meaning.</b></div>
    </div>
  </div>

  <script>
  (function () {
    window.__timelines = window.__timelines || {};
    var tl = gsap.timeline({ paused: true });
    var q = function (i) { return document.getElementById(i); };

    /* Every beat time in one place — the whole scene retimes from here. */
    var T = { arrive:0.3, dim:4.6, leanRow:6.0, click1:8.3,
              detail:9.5, zoomChat:11.6, scroll:12.6,
              leanTab:16.8, click2:17.9, zoomPol:19.4, dimPol:21.2,
              clickCtx:25.0, dimCtx:27.0, end:28.5 };

    var S = ${S}, BAND = ${BAND_H};
    /* the frame below the caption band — everything is centred in THIS, not in 1080 */
    var FY = BAND + (1080 - BAND) / 2;

    function inRoot(el) {
      var rr = q('root').getBoundingClientRect(), b = el.getBoundingClientRect();
      var k = rr.width / 1920 || 1;
      return { x:(b.left - rr.left)/k, y:(b.top - rr.top)/k, w:b.width/k, h:b.height/k };
    }
    /* stage-local pixels — the space the cursor itself lives in */
    function inStage(el) {
      var x = 0, y = 0, n = el, stage = q('stage');
      while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
      return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
    }

    /*
     * The push-in. Outer scales, inner counter-translates the target onto frame
     * centre. No clamping and no zoom floor: the resting shot is the WHOLE
     * console, and a zoom is a deliberate move away from it and back.
     */
    function zoomTo(box, at, maxZ, dur) {
      var Z = Math.min(maxZ, (0.9 * 1920) / box.w);
      var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      var d = dur || 1.1;
      tl.to('#cam-o', { scale: Z, duration: d, ease: 'power3.inOut' }, at);
      tl.to('#cam-i', { x: 960 - cx, y: 620 / Z + 540 * (1 - 1 / Z) - cy, duration: d, ease: 'power3.inOut' }, at);
    }
    function zoomOut(at, dur) {
      var d = dur || 1.0;
      tl.to('#cam-o', { scale: 1, duration: d, ease: 'power3.inOut' }, at);
      tl.to('#cam-i', { x: 0, y: 0, duration: d, ease: 'power3.inOut' }, at);
    }
    /** The small lean toward the thing about to be clicked. Interest, not a zoom. */
    function lean(box, at) {
      zoomTo({ x: box.x - 90, y: box.y - 40, w: box.w + 620, h: box.h + 80 }, at, 1.5, 0.9);
    }

    /* ── targets, measured once, before any tween ── */
    var rowBox   = inRoot(q('story-rule'));
    var rowLabel = q('story-rule').querySelector('.records-company-name');
    var rowTip   = (function (b) { return { x: b.x + 70, y: b.y + b.h / 2 }; })(inStage(rowLabel));
    var chatBox  = inRoot(q('chat-scroll'));
    var tabBox   = inRoot(q('tab-policies'));
    var tabTipS  = inStage(q('tab-policies'));
    var tabTip   = { x: tabTipS.x + 34, y: tabTipS.y + tabTipS.h / 2 };
    /* the tabs and the table, and nothing else — pol-block carries a 272px
       min-height that is mostly empty, and framing that zooms to the whitespace */
    var polTabs  = inRoot(q('v-policies').querySelector('.pol-tabs'));
    var polTable = inRoot(q('pol-quant').querySelector('.records-shell'));
    var polBox   = { x: polTable.x, y: polTabs.y - 12,
                     w: polTable.w, h: (polTable.y + polTable.h) - polTabs.y + 24 };
    var ctxTabS  = inStage(q('pol-tab-ctx'));
    var ctxTip   = { x: ctxTabS.x + ctxTabS.w / 2, y: ctxTabS.y + ctxTabS.h / 2 };


    /* ── initial state ── */
    gsap.set(['#v-violation-detail', '#v-policies'], { opacity: 0 });
    gsap.set('#stage-wrap', { opacity: 0, scale: S * 0.94, y: 26 });
    gsap.set('.cap', { opacity: 0, y: 12 });
    gsap.set('#cursor', { opacity: 0, x: rowTip.x + 320, y: rowTip.y + 280 });
    gsap.set('#ring', { opacity: 0, scale: 0.2 });

    /* ── 1 · the whole console arrives, rail item by item with the rows ── */
    tl.to('#stage-wrap', { opacity: 1, scale: S, y: 0, duration: 0.95, ease: 'power3.out' }, T.arrive);
    var railItems = gsap.utils.toArray('#stage .agent-rail .nav-item');
    gsap.set(railItems, { opacity: 0, x: -10 });
    tl.to(railItems, { opacity: 1, x: 0, duration: 0.4, stagger: 0.035, ease: 'power2.out' }, T.arrive + 0.35);
    var rows = gsap.utils.toArray('#v-violations .records-row');
    gsap.set(rows, { opacity: 0, y: 10 });
    tl.to(rows, { opacity: 1, y: 0, duration: 0.36, stagger: 0.028, ease: 'power2.out' }, T.arrive + 0.5);
    cap(0, 0.5, 4.4);

    /* the table reads in full first, THEN the eye is led to the one row */
    tl.call(function () {
      gsap.utils.toArray('#v-violations .records-row').forEach(function (r) {
        if (r.id !== 'story-rule') r.classList.add('scene-dim');
      });
    }, null, T.dim);
    cap(1, 4.55, 9.1);

    /* ── 2 · lean on the row, click, and pull straight back out ── */
    /* a push straight in on the row — lean()'s +620 pad would slide the frame
       sideways off a full-width row, which is what looked like a random shift */
    zoomTo({ x: rowBox.x, y: rowBox.y - 110, w: rowBox.w, h: rowBox.h + 220 }, T.leanRow, 1.55, 1.2);
    click(rowTip, T.click1);
    swap('violations', 'violation-detail', T.click1 + 1.12);
    tl.call(function () {
      q('crumbs').innerHTML = ${JSON.stringify(crumbs('violation-detail'))};
      gsap.utils.toArray('#v-violations .records-row').forEach(function (r) { r.classList.remove('scene-dim'); });
    }, null, T.click1 + 1.12);
    zoomOut(T.detail, 0.9);

    /* ── 3 · the violation, read wide, then one push into the conversation ── */
    cap(2, 9.1, 16.7);
    zoomTo(chatBox, T.zoomChat, 1.35, 1.2);
    tl.to('#chat-scroll', { scrollTop: 520, duration: 4.2, ease: 'none' }, T.scroll);

    /* ── 4 · lean on Policies in the rail, click, pull back out ── */
    lean(tabBox, T.leanTab);
    click(tabTip, T.click2);
    swap('violation-detail', 'policies', T.click2 + 1.12);
    tl.call(function () {
      q('crumbs').innerHTML = ${JSON.stringify(crumbs('policies'))};
      q('tab-violations').classList.remove('on');
      q('tab-policies').classList.add('on');
    }, null, T.click2 + 1.12);

    /* ── 5 · the policy block — tabs AND table in one shot, and the camera
           does not move again. Pulling wide to reach the tab and pushing back
           in is two moves for one idea; the tab is inside the shot instead. ── */
    cap(3, 18.1, 25.2);
    zoomTo(polBox, T.zoomPol, 1.7, 1.2);
    tl.call(function () {
      gsap.utils.toArray('#v-policies #pol-quant .records-row').forEach(function (r) {
        if (r.id !== 'story-row') r.classList.add('scene-dim');
      });
    }, null, T.dimPol);

    /* ── 6 · the other half: a rule about meaning. Same shot, the tab switches. ── */
    click(ctxTip, T.clickCtx);
    tl.call(function () {
      q('pol-quant').style.display = 'none';
      q('pol-ctx').style.display = 'block';
      q('pol-tab-quant').classList.remove('is-on');
      q('pol-tab-ctx').classList.add('is-on');
    }, null, T.clickCtx + 0.06);
    cap(4, 25.35, T.end);
    tl.call(function () {
      gsap.utils.toArray('#v-policies #pol-ctx .records-row').forEach(function (r) {
        if (r.id !== 'story-ctx') r.classList.add('scene-dim');
      });
    }, null, T.dimCtx);

    tl.to({}, { duration: T.end }, 0);

    /* ── helpers ── */
    function cap(i, inAt, outAt) {
      tl.to('#cap-' + i, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, inAt);
      if (outAt < T.end) tl.to('#cap-' + i, { opacity: 0, y: -8, duration: 0.28, ease: 'power2.in' }, outAt);
    }
    function click(tip, at) {
      tl.to('#cursor', { opacity: 1, duration: 0.3, ease: 'power2.out' }, at - 1.0);
      tl.to('#cursor', { x: tip.x, y: tip.y, duration: 0.95, ease: 'power3.inOut' }, at - 0.95);
      tl.to('#cursor-svg', { scale: 0.84, duration: 0.09, ease: 'power2.in' }, at);
      tl.to('#cursor-svg', { scale: 1, duration: 0.22, ease: 'back.out(3)' }, at + 0.09);
      tl.fromTo('#ring', { opacity: 0.55, scale: 0.2 },
                { opacity: 0, scale: 1.4, duration: 0.5, ease: 'power2.out' }, at + 0.04);
      tl.to('#cursor', { x: tip.x + 26, y: tip.y + 170, opacity: 0, duration: 0.66, ease: 'power2.inOut' }, at + 0.5);
    }
    function swap(from, to, at) {
      tl.to('#v-' + from, { opacity: 0, duration: 0.18, ease: 'power1.out' }, at);
      tl.to('#v-' + to, { opacity: 1, duration: 0.24, ease: 'power1.out' }, at + 0.04);
    }

    window.__timelines['02-console'] = tl;
    tl.seek(0);
  })();
  </script>
</template>`;

writeFileSync(resolve(OUT, '02-console.html'), html);
console.log('wrote 02-console.html');
