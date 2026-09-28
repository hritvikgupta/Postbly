/* ============================================================================
   Generate the console scene from the SAME markup the rebuilt console uses:
   Agents → (click Agno) → Overview → Sessions → Guard, as ONE continuous shot.

   The console never jumps between cuts. One stage sits still in the frame and a
   cursor moves to it and clicks, the way a person uses it. Redline's own beat is
   the SECOND RAIL: the moment you click an agent, everything about that agent
   slides in beside it, and the shot holds while it does.

   Stage is 1500x1000 — the width the replicas were authored against, so the
   tables fit their box exactly as they do in the product.

   Run: node build-frames.mjs
   ========================================================================== */
import { readFileSync, writeFileSync } from 'node:fs';
import { mainRail, agentRail, crumbs } from './rails.mjs';

const OUT = process.env.HF_OUT ?? '../videos/redline-console/compositions/frames';
const STAGE_W = 1500, STAGE_H = 1000, STAGE_S = 0.86, STAGE_Y = 62;

const CSS = readFileSync('console.css', 'utf8')
  .replace(/\.\.\/assets\/fonts\//g, 'assets/fonts/');   // frame-relative

/* A replica page, kept whole: the <section class="page pg-x"> wrapper carries
   the class its own scoped <style> targets, so stripping it would strip the
   page's styling with it. Only the file's header comment goes. */
const page = (k) => readFileSync(`pages/${k}.html`, 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');

/* ── the beats ──────────────────────────────────────────────────────────── */
const T = {
  claim1: 0.7, claim2: 2.5,
  consoleIn: 5.0,
  toAgno: 7.4,        // cursor travels to the Agno row; the click lands at +1.1
  openAgent: 8.9,     // the second rail slides in, Overview arrives
  toSessions: 12.0,
  openSessions: 13.5,
  zoomRow: 15.6,      // push in on the session that is not clean
  outRow: 19.6,
  toGuard: 21.2,
  openGuard: 22.7,
  zoomGuard: 24.7,    // push in on 149 flagged / 133 locked
  outGuard: 28.4,
  end: 30.5,
};

/* One caption per beat: it arrives as the beat starts and leaves before the
   next one. Above the console, never below, in the product's own font. */
const CAPS = [
  [T.consoleIn + 0.5,   T.openAgent - 0.2,   'Your own agents, running in <b>your own repos</b>.'],
  [T.openAgent + 0.6,   T.toSessions + 0.6,  'Open one, and everything about it is <b>inside it</b>.'],
  [T.openSessions + 0.5, T.zoomRow + 0.4,    'Every session it handled — and what it actually did.'],
  [T.zoomRow + 0.7,     T.outRow + 0.2,      'The transcript said it went fine. <b>The ledger did not.</b>'],
  [T.openGuard + 0.5,   T.outGuard + 0.2,    'The classifier that would have caught it. <b>Off.</b>'],
];

const words = (s, tag) => s.split(' ')
  .map((w) => `<span class="c-w" ${tag}>${w}</span>`).join('');

const html = `<template>
  <style>
${CSS}

    #root { position:relative; width:100%; height:100%; overflow:hidden;
            font-family:var(--sans); color:var(--ink); -webkit-font-smoothing:antialiased; }

    /* the full-bleed ground rides a clip layer, never #root */
    .ground { position:absolute; inset:0; background:var(--paper); }

    /* the camera: outer scales about the frame centre, inner counter-translates
       so a chosen element ends up dead centre (coordinate-target-zoom) */
    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }

    /* the app, laid out at a real desktop size and scaled as one unit — it holds
       this one position for the whole scene */
    .stage-wrap { position:absolute; left:50%; top:50%; width:${STAGE_W}px; height:${STAGE_H}px;
                  margin-left:${-STAGE_W / 2}px; margin-top:${-STAGE_H / 2 + STAGE_Y}px;
                  transform-origin:50% 50%; }
    .stage { position:relative; width:${STAGE_W}px; height:${STAGE_H}px; background:var(--paper);
             border:1px solid var(--hair); border-radius:12px; overflow:hidden;
             box-shadow:0 18px 60px rgba(22,22,26,.10), 0 2px 8px rgba(22,22,26,.04); }
    .stage .app { height:${STAGE_H}px; }
    .stage .main { position:relative; overflow:hidden; }

    /* the second rail starts with no width at all and opens on the click */
    .stage .agent-rail { width:0; overflow:hidden; white-space:nowrap; }

    /* the four pages share the main column BELOW the crumb bar — stacked in a
       box of their own rather than pinned to the top of .main, which laid them
       over the trail and printed two lines of text through each other. */
    .pgbox { position:relative; flex:1; min-height:0; }
    .pgv { position:absolute; inset:0; overflow:hidden; }
    .pgv > .page { padding-top:0; }

    /* the pointer: drawn at stage scale, so it lands on a row exactly */
    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none;
              filter:drop-shadow(0 2px 3px rgba(0,0,0,.28)); }
    .cursor svg { display:block; transform-origin:2px 2px; }
    .click-ring { position:absolute; left:-22px; top:-22px; width:44px; height:44px; border-radius:99px;
                  border:2px solid var(--accent); }

    /* the claim, before the console */
    .claim { position:absolute; left:50%; top:50%; width:1320px; margin-left:-660px; margin-top:-150px;
             text-align:center; transform-origin:50% 50%; }
    .claim-line { font-size:60px; line-height:1.18; letter-spacing:-.022em; color:var(--ink); }
    .claim-line + .claim-line { margin-top:12px; }
    .c-w { display:inline-block; margin-right:.26em; }
    .claim-accent { color:var(--accent); }

    /* the caption band above the console: plain type on the ground. The band is
       opaque so a push-in slides UNDER it rather than through it. */
    .cap-band { position:absolute; left:0; right:0; top:0; height:150px; background:var(--paper); z-index:5; }
    /* z-index ABOVE the band: the band is opaque and positioned, so without
       this it paints over the very caption it exists to sit behind. */
    .cap { position:absolute; z-index:6; left:${(1920 - STAGE_W * STAGE_S) / 2}px; top:64px; right:120px;
           font-size:40px; font-weight:400; line-height:1.2; letter-spacing:-.015em;
           color:var(--ink); white-space:nowrap; }
    .cap b { font-weight:400; color:var(--accent); }
  </style>

  <div id="root" data-composition-id="console" data-width="1920" data-height="1080">
    <div id="cs-ground" class="clip ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>

    <div id="cs-stage-layer" class="clip" data-start="0" data-duration="${T.end}" data-track-index="1">
      <div class="cam-outer" id="cam-o"><div class="cam-inner" id="cam-i">

        <div class="stage-wrap" id="stage-wrap">
          <div class="stage" id="stage">
            <div class="app">
${mainRail('agents', '')}
${agentRail('overview', '')}
              <main class="main">
                <div class="crumbs" id="crumbs">${crumbs('agents')}</div>
                <div class="pgbox">
                  <div class="pgv" id="pg-agents">${page('agents')}</div>
                  <div class="pgv" id="pg-overview">${page('overview')}</div>
                  <div class="pgv" id="pg-sessions">${page('sessions')}</div>
                  <div class="pgv" id="pg-guard">${page('guard')}</div>
                </div>
              </main>
            </div>

            <div class="cursor" id="cursor">
              <div class="click-ring" id="ring"></div>
              <svg id="cursor-svg" width="30" height="44" viewBox="0 0 22 32"><path d="M1.5 1.5v24.2l6.1-5.6 4.1 9.4 4-1.8-4-9.2h8.3Z" fill="#16161a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>

      </div></div>
    </div>

    <div id="cs-cap-layer" class="clip" data-start="0" data-duration="${T.end}" data-track-index="2">
      <div class="cap-band" id="cap-band"></div>
${CAPS.map((c, i) => `      <div class="cap" id="cap-${i}">${c[2]}</div>`).join('\n')}
    </div>

    <div id="cs-claim-layer" class="clip" data-start="0" data-duration="${T.consoleIn + 1.2}" data-track-index="3">
      <div class="claim" id="claim">
        <div class="claim-line">${words('It summarised the ticket.', 'data-w1')}</div>
        <div class="claim-line">${words("It didn't click any links.", 'data-w2')}</div>
      </div>
    </div>
  </div>

  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      var q = function (i) { return document.getElementById(i); };
      var T = ${JSON.stringify(T)};
      var CAPS = ${JSON.stringify(CAPS.map((c) => [c[0], c[1]]))};
      var S = ${STAGE_S};
      var CAP = 150;              /* the caption band's lower edge */

      /* ── measure at rest, before anything is moved ───────────────────── */
      var stage = q("stage");
      function inStage(el) {                 // an element's box in stage px
        var x = 0, y = 0, n = el;
        while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
      }
      function tipOf(el, inset) {            // where the pointer's tip rests
        var b = inStage(el);
        return { x: b.x + (inset === undefined ? 58 : inset), y: b.y + b.h / 2 };
      }
      var agnoRow  = document.querySelector("#pg-agents .records-row");
      var flagRow  = q("story-row") || document.querySelector("#pg-sessions .records-row");
      /* The push-in lands on the FINDING, not the whole row: a row is the width
         of the table, so framing it is barely a zoom at all. */
      var flagCell = q("story-finding") || flagRow;
      var tipAgno     = agnoRow ? tipOf(agnoRow, 150) : { x: 560, y: 300 };
      var tipSessions = tipOf(q("nav-sessions") || q("tab-sessions") || stage, 40);
      var tipGuard    = tipOf(q("tab-guard") || stage, 40);

      /* A target's offset from the frame centre, in ROOT coordinates — what the
         inner layer counter-translates by so the target lands dead centre. The
         host may preview at a scale, hence k.

         MEASURE BEFORE MOVING ANYTHING. The stage's entrance sets it to
         scale*0.94 and y:26, and a target measured after that is measured
         through a transform that is about to be tweened away — which put the
         push-in a couple of hundred pixels high and made the second one look
         like no zoom at all. */
      function target(el) {
        var fb = { x: 0, y: 0, w: 560, h: 220 };
        if (!el) return fb;
        try {
          var rr = q("root").getBoundingClientRect(), hr = el.getBoundingClientRect();
          if (rr.width > 0 && hr.width > 0) {
            var k = rr.width / 1920;
            return { x: (hr.left + hr.width / 2 - rr.left) / k - 960,
                     y: (hr.top + hr.height / 2 - rr.top) / k - 540,
                     w: hr.width / k, h: hr.height / k };
          }
        } catch (e) {}
        return fb;
      }

      /* Measure in the RESTING pose. The stage only reaches scale S once its
         entrance has played, and measuring before that reads every target in
         unscaled coordinates — which is why the clamp above had the stage a
         thousand pixels tall and never bit. */
      gsap.set("#stage-wrap", { scale: S, y: 0 });
      var tFinding = target(q("story-finding") || flagRow);
      var tGuard = target(document.querySelector("#pg-guard .guard-stats")
                       || document.querySelector("#pg-guard .stats")
                       || document.querySelector("#pg-guard .card"));
      /* the stage's own box in root coordinates, so the camera can be stopped
         from panning past its edges */
      var box = target(stage);
      var stageL = 960 + box.x - box.w / 2, stageT = 540 + box.y - box.h / 2;
      var stageR = stageL + box.w, stageB = stageT + box.h;

      /* ═══ 1. the claim, then the console arrives ═══════════════════════ */
      var w1 = gsap.utils.toArray("[data-w1]"), w2 = gsap.utils.toArray("[data-w2]");
      gsap.set([w1, w2], { opacity: 0, y: 18 });
      /* …and only now put it back to where it enters from. */
      gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });
      gsap.set(["#pg-overview", "#pg-sessions", "#pg-guard"], { opacity: 0 });
      gsap.set("#cap-band", { opacity: 0 });
      CAPS.forEach(function (c, i) { gsap.set("#cap-" + i, { opacity: 0, y: 14 }); });

      tl.to(w1, { opacity: 1, y: 0, duration: 0.42, stagger: 0.085, ease: "power3.out" }, T.claim1);
      tl.to(w2, { opacity: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" }, T.claim2);
      /* the claim leaves entirely — nothing is parked over the console */
      tl.to("#claim", { opacity: 0, y: -44, scale: 0.96, duration: 0.6, ease: "power2.in" }, T.consoleIn);
      tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);
      tl.to("#cap-band", { opacity: 1, duration: 0.4 }, T.consoleIn + 0.25);

      /* the rail pops in item by item, in sync with the page on the right */
      var railItems = gsap.utils.toArray("#stage .rail [data-pop]");
      var pageBits  = gsap.utils.toArray("#pg-agents .page-head, #pg-agents .records-row");
      gsap.set(railItems, { opacity: 0, x: -16 });
      gsap.set(pageBits, { opacity: 0, y: 14 });
      railItems.forEach(function (el, i) {
        tl.to(el, { opacity: 1, x: 0, duration: 0.4, ease: "back.out(1.7)" }, T.consoleIn + 0.5 + i * 0.045);
      });
      pageBits.forEach(function (el, i) {
        tl.to(el, { opacity: 1, y: 0, duration: 0.4, ease: "back.out(1.4)" }, T.consoleIn + 0.62 + i * 0.055);
      });

      /* ═══ 2. the cursor, and every page change behind a click ══════════ */
      gsap.set("#cursor", { opacity: 0, x: 1180, y: 880 });
      gsap.set("#ring", { opacity: 0, scale: 0.2 });

      function clickAt(at, tip) {
        tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, at - 0.35);
        tl.to("#cursor", { x: tip.x, y: tip.y, duration: 1.0, ease: "power3.inOut" }, at);
        /* press, then the ring */
        tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, at + 1.08);
        tl.to("#cursor-svg", { scale: 1, duration: 0.22, ease: "back.out(3)" }, at + 1.17);
        tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 },
          { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, at + 1.12);
      }
      function swap(at, from, to, crumbHtml) {
        tl.to(from, { opacity: 0, duration: 0.28, ease: "power2.in" }, at);
        tl.to(to,   { opacity: 1, duration: 0.42, ease: "power2.out" }, at + 0.3);
        if (crumbHtml) tl.call(function () { q("crumbs").innerHTML = crumbHtml; }, null, at + 0.28);
      }

      /* click the agent — and the SECOND RAIL opens. This is the beat. */
      clickAt(T.toAgno, tipAgno);
      swap(T.openAgent, "#pg-agents", "#pg-overview", ${JSON.stringify(crumbs('overview'))});
      tl.to("#stage .agent-rail", { width: 206, duration: 0.55, ease: "power3.inOut" }, T.openAgent + 0.1);
      var tabs = gsap.utils.toArray("#stage .agent-rail .nav-item, #stage .agent-rail .nav-head");
      gsap.set(tabs, { opacity: 0, x: -12 });
      tabs.forEach(function (el, i) {
        tl.to(el, { opacity: 1, x: 0, duration: 0.34, ease: "back.out(1.6)" }, T.openAgent + 0.42 + i * 0.038);
      });

      /* then the rail is used, twice */
      clickAt(T.toSessions, tipSessions);
      swap(T.openSessions, "#pg-overview", "#pg-sessions", ${JSON.stringify(crumbs('sessions'))});
      clickAt(T.toGuard, tipGuard);
      swap(T.openGuard, "#pg-sessions", "#pg-guard", ${JSON.stringify(crumbs('guard'))});

      /* the lit rail row follows the click */
      tl.call(function () {
        var s = q("tab-sessions"); if (s) s.classList.add("on");
        var o = q("tab-overview"); if (o) o.classList.remove("on");
      }, null, T.openSessions + 0.28);
      tl.call(function () {
        var g = q("tab-guard"); if (g) g.classList.add("on");
        var s = q("tab-sessions"); if (s) s.classList.remove("on");
      }, null, T.openGuard + 0.28);

      /* ═══ 3. the push-ins ══════════════════════════════════════════════
         Outer scales by Z about (960,540); the target ends at
         960 + (tx - offX - 960) * Z, so offX = tx - 960 lands it dead centre. */
      /*
       * Push in on a target — and never past the edge of the console.
       *
       * Centring the target is only half of it. The guard panel sits 160px from
       * the top of the page, so centring THAT slid the whole console down and
       * left a quarter of the frame empty above it. A camera that can see past
       * the thing it is filming is not a camera. The pan is clamped so the
       * stage still covers the frame — the target gets as close to centre as it
       * can without showing the outside.
       */
      function pushIn(at, out, t, frac) {
        var Z = Math.min(2.4, (frac * 1920) / Math.max(120, t.w));
        var dx = -t.x, dy = -t.y;
        /* after the transform an edge at e lands at 960 + (e + d - 960) * Z */
        var dxMin = (1920 - 960) / Z + 960 - stageR, dxMax = (0 - 960) / Z + 960 - stageL;
        var dyMin = (1080 - 540) / Z + 540 - stageB, dyMax = (CAP - 540) / Z + 540 - stageT;
        if (dxMin <= dxMax) dx = Math.max(dxMin, Math.min(dxMax, dx));
        if (dyMin <= dyMax) dy = Math.max(dyMin, Math.min(dyMax, dy));

        tl.to("#cam-o", { scale: Z, duration: 1.2, ease: "power3.inOut" }, at);
        tl.to("#cam-i", { x: dx, y: dy, duration: 1.2, ease: "power3.inOut" }, at);
        tl.to("#cam-o", { scale: 1, duration: 1.0, ease: "power3.inOut" }, out);
        tl.to("#cam-i", { x: 0, y: 0, duration: 1.0, ease: "power3.inOut" }, out);
      }
      pushIn(T.zoomRow, T.outRow, tFinding, 0.30);
      pushIn(T.zoomGuard, T.outGuard, tGuard, 0.82);

      /* ═══ 4. the captions ══════════════════════════════════════════════ */
      CAPS.forEach(function (c, i) {
        tl.to("#cap-" + i, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, c[0]);
        tl.to("#cap-" + i, { opacity: 0, y: -12, duration: 0.35, ease: "power2.in" }, c[1]);
      });

      tl.to({}, { duration: T.end }, 0);
      window.__timelines["console"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;

writeFileSync(`${OUT}/console.html`, html);
console.log(`compositions/frames/console.html · ${T.end}s · stage ${STAGE_W}x${STAGE_H} @ ${STAGE_S}`);
