/* ============================================================================
   Build a PRODUCT scene from a spec — scene.mjs, unchanged in method, for any product.

   scene.mjs (copied beside this file) films the Redline console replica. This is
   the same file with the Redline-only parts taken out — its two rails and
   breadcrumbs, which were Redline's own markup — so it films ANY product replica:
   the HTML pages the video agent rebuilds from the user's screenshots, under
   REPLICA-CONTRACT.md, in <project>/replica/pages/<key>.html with the shared
   <project>/replica/replica.css. Each page is a whole screen of the product,
   its own navigation included. Everything else — the clock, the opening act,
   restOn framing, the clamped camera, the lean before every click, the cursor,
   the page swap, mutate (dim, filter, re-label), scroll, captions — is scene.mjs.

   Original header follows.

   Build a console scene from a spec.

   Every Redline video is the same shot with different beats: a claim in text,
   the console arriving, then a sequence of CLICKS — and each click is leaned
   into, pressed, and pulled back out of. That machinery lives here once, so a
   new video is a list of beats rather than another six hundred lines of GSAP.

   The pages themselves are the replicas in pages/, which are transcribed from
   ~/oqoqo/src/pages/*.tsx under CONTRACT.md. Nothing here invents UI.
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

let STAGE = { w: 1500, h: 1000, s: 0.86, y: 62 };
const CAP_BAND = 150;              /* the caption band's lower edge */

let DIR = '.';
const pageHtml = (k) => {
  const f = join(DIR, 'replica', 'pages', `${k}.html`);
  if (!existsSync(f)) throw new Error(`no replica page "${k}" (replica/pages/${k}.html)`);
  return readFileSync(f, 'utf8').replace(/^<!--[\s\S]*?-->\s*/, '');
};

const words = (s, tag) =>
  s.split(' ').map((w) => `<span class="c-w" ${tag}>${w}</span>`).join('');

/*
 * The clock.
 *
 * Every beat is measured out from the one before it rather than typed in by
 * hand, because hand-typed seconds drift the moment a beat is added in the
 * middle and then every caption is a quarter-second late for the rest of the
 * video.
 */
function schedule(spec) {
  const t = {};
  /*
   * The opening is an ACT, not a title card.
   *
   * The reference videos spend a fifth of their length on type alone, in
   * several beats, before any product appears — because a viewer has to
   * believe there is a problem before a dashboard means anything. One
   * two-line claim and then the console is a walkthrough with a caption on
   * it, which is exactly what this used to be.
   */
  let a = spec.textAt ?? 0.6;
  t.beats = spec.opening.map((b) => {
    const inAt = a;
    const out = inAt + (b.hold ?? 2.4);
    a = out + 0.45;
    return { ...b, inAt, out };
  });
  /* Once there is a voiceover the console cannot arrive "a beat after the
     card"; it arrives on the word that introduces it. consoleAt pins it. */
  t.consoleIn = spec.consoleAt ?? (a + 0.5);
  t.arrive = t.consoleIn + 0.5;          /* rail + page pop in */
  let at = t.consoleIn + (spec.arriveHold ?? 3.4);

  /* The opening page gets a push-in of its own before anything is clicked —
     the first page is a beat, not a backdrop for the first click. */
  if (spec.openZoom) {
    t.openZoomIn = at;
    t.openZoomOut = at + (spec.openZoom.hold ?? 3.0);
    at = t.openZoomOut + (spec.openZoom.gap ?? 1.3);
  }

  t.steps = spec.steps.map((s) => {
    const lean = at;                     /* the camera leans in on the target  */
    const travel = at + 0.25;            /* the cursor sets off                */
    const press = travel + 1.05;         /* …and presses                       */
    const swap = press + 0.3;            /* the page changes BEHIND the click   */
    const out = swap + 0.45;             /* then the camera pulls back out      */
    const read = out + 0.95;             /* and the page is held to be read     */
    const zoomIn = s.zoom ? read + (s.beforeZoom ?? 0.9) : null;
    const zoomOut = zoomIn === null ? null : zoomIn + (s.zoomHold ?? 3.2);
    /* A beat may also SCROLL the page it opened — reading a conversation is
       not a thing a still frame can show. The scroll runs while the camera is
       held in, so the type stays legible the whole way down. */
    const scrollAt = s.scroll ? (zoomIn !== null ? zoomIn + 1.3 : read + 0.8) : null;
    const scrollFor = s.scrollFor ?? 5.0;
    at = Math.max(zoomOut ?? read, scrollAt === null ? 0 : scrollAt + scrollFor) + (s.hold ?? 1.6);
    return { ...s, lean, travel, press, swap, out, read, zoomIn, zoomOut, scrollAt, scrollFor, end: at };
  });
  t.end = at + 0.6;
  return t;
}

