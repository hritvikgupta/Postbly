/* ============================================================================
   Build a website scene from a spec — scene.mjs, for a site instead of a console.

   Same film as every Redline and Stax video: a claim in text, the product
   arriving, then a sequence of CLICKS — each one leaned into, pressed, and
   pulled back out of — with one camera move per page. The clock, the camera
   (cam-outer scales, cam-inner counter-translates, clamped to the stage), the
   cursor (travel, press, ring, swap), the captions above the stage and the
   dimming of everything that is not the point are ported from
   ~/redline-ad/console/scene.mjs (copied beside this file) unchanged in method.

   What differs is the replica. A customer's website has no source we own, so
   the replica is the site ITSELF, captured by capture.ts: every page rendered
   in Chrome at 2x and saved whole, with a map of what is on it (nav links,
   headings, sections, buttons, images) and where. Each mapped element becomes
   an invisible box over the capture with id "t-<target id>", so a spec names
   targets exactly as the console specs name selectors, and the camera and the
   cursor measure real elements in the real layout. Nothing here invents UI.

   Run: node site-scene.mjs <project dir>   (reads scene.json and site/site.json)
   ========================================================================== */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const CHROME = 56;                 /* the browser bar above the page */
const CAP_BAND = 150;              /* the caption band's lower edge */

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const words = (s, tag) =>
  s.split(' ').map((w) => `<span class="c-w" ${tag}>${w}</span>`).join('');
/* a caption may carry one accent phrase, written <b>…</b> */
const cap = (s) => esc(s).replace(/&lt;b&gt;/g, '<b>').replace(/&lt;\/b&gt;/g, '</b>');

/*
 * The clock — scene.mjs's schedule, with one addition: a page may SCROLL to
 * the part of it the beat is about before the camera pushes in. The page
 * moving is the page reading itself (as the console's conversation scroll
 * does); the camera stays still while it moves, then makes its one move.
 */
function schedule(spec) {
  const t = {};
  let a = spec.textAt ?? 0.6;
  t.beats = spec.opening.map((b) => {
    const inAt = a;
    const out = inAt + (b.hold ?? 2.4);
    a = out + 0.45;
    return { ...b, inAt, out };
  });
  t.consoleIn = spec.consoleAt ?? (a + 0.5);
  t.arrive = t.consoleIn + 0.5;
  let at = t.consoleIn + (spec.arriveHold ?? 3.0);

  if (spec.openZoom) {
    const oz = spec.openZoom;
    t.openScroll = oz.scrollTo ? at : null;
    const scrollFor = oz.scrollFor ?? 1.4;
    t.openZoomIn = oz.scrollTo ? at + scrollFor + 0.2 : at;
    t.openZoomOut = t.openZoomIn + (oz.hold ?? 3.0);
    /* the page scrolls back up with the pull-out (1.0s); the next lean waits for it,
       or the cursor sets off for a link that is still moving */
    at = t.openZoomOut + Math.max(oz.gap ?? 1.3, oz.scrollTo ? 1.05 : 0);
  }

  t.steps = spec.steps.map((s) => {
    const lean = at;
    const travel = at + 0.25;
    const press = travel + 1.05;
    const swap = press + 0.3;
    const out = swap + 0.45;
    const read = out + 0.95;
    const scrollFor = s.scrollFor ?? 1.4;
    const scrollAt = s.scrollTo ? read + 0.2 : null;
    const zoomIn = s.zoom ? (scrollAt !== null ? scrollAt + scrollFor + 0.2 : read + (s.beforeZoom ?? 0.9)) : null;
    const zoomOut = zoomIn === null ? null : zoomIn + (s.zoomHold ?? 3.2);
    at = Math.max(zoomOut ?? read, scrollAt === null ? 0 : scrollAt + scrollFor) + (s.hold ?? 1.6);
    if (s.scrollTo && zoomOut !== null) at = Math.max(at, zoomOut + 1.05);
    return { ...s, lean, travel, press, swap, out, read, zoomIn, zoomOut, scrollAt, scrollFor, end: at };
  });
  t.end = at + 0.6;
  return t;
}

