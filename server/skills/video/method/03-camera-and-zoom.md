# Camera and zoom

The push-in the user liked and asked to keep. It is two nested divs and two
tweens, never a CSS `zoom` and never a per-element scale.

## The rig

```css
.cam-outer { position:absolute; inset:0; transform-origin:50% 50%; }
.cam-inner { position:absolute; inset:0; }
```

```html
<div class="cam-outer" id="cam-o">
  <div class="cam-inner" id="cam-i">
    <!-- the whole console stage lives in here -->
  </div>
</div>
```

**Outer scales. Inner counter-translates the target onto frame centre.** Doing
both on one element fights the transform origin and drifts.

## zoomTo

```js
function zoomTo(box, at, maxZ, dur) {
  var Z  = Math.min(maxZ, (0.9 * 1920) / box.w);
  var cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  var d  = dur || 1.1;
  tl.to("#cam-o", { scale: Z, duration: d, ease: "power3.inOut" }, at);
  tl.to("#cam-i", { x: 960 - cx,
                    y: 560 / Z + 540 * (1 - 1 / Z) - cy,
                    duration: d, ease: "power3.inOut" }, at);
}
```

- `Z` — zoom so the target fills **90% of frame width**, capped at `maxZ`.
- `x: 960 - cx` — put the target's centre on the horizontal centre of 1920.
- `y: 560 / Z + 540 * (1 - 1/Z) - cy` — the vertical equivalent, corrected for
  the outer scale about its own centre. `560` rather than `540` sits the target
  a touch below centre, which leaves room for the caption above.
- `power3.inOut` on both, same duration, same start. Any mismatch and the target
  slides while it grows.

## zoomOut

```js
function zoomOut(at, dur) {
  var d = dur || 1.0;
  tl.to("#cam-o", { scale: 1, duration: d, ease: "power3.inOut" }, at);
  tl.to("#cam-i", { x: 0, y: 0, duration: d, ease: "power3.inOut" }, at);
}
```

Always return to exactly `scale:1, x:0, y:0`. Never "nearly wide".

## lean — the small move before a click

The camera leans toward the rail item the cursor is about to click, then pulls
back out onto the page it opened. This is what stops a scene feeling static.

```js
function lean(box, at) {
  zoomTo({ x: box.x - 90, y: box.y - 40, w: box.w + 620, h: box.h + 80 }, at, 1.5, 0.9);
}
```

A padded box (`+620` wide) and a hard cap of **1.5×** over **0.9s** — it reads as
interest, not as a zoom.

The pattern around every rail click:

```js
lean(navPromptsBox, T.lean1);          // 6.0  lean toward the rail
clickTo("overview", "prompts", tipPrompts, T.toPrompts);  // 6.4  travel + click
zoomOut(T.wide1, 0.9);                 // 7.2  pull back onto the new page
```

## Measuring the boxes

Two different measurements, for two different jobs.

**Inside the stage** — for cursor targets, because the cursor lives in stage
coordinates:

```js
function inStage(el) {
  var x = 0, y = 0, n = el;
  while (n && n !== stage) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
}
```

**In root (1920×1080) coordinates** — for the camera, normalised by the root's
current render scale:

```js
function inRoot(el) {
  var rr = q("root").getBoundingClientRect(), b = el.getBoundingClientRect(),
      k = rr.width / 1920 || 1;
  return { x: (b.left - rr.left) / k, y: (b.top - rr.top) / k,
           w: b.width / k, h: b.height / k };
}
```

## Measuring something that is hidden

A tab pane that is `display:none` at rest measures as zero. Flash it:

```js
/* the report pane is hidden at rest, so it is measured with one flash of display */
var reportEl = q("s-pane-report");
reportEl.style.display = "block";
var reportBox = inRoot(reportEl);
reportEl.style.display = "";
```

Measure everything **once, up front**, before any tween is added. Measuring
inside a timeline callback is not seek-safe — the render seeks, it does not play.