export function buildScene(spec) {
  STAGE = { w: spec.stage?.w ?? 1500, h: spec.stage?.h ?? 1000, s: spec.stage?.s ?? 0.86, y: 62 };
  /*
   * NO CLICK ON NOTHING.
   *
   * scene.mjs falls back to a fixed point (700, 500) when a selector matches
   * nothing — which, on screen, is the cursor clicking a random place. So every
   * id a spec names must exist in the replica before anything is built.
   */
  {
    const keys = [...new Set([spec.open, ...spec.steps.map((s) => s.page)].filter(Boolean))];
    const html = keys.map((k) => pageHtml(k)).join('\n');
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]).concat(keys.map((k) => `pg-${k}`)));
    const check = (sel, where) => {
      if (!sel) return;
      for (const m of String(sel).matchAll(/#([A-Za-z][\w-]*)/g)) if (!ids.has(m[1])) throw new Error(`${where}: "${sel}" names #${m[1]}, which is not in the replica pages`);
    };
    Object.entries(spec.restOn || {}).forEach(([k, v]) => check(v, `restOn.${k}`));
    if (spec.openZoom) { check(spec.openZoom.sel, 'openZoom.sel'); (spec.openZoom.mutate || []).forEach((m, j) => check(m.sel, `openZoom.mutate[${j}]`)); }
    spec.steps.forEach((s, i) => {
      if (!s.click) throw new Error(`step ${i + 1}: every step is a click — name the element clicked`);
      ['click', 'leanSel', 'zoom', 'scroll'].forEach((f) => check(s[f], `step ${i + 1} ${f}`));
      (s.mutate || []).forEach((m, j) => check(m.sel, `step ${i + 1} mutate[${j}]`));
    });
  }
  const T = schedule(spec);
  /* The page sequence may REPEAT: the film comes back to Sessions at the end
     to show the same row reading something different. So the DOM gets one div
     per UNIQUE page, and the swap works on keys rather than positions. */
  const seq = [spec.open, ...spec.steps.map((s, i) => s.page ?? null)];
  for (let i = 1; i < seq.length; i += 1) if (seq[i] === null) seq[i] = seq[i - 1];
  const pages = [...new Set(seq)];
  const fonts = [...new Set([spec.font, ...(spec.fonts || [])].filter(Boolean))];
  const CSS = fonts.map((f) => `@import url("https://fonts.googleapis.com/css2?family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700&display=block");`).join('\n')
    + `\n:root { --accent:${spec.brand?.accent || '#ef4e68'}; --cap-font:"${spec.font || 'Inter'}", system-ui, sans-serif; }\n`
    + (existsSync(join(DIR, 'replica', 'replica.css')) ? readFileSync(join(DIR, 'replica', 'replica.css'), 'utf8') : '');

  /* one caption per beat, arriving with it and leaving before the next */
  const caps = [];
  const firstLean = T.steps.length ? T.steps[0].lean : T.end;
  if (spec.openCap) caps.push([T.arrive + 0.3, (T.openZoomIn ?? firstLean) - 0.2, spec.openCap]);
  if (spec.openZoom?.cap) caps.push([T.openZoomIn + 0.8, T.openZoomOut + 0.2, spec.openZoom.cap]);
  T.steps.forEach((s, i) => {
    if (!s.cap) return;
    const next = T.steps[i + 1];
    caps.push([s.out + 0.2, (next ? next.lean : T.end) - 0.2, s.cap]);
  });

  const html = `<template>
  <style>
${CSS}

    #root { position:relative; width:100%; height:100%; overflow:hidden;
            font-family:var(--cap-font); color:#16161a; -webkit-font-smoothing:antialiased; }
    .ground { position:absolute; inset:0; background:#ffffff; }

    /* the camera: outer scales about the frame centre, inner counter-translates
       so a chosen element ends up dead centre (coordinate-target-zoom) */
    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }

    .stage-wrap { position:absolute; left:50%; top:50%; width:${STAGE.w}px; height:${STAGE.h}px;
                  margin-left:${-STAGE.w / 2}px; margin-top:${-STAGE.h / 2 + STAGE.y}px;
                  transform-origin:50% 50%; }
    .stage { position:relative; width:${STAGE.w}px; height:${STAGE.h}px; background:#fff;
             border:1px solid #e6e4e3; border-radius:12px; overflow:hidden;
             box-shadow:0 18px 60px rgba(22,22,26,.10), 0 2px 8px rgba(22,22,26,.04); }
    .pgbox { position:absolute; inset:0; }
    .pgv { position:absolute; inset:0; overflow:hidden; }
    .pgv > .screen { position:absolute; inset:0; overflow:hidden; }

    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none;
              filter:drop-shadow(0 2px 3px rgba(0,0,0,.28)); }
    .cursor svg { display:block; transform-origin:2px 2px; }
    .click-ring { position:absolute; left:-22px; top:-22px; width:44px; height:44px; border-radius:99px;
                  border:2px solid var(--accent); }

    .claim { position:absolute; left:50%; top:50%; width:1500px; margin-left:-750px;
             transform:translateY(-50%); text-align:center; }
    .claim-line { font-size:58px; line-height:1.2; letter-spacing:-.022em; color:#16161a; }
    .claim-line + .claim-line { margin-top:14px; }
    /* one line per beat may carry the accent — the line the beat turns on */
    .claim-line.is-accent { color:var(--accent); }
    .c-w { display:inline-block; margin-right:.26em; }

    .cap-band { position:absolute; left:0; right:0; top:0; height:${CAP_BAND}px; background:#ffffff; z-index:5; }
    /* z-index ABOVE the band: the band is opaque, so without this it paints
       over the very caption it exists to sit behind. */
    .cap { position:absolute; z-index:6; left:${(1920 - STAGE.w * STAGE.s) / 2}px; top:64px; right:120px;
           font-size:40px; font-weight:400; line-height:1.2; letter-spacing:-.015em;
           color:#16161a; white-space:nowrap; }
    .cap b { font-weight:400; color:var(--accent); }

    /* What the viewer is meant to READ. Opening a page and panning over it
       tells nobody which rows carry the point; the reference dims everything
       that is not the answer so the eye has one place to go. Quiet, not black:
       the dimmed rows stay legible as context. */
    /* !important, because the first page's rows arrive on a GSAP tween and
       GSAP writes opacity as an INLINE style — a class alone loses to it, which
       is why the Sessions table was the one table that never dimmed. */
    .scene-dim { opacity:.45 !important; transition:none; }
  </style>

  <div id="root" data-composition-id="${spec.id}" data-width="1920" data-height="1080">
    <div id="sc-ground" class="clip ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>

    <div id="sc-stage-layer" class="clip" data-start="0" data-duration="${T.end}" data-track-index="1">
      <div class="cam-outer" id="cam-o"><div class="cam-inner" id="cam-i">
        <div class="stage-wrap" id="stage-wrap">
          <div class="stage" id="stage">
            <div class="pgbox">
${pages.map((k) => `              <div class="pgv" id="pg-${k}">${pageHtml(k)}</div>`).join('\n')}
            </div>
            <div class="cursor" id="cursor">
              <div class="click-ring" id="ring"></div>
              <svg id="cursor-svg" width="30" height="44" viewBox="0 0 22 32"><path d="M1.5 1.5v24.2l6.1-5.6 4.1 9.4 4-1.8-4-9.2h8.3Z" fill="#16161a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>
            </div>
          </div>
        </div>
      </div></div>
    </div>

    <div id="sc-cap-layer" class="clip" data-start="0" data-duration="${T.end}" data-track-index="2">
      <div class="cap-band" id="cap-band"></div>
${caps.map((c, i) => `      <div class="cap" id="cap-${i}">${c[2]}</div>`).join('\n')}
    </div>

    <div id="sc-claim-layer" class="clip" data-start="0" data-duration="${T.consoleIn + 1.2}" data-track-index="3">
${T.beats.map((b, i) => `      <div class="claim" id="beat-${i}">
${b.lines.map((l, j) => `        <div class="claim-line${l.startsWith('*') ? ' is-accent' : ''}">${words(l.replace(/^\*/, ''), `data-b${i}-${j}`)}</div>`).join('\n')}
      </div>`).join('\n')}
    </div>
  </div>

  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      var q = function (i) { return document.getElementById(i); };
      var T = ${JSON.stringify(T)};
      var CAPS = ${JSON.stringify(caps.map((c) => [c[0], c[1]]))};
      var SEQ = ${JSON.stringify(seq)};
      var PAGES = ${JSON.stringify(pages)};
      var S = ${STAGE.s};
      var CAP = ${CAP_BAND};
      var stage = q("stage");

      /* ── measure in the RESTING pose ─────────────────────────────────
         The stage only reaches scale S once its entrance has played, and a
         target measured before that is measured through a transform that is
         about to be tweened away. */
      gsap.set("#stage-wrap", { scale: S, y: 0 });

      function inStage(el) {
        var x = 0, y = 0, n = el;
        while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
        return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
      }
      function tipOf(el, inset) {
        var b = inStage(el);
        return { x: b.x + (inset === undefined ? 44 : inset), y: b.y + b.h / 2 };
      }
      /* a target's box relative to the frame centre, in ROOT coordinates */
      function target(el) {
        if (!el) return { x: 0, y: 0, w: 560, h: 220 };
        var rr = q("root").getBoundingClientRect(), hr = el.getBoundingClientRect();
        if (!(rr.width > 0 && hr.width > 0)) return { x: 0, y: 0, w: 560, h: 220 };
        var k = rr.width / 1920;
        return { x: (hr.left + hr.width / 2 - rr.left) / k - 960,
                 y: (hr.top + hr.height / 2 - rr.top) / k - 540,
                 w: hr.width / k, h: hr.height / k };
      }

      var box = target(stage);
      var stageL = 960 + box.x - box.w / 2, stageT = 540 + box.y - box.h / 2;
      var stageR = stageL + box.w, stageB = stageT + box.h;

      /*
       * THE RESTING VIEW IS ALREADY A READING VIEW.
       *
       * The reference project builds its console at 2x precisely so that a
       * push-in walks toward 1:1 instead of magnifying a blurry plate. These
       * replicas are authored at 1x — real CSS pixels, which is what makes them
       * measure like the product — so the whole console at scale 1 puts 13px
       * type on screen at 11px. Unreadable, and it is why every pulled-back
       * frame looked like a postage stamp floating in white.
       *
       * So the camera never returns to the whole console. Its rest state is a
       * framed view of the MAIN COLUMN, and the moves pan between regions from
       * there. The rails are cropped, which is correct: they are furniture, not
       * the subject.
       */
      /*
       * WHAT THE CAMERA RESTS ON, PER PAGE.
       *
       * Resting on the main column was wrong: the column is 1000px tall and,
       * once a table filters down to five rows, most of it is empty page. The
       * camera dutifully framed the middle of that — console sliced at the top,
       * a white void underneath. It has to rest on the CONTENT, and what the
       * content is differs per page, so each page names it.
       */
      var REST = ${JSON.stringify(spec.restOn ?? {})};

      /*
       * The resting zoom is DERIVED from the content, not typed in.
       *
       * A fixed base zoom cannot be right for two different pages: five table
       * rows and a two-pane ledger do not want the same framing. Fit the
       * content to the frame and the empty page below it never gets on screen,
       * which is the whole reason those pulled-back shots looked like a
       * postage stamp in a white field.
       */
      /* 0.9, not 1.0: fitting the content edge-to-edge puts its first column
         hard against the frame and clips the leading glyph. Content needs air
         around it the way it has padding in the app. */
      function fitZ(t) {
        var zw = (1920 * 0.9) / Math.max(240, t.w);
        var zh = ((1080 - CAP) * 0.9) / Math.max(180, t.h);
        return Math.max(1.0, Math.min(2.3, Math.min(zw, zh)));
      }
      /* OPT-IN. A page not named in restOn keeps the original resting shot —
         the whole console at scale 1. Only a page that asked for it gets its
         content fitted to the frame. Changing every scene to fix one is how
         the other five got wrecked. */
      function restOf(k) {
        var el = REST[k] ? document.querySelector(REST[k]) : null;
        return el ? target(el) : null;
      }
      var restT = {};
      PAGES.forEach(function (k) { restT[k] = restOf(k); });
      /* The COMPLETE view is the whole screen filling the frame under the
         caption band, top-aligned — never the screen at scale 1 floating in
         white (VIDEO-GUIDE: the camera never sees past the product). */
      var COVER_Z = Math.max(1920 / box.w, (1080 - CAP) / box.h);
      var COVER = { x: box.x, y: -1e5, w: box.w, h: box.h };
      var baseT = restT[SEQ[0]] || COVER;
      var BASE_Z = restT[SEQ[0]] ? fitZ(baseT) : COVER_Z;

      var STEPS = ${JSON.stringify(T.steps.map((s) => ({
        sel: s.click, inset: s.inset ?? 44, page: s.page,
        zoomSel: s.zoom ?? null, frac: s.frac ?? 0.5, z: s.z ?? null,
        /* A click on a full-width table ROW cannot be framed by frac: the row
           is as wide as the table, so 0.34 of the frame works out to Z≈0.6 and
           the "lean in" pulls the whole console away into the distance. Such a
           beat names the thing it is really pressing (the row's own label, at
           the left) and the zoom to hold it at. */
        leanSel: s.leanSel ?? null, leanZ: s.leanZ ?? null,
        mutate: s.mutate ?? null, wide: !!s.wide,
        /* where the camera goes after the click, in ONE move (no out-and-in):
           "stay" = it does not move; a selector = straight to that framing */
        frameAfter: s.frameAfter ?? null, frameZ: s.frameZ ?? null,
        /* `read` and `scrollAt` MUST travel with the step. They were computed
           in the schedule and then left out of this list, so the mutate's
           `s.read + at` was NaN — GSAP puts a call at NaN at t=0, which is why
           the table was already filtered before the cursor reached the chip.
           The click appeared to do nothing because it did nothing. */
        lean: s.lean, travel: s.travel, press: s.press, swap: s.swap,
        out: s.out, read: s.read, zoomIn: s.zoomIn, zoomOut: s.zoomOut,
        scrollSel: s.scroll ?? null, scrollAt: s.scrollAt, scrollFor: s.scrollFor ?? 5.0,
        scrollTo: s.scrollTo ?? null,
      })))};
      STEPS.forEach(function (s) {
        var el = document.querySelector(s.sel);
        s.tip = el ? tipOf(el, s.inset) : { x: 700, y: 500 };
        s.tgt = target(el);
        s.lt = s.leanSel ? target(document.querySelector(s.leanSel)) : null;
        s.zt = s.zoomSel ? target(document.querySelector(s.zoomSel)) : null;
        s.ft = s.frameAfter && s.frameAfter !== "stay" ? target(document.querySelector(s.frameAfter)) : null;
      });

      /* …and only now put the stage back to where it enters from. */
      var BEATS = ${JSON.stringify(T.beats.map((b) => ({ n: b.lines.length, inAt: b.inAt, out: b.out, gap: b.lineGap ?? 0.55 })))};
      BEATS.forEach(function (b, i) {
        for (var j = 0; j < b.n; j++) gsap.set(gsap.utils.toArray("[data-b" + i + "-" + j + "]"), { opacity: 0, y: 18 });
      });
      gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });
      gsap.set(PAGES.filter(function (k) { return k !== SEQ[0]; })
                    .map(function (k) { return "#pg-" + k; }), { opacity: 0 });
      gsap.set("#cap-band", { opacity: 0 });
      CAPS.forEach(function (c, i) { gsap.set("#cap-" + i, { opacity: 0, y: 14 }); });

      /* ═══ the opening act, then the console ════════════════════════════ */
      BEATS.forEach(function (b, i) {
        for (var j = 0; j < b.n; j++) {
          tl.to(gsap.utils.toArray("[data-b" + i + "-" + j + "]"),
            { opacity: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" },
            b.inAt + j * b.gap);
        }
        /* each beat leaves before the next arrives — nothing stacks up */
        tl.to("#beat-" + i, { opacity: 0, y: -30, duration: 0.42, ease: "power2.in" }, b.out);
      });
      tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);
      tl.to("#cap-band", { opacity: 1, duration: 0.4 }, T.consoleIn + 0.25);
      /* it arrives already framed on the main column */
      camTo(T.consoleIn + 0.25, 0.9, baseT, null, "power3.out", BASE_Z);
      /* fixed pages notwithstanding, the LIVE content changes: a filter makes
         the table shorter, so the framing after it must be measured with the
         filter applied. Apply, measure, put it back. */
      STEPS.forEach(function (st, i) {
        if (!st.mutate) return;
        var saved = [];
        st.mutate.forEach(function (m) {
          var els = document.querySelectorAll(m.sel);
          for (var k = 0; k < els.length; k++) {
            saved.push([els[k], els[k].getAttribute("style")]);
            if (m.act === "hide") els[k].style.display = "none";
          }
        });
        st.restAfter = restOf(SEQ[i + 1]);
        saved.forEach(function (pair) {
          if (pair[1] === null) pair[0].removeAttribute("style");
          else pair[0].setAttribute("style", pair[1]);
        });
      });

      /* the screen's navigation pops in item by item with the page (VIDEO-GUIDE):
         the replica marks those items data-pop */
      var railItems = gsap.utils.toArray("#pg-" + SEQ[0] + " [data-pop]");
      gsap.set(railItems, { opacity: 0, x: -16 });
      railItems.forEach(function (el, i) {
        tl.to(el, { opacity: 1, x: 0, duration: 0.4, ease: "back.out(1.7)" }, T.arrive + i * 0.045);
      });
      /* the content lands with it: whatever the replica marks data-arrive (the page head, the rows) */
      var firstBits = gsap.utils.toArray("#pg-" + SEQ[0] + " [data-arrive]");
      gsap.set(firstBits, { opacity: 0, y: 14 });
      /* The table lands in about a second. At 0.05s a row it took the whole
         first beat to arrive, so the console sat on screen empty while the
         caption talked about four hundred sessions. */
      firstBits.forEach(function (el, i) {
        if (i > 20) { gsap.set(el, { opacity: 1, y: 0 }); return; }
        tl.to(el, { opacity: 1, y: 0, duration: 0.34, ease: "back.out(1.4)" }, T.arrive + 0.1 + i * 0.028);
      });

      /* ═══ the camera ═══════════════════════════════════════════════════
         Outer scales by Z about (960,540); the inner layer counter-translates
         so the target lands dead centre — and the pan is CLAMPED so the stage
         still covers the frame. A camera that can see past the thing it is
         filming is not a camera. */
      /* frac says how much of the frame the target should fill, which is the
         right control for a chip or a cell. It is the WRONG control for a table
         row: a row is the full width of the table, so any sane frac gives a Z of
         about 1 and the zoom does nothing. A beat may name its own z instead. */
      function camTo(at, dur, t, frac, ease, z) {
        /* never below the complete view: a zoom smaller than that shows the
           white around the product */
        var Z = Math.max(COVER_Z, z || Math.min(2.4, (frac * 1920) / Math.max(120, t.w)));
        var dx = -t.x, dy = -t.y;
        var dxMin = (1920 - 960) / Z + 960 - stageR, dxMax = (0 - 960) / Z + 960 - stageL;
        var dyMin = (1080 - 540) / Z + 540 - stageB, dyMax = (CAP - 540) / Z + 540 - stageT;
        if (dxMin <= dxMax) dx = Math.max(dxMin, Math.min(dxMax, dx));
        if (dyMin <= dyMax) dy = Math.max(dyMin, Math.min(dyMax, dy));
        tl.to("#cam-o", { scale: Z, duration: dur, ease: ease || "power3.inOut" }, at);
        tl.to("#cam-i", { x: dx, y: dy, duration: dur, ease: ease || "power3.inOut" }, at);
      }
      /* "Out" means back to the reading view of whatever page we are on now —
         never back to the whole board. */
      function camOut(at, dur, pageKey, override) {
        var t = override === "WHOLE" ? null : (override || restT[pageKey]);
        if (!t) { camTo(at, dur, COVER, null, null, COVER_Z); return; }
        camTo(at, dur, t, null, null, fitZ(t));
      }

      /*
       * THE PRODUCT DOING SOMETHING — one applier for every state change.
       *
       * Besides the console engine's switches (hide, show, text, html, classes,
       * style) a walkthrough needs the two things a click most often produces:
       *   fill  — content arriving: the rows of a result, the cards of a report,
       *           the messages of a conversation land one after another, in
       *           order (they are hidden from the start of the film);
       *   count — a figure ticking from one value to another in place.
       * Both are tweens on the timeline, so a render that seeks lands on the
       * right frame.
       */
      function numParts(v) {
        var m = String(v).match(/^([^0-9-]*)(-?[0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/);
        if (!m) return null;
        var n = m[2], dec = (n.split(".")[1] || "").length;
        return { pre: m[1], n: parseFloat(n.replace(/,/g, "")), dec: dec, comma: n.indexOf(",") !== -1, suf: m[3] };
      }
      function fmt(p, v) {
        var t = v.toFixed(p.dec);
        if (p.comma) { var parts = t.split("."); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ","); t = parts.join("."); }
        return p.pre + t + p.suf;
      }
      function prepare(m) {
        var els = gsap.utils.toArray(m.sel);
        if (m.act === "fill") gsap.set(els, { opacity: 0, y: 10 });
        if (m.act === "count") els.forEach(function (el) {
          var to = numParts(m.value), from = numParts(m.from !== undefined ? m.from : 0);
          if (to) el.textContent = fmt(to, from ? from.n : 0);
        });
      }
      function applyMutate(m, at) {
        var els = gsap.utils.toArray(m.sel);
        if (m.act === "fill") {
          tl.to(els, { opacity: 1, y: 0, duration: 0.36, stagger: m.stagger || 0.09, ease: "power3.out" }, at);
          return;
        }
        if (m.act === "count") {
          els.forEach(function (el) {
            var to = numParts(m.value), from = numParts(m.from !== undefined ? m.from : 0);
            if (!to) return;
            var proxy = { v: from ? from.n : 0 };
            tl.to(proxy, { v: to.n, duration: m.dur || 1.2, ease: "power2.out",
              onUpdate: function () { el.textContent = fmt(to, proxy.v); } }, at);
          });
          return;
        }
        tl.call(function () {
          for (var k = 0; k < els.length; k++) {
            if (m.act === "hide") els[k].style.display = "none";
            else if (m.act === "show") {
              /* shown even when the replica hides it with a class */
              els[k].style.display = "";
              if (getComputedStyle(els[k]).display === "none") els[k].style.display = "block";
            }
            else if (m.act === "text") els[k].textContent = m.value;
            else if (m.act === "html") els[k].innerHTML = m.value;
            else if (m.act === "addClass") els[k].classList.add(m.value);
            else if (m.act === "removeClass") els[k].classList.remove(m.value);
            else if (m.act === "style") els[k].setAttribute("style", m.value);
          }
        }, null, at);
      }

      var OPEN_MUTATE = ${JSON.stringify(spec.openZoom?.mutate ?? null)};
      if (OPEN_MUTATE) OPEN_MUTATE.forEach(function (m) { prepare(m); applyMutate(m, T.openZoomIn + (m.at ?? 0)); });
      /*
       * ONE MOVE ON THE OPENING PAGE. NOT A SERIES OF THEM.
       *
       * The page arrives, the camera pushes in ONCE — far enough that the
       * whole list reads, no further — and then it stays there until the
       * cursor goes to work. No drift, no creep, no pan left and no pull back
       * out before the click. A camera that wanders across a table while the
       * caption is being read is the camera talking over the product.
       */
      if (${JSON.stringify(!!spec.openZoom)}) {
        var oz = target(document.querySelector(${JSON.stringify(spec.openZoom?.sel ?? '')}));
        var ozZ = ${spec.openZoom?.z ?? 'null'};
        /* The caption band is 150px of OPAQUE paper across the top, and the
           clamp that keeps the stage covering the frame switches itself off as
           soon as the stage is smaller than the frame — which is exactly the
           case for a gentle push-in. So a zoom centred on the frame slides the
           console's own header up underneath the band and the page loses its
           title, its breadcrumbs and its search. Centre it in the band's
           LEEWAY instead: the strip between the band and the bottom edge. */
        if (${JSON.stringify(!!spec.openZoom?.bandSafe)} && ozZ) oz = { x: oz.x, y: oz.y - ((CAP + 1080) / 2 - 540) / ozZ, w: oz.w, h: oz.h };
        camTo(T.openZoomIn, ${spec.openZoom?.dur ?? 1.2}, oz, ${spec.openZoom?.frac ?? 0.45}, null, ozZ);
        /* out:false keeps the framing all the way into the first click, so
           the beat ends on a click rather than on a pull-back-and-push-in. */
        ${spec.openZoom?.out === false ? '/* held into the click */' : 'camOut(T.openZoomOut, 1.0);'}
      }

      /* ═══ the cursor, and a click you can actually see ═════════════════ */
      gsap.set("#cursor", { opacity: 0, x: 1180, y: 900 });
      gsap.set("#ring", { opacity: 0, scale: 0.2 });

      STEPS.forEach(function (s, i) {
        /* lean in FIRST, so the thing about to be pressed is legible */
        camTo(s.lean, 1.0, s.lt || s.tgt, 0.34, null, s.leanZ || null);

        tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, s.travel - 0.3);
        tl.to("#cursor", { x: s.tip.x, y: s.tip.y, duration: 1.0, ease: "power3.inOut" }, s.travel);
        tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, s.press);
        tl.to("#cursor-svg", { scale: 1, duration: 0.22, ease: "back.out(3)" }, s.press + 0.09);
        tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 },
          { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, s.press + 0.04);

        /* the page changes while we are still leaning in on the click. A step
           that stays on its page (a switch being flipped) swaps nothing. */
        var from = "#pg-" + SEQ[i], to = "#pg-" + SEQ[i + 1];
        if (SEQ[i] !== SEQ[i + 1]) {
          /* the next screen fades in OVER this one, which leaves once covered —
             each replica screen carries its own selected nav item, so the
             selection moves with the screen, as it does in the product */
          tl.set(to, { zIndex: 2 + i }, s.swap - 0.01);
          tl.to(to, { opacity: 1, duration: 0.34, ease: "power2.out" }, s.swap);
          tl.set(from, { opacity: 0 }, s.swap + 0.36);
        }

        /* …then pull out onto the page that opened */
        /* wide:true pulls out to the COMPLETE view of the screen — the whole
           result the click produced — instead of the page's reading frame */
        /* After the click the camera makes at most ONE move: nothing (the result
           is in frame), straight to a new framing, or out to the complete view. */
        if (s.frameAfter === "stay") { /* the result lands where we already are */ }
        else if (s.ft) camTo(s.out, 1.0, s.ft, 0.5, null, s.frameZ || fitZ(s.ft));
        else camOut(s.out, 0.9, SEQ[i + 1], s.wide ? "WHOLE" : s.restAfter);
        tl.to("#cursor", { opacity: 0, duration: 0.4, ease: "power2.inOut" }, s.out + 0.1);

        /* and, where the beat has one, push in on what the page is for */
        if (s.zt) { camTo(s.zoomIn, 1.2, s.zt, s.frac, null, s.z); camOut(s.zoomOut, 1.0, SEQ[i + 1], s.wide ? "WHOLE" : s.restAfter); }

        /*
         * The page changes STATE, not just opacity.
         *
         * "Animate state, not opacity" is the reference project's own rule: a
         * task really moves open to done, a figure really changes. Here a
         * severity chip really filters the list — the clean rows leave and the
         * flagged ones close up, which is what the product does when you press
         * it. A camera move over a still table is not the product working.
         */
        /* on:"click" — the result of the click itself (it lands the moment the
           press does, while the camera is still leaned in); otherwise the page
           changes once it has been read */
        if (s.mutate) s.mutate.forEach(function (m) {
          prepare(m);
          applyMutate(m, (m.on === "click" ? s.swap : s.read) + (m.at ?? 0));
        });

        /* the page reads itself: a slow, eased scroll of the list, not a jump */
        if (s.scrollSel) {
          var sc = document.querySelector(s.scrollSel);
          if (sc) {
            var span = s.scrollTo !== null ? s.scrollTo
                     : Math.max(0, sc.scrollHeight - sc.clientHeight);
            tl.fromTo(sc, { scrollTop: 0 },
              { scrollTop: span, duration: s.scrollFor, ease: "power1.inOut" }, s.scrollAt);
          }
        }
      });

      CAPS.forEach(function (c, i) {
        tl.to("#cap-" + i, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, c[0]);
        tl.to("#cap-" + i, { opacity: 0, y: -12, duration: 0.35, ease: "power2.in" }, c[1]);
      });

      tl.to({}, { duration: T.end }, 0);
      window.__timelines["${spec.id}"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;

  mkdirSync(spec.out, { recursive: true });
  writeFileSync(`${spec.out}/${spec.id}.html`, html);
  return T;
}

/* Build a project: <dir>/scene.json → the product scene, the mark and the root. */
export async function buildProject(dir) {
  DIR = dir;
  const spec = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'));
  const T = buildScene({ ...spec, out: join(dir, 'compositions', 'frames') });
  const { buildMark, buildRoot } = await import('./site-scene.mjs');
  const md = buildMark(dir);
  const total = buildRoot(dir, T.end, md);
  return { T, total };
}