export function buildSiteScene(dir) {
  const spec = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'));
  const site = JSON.parse(readFileSync(join(dir, 'site', 'site.json'), 'utf8'));
  const VIEW = site.viewport;                    /* css px the site was captured at */
  const STAGE = { w: VIEW.w, h: VIEW.h + CHROME, s: spec.stageScale ?? 0.86, y: 62 };
  const byKey = Object.fromEntries(site.pages.map((p) => [p.key, p]));
  const allTargets = new Set(site.pages.flatMap((p) => p.targets.map((x) => x.id)));
  const need = (id, what) => {
    if (id && !allTargets.has(id)) throw new Error(`${what}: no target "${id}" in site.json`);
  };
  if (!byKey[spec.open]) throw new Error(`open: no captured page "${spec.open}"`);
  spec.steps.forEach((s, i) => {
    if (!byKey[s.page]) throw new Error(`step ${i + 1}: no captured page "${s.page}"`);
    need(s.click, `step ${i + 1} click`); need(s.leanTarget, `step ${i + 1} leanTarget`);
    need(s.zoom, `step ${i + 1} zoom`); need(s.scrollTo, `step ${i + 1} scrollTo`);
    (s.dimExcept || []).forEach((x) => need(x, `step ${i + 1} dimExcept`));
  });
  /*
   * A CLICK GOES WHERE THE REAL LINK GOES.
   *
   * "Pages never change without a click" means nothing if the click is on
   * Pricing and the film shows a feature section: the viewer reads the label
   * under the cursor and the page contradicts it. So every click is checked
   * against the link it is on — the page it opens must be the page that link
   * opens, and a link to an anchor ("#pricing") stays on its page and scrolls
   * to that anchor. A target with no link (a tab, a toggle) stays on its page.
   */
  const targetOf = Object.fromEntries(site.pages.flatMap((p) => p.targets.map((x) => [x.id, { ...x, page: p.key }])));
  const where = (u) => { try { const x = new URL(u); return { at: x.origin + x.pathname.replace(/\/$/, ''), hash: x.hash.slice(1) }; } catch { return null; } };
  let current = spec.open;
  spec.steps.forEach((s, i) => {
    const t = targetOf[s.click];
    const n = `step ${i + 1}`;
    if (t.page !== current) throw new Error(`${n}: "${s.click}" is on page "${t.page}", but the film is on "${current}" — click something on the page on screen`);
    const cur = byKey[current], dst = byKey[s.page];
    const link = t.href ? where(t.href) : null;
    const here = where(cur.url);
    const dest = where(dst.url);
    const words = (x) => new Set(String(x || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2));
    if (dst.kind === 'screen' && s.page !== current) {
      /* INTO the product: from the site, only through a link that leaves the
         marketing site (Log in, Start free, Dashboard — another host or path
         the site hands over to); within the product, only by clicking the nav
         item, tab or row that names the screen it opens. */
      if (cur.kind === 'screen') {
        const tw = words(t.text), lw = words(dst.label);
        if (![...lw].some((w) => tw.has(w)) && !String(t.text).toLowerCase().includes(String(dst.label).toLowerCase()))
          throw new Error(`${n}: "${s.click}" reads "${t.text}", which does not open the "${dst.label}" screen — click the nav item or tab named for it (view_page shows them)`);
      } else if (!link || (here && link.at.split('/')[2] === here.at.split('/')[2])) {
        throw new Error(`${n}: "${s.click}" is not a link into the product — go from the site into the product through its Log in / Start / Dashboard link`);
      }
    } else if (cur.kind === 'screen' && s.page !== current) {
      throw new Error(`${n}: the film is inside the product ("${current}"); it cannot click out to the site page "${s.page}"`);
    } else if (!link || (link.at === here?.at && link.hash)) {
      if (s.page !== current) throw new Error(`${n}: "${s.click}" ${link ? `jumps to #${link.hash} on this same page` : 'is not a link'}, so it cannot open "${s.page}" — keep page "${current}"${link ? ` and scrollTo "${current}-anchor-${link.hash}"` : ''}`);
      if (link && s.scrollTo !== `${current}-anchor-${link.hash}`) throw new Error(`${n}: "${s.click}" jumps to #${link.hash}; set scrollTo to "${current}-anchor-${link.hash}" (it is ${allTargets.has(`${current}-anchor-${link.hash}`) ? 'captured' : 'NOT captured — capture a page where it is'})`);
    } else if (link.at !== dest?.at) {
      throw new Error(`${n}: "${s.click}" opens ${t.href}, but page "${s.page}" is ${byKey[s.page].url} — capture ${t.href} and open that`);
    }
    current = s.page;
  });
  if (spec.openZoom) {
    need(spec.openZoom.target, 'openZoom target'); need(spec.openZoom.scrollTo, 'openZoom scrollTo');
    (spec.openZoom.dimExcept || []).forEach((x) => need(x, 'openZoom dimExcept'));
  }

  const T = schedule(spec);
  const seq = [spec.open, ...spec.steps.map((s) => s.page)];
  const pages = [...new Set(seq)];
  const accent = spec.brand?.accent || '#ef4e68';
  const font = spec.font || 'Inter';

  const caps = [];
  const firstLean = T.steps.length ? T.steps[0].lean : T.end;
  if (spec.openCap) caps.push([T.arrive + 0.3, (T.openScroll ?? T.openZoomIn ?? firstLean) - 0.2, spec.openCap]);
  if (spec.openZoom?.cap) caps.push([T.openZoomIn + 0.3, T.openZoomOut + 0.2, spec.openZoom.cap]);
  T.steps.forEach((s, i) => {
    if (!s.cap) return;
    const next = T.steps[i + 1];
    caps.push([s.out + 0.2, (next ? next.lean : T.end) - 0.2, s.cap]);
  });

  const pageDiv = (k) => {
    const p = byKey[k];
    const boxes = p.targets.map((x) =>
      `<div class="hit" id="t-${x.id}" style="left:${x.x}px;top:${x.y}px;width:${x.w}px;height:${x.h}px"></div>`).join('');
    return `<div class="pgv" id="pg-${k}"><div class="site-scroll" id="sc-${k}"><div class="site-page" data-layout-allow-overflow style="height:${p.height}px">
      <img src="site/${p.file}" style="width:${VIEW.w}px;height:${p.height}px" alt="">${boxes}</div></div></div>`;
  };

  const html = `<template>
  <style>
    @import url("https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, '+')}:wght@400;500&display=block");
    :root { --paper:#ffffff; --ink:#16161a; --muted:#71717a; --hair:#e6e4e3; --accent:${accent}; --sans:"${font}", system-ui, sans-serif; }
    #root { position:relative; width:100%; height:100%; overflow:hidden;
            font-family:var(--sans); color:var(--ink); -webkit-font-smoothing:antialiased; }
    .ground { position:absolute; inset:0; background:var(--paper); }
    .cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
    .cam-inner { position:absolute; inset:0; }
    .stage-wrap { position:absolute; left:50%; top:50%; width:${STAGE.w}px; height:${STAGE.h}px;
                  margin-left:${-STAGE.w / 2}px; margin-top:${-STAGE.h / 2 + STAGE.y}px; transform-origin:50% 50%; }
    .stage { position:relative; width:${STAGE.w}px; height:${STAGE.h}px; background:var(--paper);
             border:1px solid var(--hair); border-radius:12px; overflow:hidden;
             box-shadow:0 18px 60px rgba(22,22,26,.10), 0 2px 8px rgba(22,22,26,.04); }
    .chrome { position:absolute; left:0; right:0; top:0; height:${CHROME}px; background:#f6f5f5; border-bottom:1px solid var(--hair);
              display:flex; align-items:center; gap:18px; padding:0 20px; }
    .dots { display:flex; gap:8px; }
    .dots i { width:12px; height:12px; border-radius:99px; background:#dcdad8; display:block; }
    .url { flex:1; max-width:640px; margin:0 auto; height:32px; border-radius:9px; background:#fff; border:1px solid var(--hair);
           display:flex; align-items:center; justify-content:center; font-size:15px; color:var(--muted); }
    .pgbox { position:absolute; left:0; right:0; top:${CHROME}px; bottom:0; overflow:hidden; }
    .pgv { position:absolute; inset:0; overflow:hidden; background:#fff; }
    .site-scroll { position:absolute; inset:0; overflow:hidden; }
    .site-page { position:relative; width:${VIEW.w}px; }
    .site-page img { display:block; }
    .hit { position:absolute; pointer-events:none; border-radius:10px; }
    /* What the viewer is meant to READ: everything but the point is quieted.
       On a capture the rows cannot be dimmed one by one, so the point is lit
       instead — a veil over the page with the named targets cut out of it. */
    .veil { position:absolute; inset:0; pointer-events:none; opacity:0; z-index:100; }
    .veil .lit { position:absolute; border-radius:12px; box-shadow:0 0 0 4000px rgba(255,255,255,.72); }
    .veil.on-dark .lit { box-shadow:0 0 0 4000px rgba(0,0,0,.66); }

    .cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none;
              filter:drop-shadow(0 2px 3px rgba(0,0,0,.28)); }
    .cursor svg { display:block; transform-origin:2px 2px; }
    .click-ring { position:absolute; left:-22px; top:-22px; width:44px; height:44px; border-radius:99px; border:2px solid var(--accent); }

    .claim { position:absolute; left:50%; top:50%; width:1500px; margin-left:-750px; transform:translateY(-50%); text-align:center; }
    .claim-line { font-size:58px; line-height:1.2; letter-spacing:-.022em; color:var(--ink); }
    .claim-line + .claim-line { margin-top:14px; }
    .claim-line.is-accent { color:var(--accent); }
    .c-w { display:inline-block; margin-right:.26em; }

    .cap-band { position:absolute; left:0; right:0; top:0; height:${CAP_BAND}px; background:var(--paper); z-index:5; }
    .cap { position:absolute; z-index:6; left:${(1920 - STAGE.w * STAGE.s) / 2}px; top:64px; right:120px;
           font-size:40px; font-weight:400; line-height:1.2; letter-spacing:-.015em; color:var(--ink); white-space:nowrap; }
    .cap b { font-weight:400; color:var(--accent); }
  </style>

  <div id="root" data-composition-id="${spec.id}" data-width="1920" data-height="1080">
    <div id="sc-ground" class="clip ground" data-start="0" data-duration="${T.end}" data-track-index="0"></div>

    <div id="sc-stage-layer" class="clip" data-start="0" data-duration="${T.end}" data-track-index="1">
      <div class="cam-outer" id="cam-o"><div class="cam-inner" id="cam-i">
        <div class="stage-wrap" id="stage-wrap">
          <div class="stage" id="stage">
            <div class="chrome" data-layout-allow-overlap data-layout-allow-occlusion data-layout-allow-overflow><div class="dots"><i></i><i></i><i></i></div><div class="url" id="url" data-layout-allow-overlap data-layout-allow-occlusion data-layout-allow-overflow>${esc(byKey[spec.open].display)}</div></div>
            <div class="pgbox" id="pgbox">
${pages.map(pageDiv).join('\n')}
              <div class="veil" id="veil"></div>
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
${caps.map((c, i) => `      <div class="cap" id="cap-${i}">${cap(c[2])}</div>`).join('\n')}
    </div>

    <div id="sc-claim-layer" class="clip" data-start="0" data-duration="${T.consoleIn + 1.2}" data-track-index="3">
${T.beats.map((b, i) => `      <div class="claim" id="beat-${i}">
${b.lines.map((l, j) => `        <div class="claim-line${l.startsWith('*') ? ' is-accent' : ''}">${words(esc(l.replace(/^\*/, '')), `data-b${i}-${j}`)}</div>`).join('\n')}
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
      var URLS = ${JSON.stringify(seq.map((k) => byKey[k].display))};
      var PAGES = ${JSON.stringify(pages)};
      var DARK = ${JSON.stringify(Object.fromEntries(pages.map((k) => [k, !!byKey[k].dark])))};
      var VIEWH = ${VIEW.h};
      var S = ${STAGE.s};
      var CAP = ${CAP_BAND};
      var stage = q("stage");
      var tgt = function (id) { return id ? q("t-" + id) : null; };

      /* ── measure in the RESTING pose (scene.mjs) ── */
      gsap.set("#stage-wrap", { scale: S, y: 0 });

      function inStage(el) {
        var sb = stage.getBoundingClientRect(), b = el.getBoundingClientRect(), k = sb.width / ${STAGE.w};
        return { x: (b.left - sb.left) / k, y: (b.top - sb.top) / k, w: b.width / k, h: b.height / k };
      }
      function tipOf(el, inset) {
        var b = inStage(el);
        return { x: b.x + Math.min(inset === undefined ? b.w / 2 : inset, b.w - 4), y: b.y + b.h / 2 };
      }
      function target(el) {
        if (!el) return { x: 0, y: 0, w: 560, h: 220 };
        var rr = q("root").getBoundingClientRect(), hr = el.getBoundingClientRect();
        if (!(rr.width > 0 && hr.width > 0)) return { x: 0, y: 0, w: 560, h: 220 };
        var k = rr.width / 1920;
        return { x: (hr.left + hr.width / 2 - rr.left) / k - 960, y: (hr.top + hr.height / 2 - rr.top) / k - 540,
                 w: hr.width / k, h: hr.height / k };
      }
      /* how far a page scrolls to put a target near the top of the view */
      function scrollFor(k, id) {
        var el = tgt(id); if (!el) return 0;
        var sc = q("sc-" + k), full = sc.scrollHeight;
        return Math.max(0, Math.min(full - VIEWH, el.offsetTop - 90));
      }
      /* measure a target as it will be once its page has scrolled — apply the
         scroll, measure, put it back (the console engine does this for filters) */
      function measureAt(k, top, fn) {
        var sc = q("sc-" + k), was = sc.scrollTop, pv = q("pg-" + k), vis = pv.style.visibility;
        sc.scrollTop = top; var r = fn(); sc.scrollTop = was; return r;
      }
      /* the cut-outs of the veil, in stage-page coordinates at a given scroll */
      function litBoxes(k, ids, top) {
        return measureAt(k, top, function () {
          var pb = q("pgbox").getBoundingClientRect(), k2 = pb.width / ${STAGE.w};
          return (ids || []).map(function (id) {
            var b = tgt(id).getBoundingClientRect();
            return { x: (b.left - pb.left) / k2 - 10, y: (b.top - pb.top) / k2 - 10, w: b.width / k2 + 20, h: b.height / k2 + 20 };
          });
        });
      }

      var box = target(stage);
      var stageL = 960 + box.x - box.w / 2, stageT = 540 + box.y - box.h / 2;
      var stageR = stageL + box.w, stageB = stageT + box.h;

      var STEPS = ${JSON.stringify(T.steps.map((s) => ({
        click: s.click, inset: s.inset ?? null, page: s.page, zoomId: s.zoom ?? null, frac: s.frac ?? 0.5, z: s.z ?? null,
        leanId: s.leanTarget ?? null, leanZ: s.leanZ ?? null, scrollId: s.scrollTo ?? null, dim: s.dimExcept ?? null,
        lean: s.lean, travel: s.travel, press: s.press, swap: s.swap, out: s.out, read: s.read,
        zoomIn: s.zoomIn, zoomOut: s.zoomOut, scrollAt: s.scrollAt, scrollFor: s.scrollFor,
      })))};
      STEPS.forEach(function (s, i) {
        var from = SEQ[i];
        var el = tgt(s.click);
        s.tip = el ? tipOf(el, s.inset === null ? undefined : s.inset) : { x: 700, y: 500 };
        s.tgt = target(el);
        s.lt = s.leanId ? target(tgt(s.leanId)) : null;
        s.top = s.scrollId ? scrollFor(s.page, s.scrollId) : 0;
        s.zt = s.zoomId ? measureAt(s.page, s.top, function () { return target(tgt(s.zoomId)); }) : null;
        s.lit = s.dim ? litBoxes(s.page, s.dim, s.top) : null;
      });
      var OZ = ${JSON.stringify(spec.openZoom ?? null)};
      if (OZ) {
        OZ.top = OZ.scrollTo ? scrollFor(SEQ[0], OZ.scrollTo) : 0;
        OZ.box = measureAt(SEQ[0], OZ.top, function () { return target(tgt(OZ.target)); });
        OZ.lit = OZ.dimExcept ? litBoxes(SEQ[0], OZ.dimExcept, OZ.top) : null;
      }

      var BEATS = ${JSON.stringify(T.beats.map((b) => ({ n: b.lines.length, inAt: b.inAt, out: b.out, gap: b.lineGap ?? 0.55 })))};
      BEATS.forEach(function (b, i) {
        for (var j = 0; j < b.n; j++) gsap.set(gsap.utils.toArray("[data-b" + i + "-" + j + "]"), { opacity: 0, y: 18 });
      });
      gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });
      gsap.set(PAGES.filter(function (k) { return k !== SEQ[0]; }).map(function (k) { return "#pg-" + k; }), { opacity: 0 });
      gsap.set("#cap-band", { opacity: 0 });
      CAPS.forEach(function (c, i) { gsap.set("#cap-" + i, { opacity: 0, y: 14 }); });

      /* ═══ the opening act, then the site ═══ */
      BEATS.forEach(function (b, i) {
        for (var j = 0; j < b.n; j++) {
          tl.to(gsap.utils.toArray("[data-b" + i + "-" + j + "]"),
            { opacity: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" }, b.inAt + j * b.gap);
        }
        tl.to("#beat-" + i, { opacity: 0, y: -30, duration: 0.42, ease: "power2.in" }, b.out);
      });
      tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);
      tl.to("#cap-band", { opacity: 1, duration: 0.4 }, T.consoleIn + 0.25);

      /* ═══ the camera (scene.mjs camTo, clamped to the stage) ═══ */
      function camTo(at, dur, t, frac, ease, z) {
        var Z = z || Math.min(2.4, (frac * 1920) / Math.max(120, t.w));
        var dx = -t.x, dy = -t.y;
        var dxMin = (1920 - 960) / Z + 960 - stageR, dxMax = (0 - 960) / Z + 960 - stageL;
        var dyMin = (1080 - 540) / Z + 540 - stageB, dyMax = (CAP - 540) / Z + 540 - stageT;
        if (dxMin <= dxMax) dx = Math.max(dxMin, Math.min(dxMax, dx));
        if (dyMin <= dyMax) dy = Math.max(dyMin, Math.min(dyMax, dy));
        tl.to("#cam-o", { scale: Z, duration: dur, ease: ease || "power3.inOut" }, at);
        tl.to("#cam-i", { x: dx, y: dy, duration: dur, ease: ease || "power3.inOut" }, at);
      }
      function camOut(at, dur) {
        tl.to("#cam-o", { scale: 1, duration: dur, ease: "power3.inOut" }, at);
        tl.to("#cam-i", { x: 0, y: 0, duration: dur, ease: "power3.inOut" }, at);
      }
      /* the page reads itself: a slow, eased scroll, never a jump */
      function scrollPage(k, top, at, dur) {
        tl.to("#sc-" + k, { scrollTop: top, duration: dur, ease: "power2.inOut" }, at);
      }
      /* light the point, about a second after the shot settles (VIDEO-GUIDE) */
      function lightUp(lit, at, off, k) {
        if (!lit || !lit.length) return;
        tl.call(function () {
          q("veil").className = "veil" + (DARK[k] ? " on-dark" : "");
          q("veil").innerHTML = lit.map(function (b) {
            return '<div class="lit" style="left:' + b.x + 'px;top:' + b.y + 'px;width:' + b.w + 'px;height:' + b.h + 'px"></div>';
          }).join("");
        }, null, at - 0.01);
        tl.to("#veil", { opacity: 1, duration: 0.5, ease: "power2.out" }, at);
        tl.to("#veil", { opacity: 0, duration: 0.35, ease: "power2.in" }, off);
      }

      /* ONE MOVE ON THE OPENING PAGE: scroll to the part it is about (the page
         moving, the camera still), then push in once and hold into the click */
      if (OZ) {
        if (OZ.top) scrollPage(SEQ[0], OZ.top, T.openScroll, OZ.scrollFor || 1.4);
        camTo(T.openZoomIn, OZ.dur || 1.2, OZ.box, OZ.frac || 0.45, null, OZ.z || null);
        lightUp(OZ.lit, T.openZoomIn + 1.0 + (OZ.dimAt || 0), T.openZoomOut, SEQ[0]);
        camOut(T.openZoomOut, 1.0);
        if (OZ.top) scrollPage(SEQ[0], 0, T.openZoomOut, 1.0);
      }

      /* ═══ the cursor, and a click you can actually see ═══ */
      gsap.set("#cursor", { opacity: 0, x: 1180, y: 900 });
      gsap.set("#ring", { opacity: 0, scale: 0.2 });

      STEPS.forEach(function (s, i) {
        camTo(s.lean, 1.0, s.lt || s.tgt, 0.34, null, s.leanZ || null);
        tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, s.travel - 0.3);
        tl.to("#cursor", { x: s.tip.x, y: s.tip.y, duration: 1.0, ease: "power3.inOut" }, s.travel);
        tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, s.press);
        tl.to("#cursor-svg", { scale: 1, duration: 0.22, ease: "back.out(3)" }, s.press + 0.09);
        tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 }, { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, s.press + 0.04);

        var from = "#pg-" + SEQ[i], to = "#pg-" + SEQ[i + 1];
        if (SEQ[i] !== SEQ[i + 1]) {
          /* the new page fades in OVER the old one, which leaves only once it is
             covered — a fade through the white stage flashes a dark site grey */
          tl.set(to, { zIndex: 2 + i }, s.swap - 0.01);
          tl.to(to, { opacity: 1, duration: 0.34, ease: "power2.out" }, s.swap);
          tl.set(from, { opacity: 0 }, s.swap + 0.36);
        }
        tl.call(function () { q("url").textContent = URLS[i + 1]; }, null, s.swap + 0.24);

        camOut(s.out, 0.9);
        tl.to("#cursor", { opacity: 0, duration: 0.4, ease: "power2.inOut" }, s.out + 0.1);

        if (s.top) scrollPage(s.page, s.top, s.scrollAt, s.scrollFor);
        if (s.zt) {
          camTo(s.zoomIn, 1.2, s.zt, s.frac, null, s.z);
          lightUp(s.lit, s.zoomIn + 1.0, s.zoomOut, s.page);
          camOut(s.zoomOut, 1.0);
          /* back to the top in the same move, so the next click is on screen */
          if (s.top && i < STEPS.length - 1) scrollPage(s.page, 0, s.zoomOut, 1.0);
        } else {
          if (s.lit) lightUp(s.lit, s.read + 1.0, (STEPS[i + 1] ? STEPS[i + 1].lean : T.end) - 0.2, s.page);
          /* no push-in: the page still goes back up before the next click */
          if (s.top && i < STEPS.length - 1) scrollPage(s.page, 0, STEPS[i + 1].lean - 1.0, 0.9);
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

  mkdirSync(join(dir, 'compositions', 'frames'), { recursive: true });
  writeFileSync(join(dir, 'compositions', 'frames', `${spec.id}.html`), html);
  return T;
}

/* The brand mark the film ends on (mark.html, with the brand's own logo). */
export function buildMark(dir) {
  const spec = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'));
  const m = spec.mark || {};
  const font = spec.font || 'Inter';
  /* The ending, as the reference films end: the payoff stated in words — what the
     viewer just watched, said plainly once — then the brand. */
  const closing = spec.closing || [];
  let ca = 0.2;
  const beats = closing.map((b) => { const inAt = ca; const out = inAt + (b.hold ?? 2.6); ca = out + 0.45; return { ...b, inAt, out }; });
  const logoAt = closing.length ? ca : 0;
  const dur = +(logoAt + (m.duration ?? 4)).toFixed(2);
  const accent = spec.brand?.accent || '#ef4e68';
  const html = `<template>
  <style>
    @import url("https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, '+')}:wght@400;500&display=block");
    #root { position:relative; width:100%; height:100%; overflow:hidden; font-family:"${font}",system-ui,sans-serif; color:#16161a; }
    .ground { position:absolute; inset:0; background:#ffffff; }
    .mk { position:absolute; left:50%; top:50%; width:1300px; margin-left:-650px; margin-top:-150px; text-align:center; }
    .mk-logo { display:flex; align-items:center; justify-content:center; gap:18px; }
    .mk-logo img { height:78px; width:auto; }
    .mk-name { font-size:54px; font-weight:500; letter-spacing:-.025em; }
    .mk-line { margin-top:26px; font-size:30px; line-height:1.35; color:#3f3f46; letter-spacing:-.01em; }
    .mk-line b { font-weight:400; color:${spec.brand?.accent || '#ef4e68'}; }
    .mk-url { margin-top:40px; font-size:23px; color:#71717a; }
    .cl { position:absolute; left:50%; top:50%; width:1500px; margin-left:-750px; transform:translateY(-50%); text-align:center; }
    .cl-line { font-size:58px; line-height:1.2; letter-spacing:-.022em; color:#16161a; }
    .cl-line + .cl-line { margin-top:14px; }
    .cl-line.is-accent { color:${accent}; }
    .cl-w { display:inline-block; margin-right:.26em; }
  </style>
  <div id="root" data-composition-id="mark" data-width="1920" data-height="1080">
    <div id="mk-ground" class="clip ground" data-start="0" data-duration="${dur}" data-track-index="0"></div>
    <div id="mk-body" class="clip" data-start="0" data-duration="${dur}" data-track-index="1">
${beats.map((b, i) => `      <div class="cl" id="cl-${i}">${b.lines.map((l, j) => `<div class="cl-line${l.startsWith('*') ? ' is-accent' : ''}">${esc(l.replace(/^\*/, '')).split(' ').map((w) => `<span class="cl-w" data-c${i}-${j}>${w}</span>`).join('')}</div>`).join('')}</div>`).join('\n')}
      <div class="mk">
        <div class="mk-logo" id="mk-logo">${spec.brand?.logo ? `<img src="${spec.brand.logo}" alt="">` : ''}${spec.brand?.showName === false ? '' : `<span class="mk-name">${esc(spec.brand?.name)}</span>`}</div>
        <div class="mk-line" id="mk-line">${cap(m.line || '')}${m.accentLine ? `<br><b>${esc(m.accentLine)}</b>` : ''}</div>
        <div class="mk-url" id="mk-url">${esc(m.url || spec.brand?.domain || '')}</div>
      </div>
    </div>
  </div>
  <script>
    (function () {
      var tl = gsap.timeline({ paused: true });
      gsap.set("#mk-logo", { opacity: 0, y: 20 });
      gsap.set("#mk-line", { opacity: 0, y: 16 });
      gsap.set("#mk-url",  { opacity: 0 });
      var CL = ${JSON.stringify(beats.map((b) => ({ n: b.lines.length, inAt: b.inAt, out: b.out, gap: b.lineGap ?? 0.55 })))};
      CL.forEach(function (b, i) {
        for (var j = 0; j < b.n; j++) {
          var w = gsap.utils.toArray("[data-c" + i + "-" + j + "]");
          gsap.set(w, { opacity: 0, y: 18 });
          tl.to(w, { opacity: 1, y: 0, duration: 0.42, stagger: 0.075, ease: "power3.out" }, b.inAt + j * b.gap);
        }
        tl.to("#cl-" + i, { opacity: 0, y: -30, duration: 0.42, ease: "power2.in" }, b.out);
      });
      var L = ${logoAt};
      tl.to("#mk-logo", { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, L + 0.15);
      tl.to("#mk-line", { opacity: 1, y: 0, duration: 0.6, ease: "power3.out" }, L + 0.62);
      tl.to("#mk-url",  { opacity: 1, duration: 0.5, ease: "power2.out" }, L + 1.25);
      tl.to({}, { duration: ${dur} }, 0);
      window.__timelines["mark"] = tl;
      tl.seek(0);
    })();
  </script>
</template>
`;
  writeFileSync(join(dir, 'compositions', 'frames', 'mark.html'), html);
  return dur;
}

/* The root: the site scene, then the mark, cross-faded (01-pipeline.md §4). */
export function buildRoot(dir, sceneEnd, markDur) {
  const spec = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'));
  const markAt = +(sceneEnd - 0.5).toFixed(2);
  const total = +(markAt + markDur).toFixed(2);
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js" integrity="sha384-sG0Hv1tP1lZCk9KQmrIbY/XNwi+OY84GQqhMscbnsoBFqAz8KNCil1kvfL3Hbbk2" crossorigin="anonymous"></script>
    <style>
      * { margin:0; padding:0; box-sizing:border-box; }
      html, body { width:1920px; height:1080px; overflow:hidden; background:#000; }
      #root { position:relative; width:1920px; height:1080px; overflow:hidden; background:#ffffff; }
      .clip { position:absolute; inset:0; width:100%; height:100%; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080">
      <div id="scene-${spec.id}" class="clip" data-start="0" data-duration="${sceneEnd}" data-track-index="0"
           data-composition-src="compositions/frames/${spec.id}.html" data-composition-id="${spec.id}"></div>
      <div id="scene-mark" class="clip" data-start="${markAt}" data-duration="${markDur}" data-track-index="1"
           data-composition-src="compositions/frames/mark.html" data-composition-id="mark"></div>
    </div>
    <script>
      (function () {
        var tl = gsap.timeline({ paused: true });
        tl.fromTo("#scene-mark", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.inOut" }, ${markAt});
        tl.to({}, { duration: ${total} }, 0);
        window.__timelines["main"] = tl;
        tl.seek(0);
      })();
    </script>
  </body>
</html>
`;
  writeFileSync(join(dir, 'index.html'), html);
  return total;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  const T = buildSiteScene(dir);
  const md = buildMark(dir);
  const total = buildRoot(dir, T.end, md);
  console.log(JSON.stringify({ sceneEnd: T.end, total }));
}
