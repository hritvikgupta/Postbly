# Cursor and page swaps

Pages never change without a click. The click is a five-part move: travel,
hover, press, ring, swap.

## The cursor

```css
.cursor { position:absolute; left:0; top:0; width:30px; height:44px; z-index:20; pointer-events:none; }
.cursor svg { display:block; transform-origin:2px 2px; }
```

`transform-origin: 2px 2px` — the arrow tip, so the press squash happens at the
point, not at the middle of the glyph.

Starts off-screen and invisible:

```js
gsap.set("#cursor", { opacity: 0, x: 1100, y: 620 });
gsap.set("#ring",   { opacity: 0, scale: 0.2 });
```

## press — the click itself

```js
function press(at) {
  tl.to("#cursor-svg", { scale: 0.84, duration: 0.09, ease: "power2.in" }, at);
  tl.to("#cursor-svg", { scale: 1,    duration: 0.22, ease: "back.out(3)" }, at + 0.09);
  tl.fromTo("#ring", { opacity: 0.55, scale: 0.2 },
            { opacity: 0, scale: 1.5, duration: 0.5, ease: "power2.out" }, at + 0.04);
}
```

90ms down, 220ms back with `back.out(3)`, and the ring expanding out of the tip
40ms in. Short enough to read as a click, not a bounce.

## clickTo — the whole move

```js
function clickTo(from, to, tip, at) {
  tl.to("#cursor", { opacity: 1, duration: 0.3, ease: "power2.out" }, at - 0.35);
  tl.to("#cursor", { x: tip.x, y: tip.y, duration: 1.0, ease: "power3.inOut" }, at);

  tl.to("#nav-" + to, { backgroundColor: "#F1F1EF", duration: 0.18 }, at + 0.82);   // hover
  press(at + 1.08);                                                                  // click

  tl.to("#nav-" + from, { backgroundColor: "rgba(237,237,235,0)", duration: 0.14 }, at + 1.14);
  tl.set("#nav-" + from, { fontWeight: 400 }, at + 1.14);
  tl.to("#nav-" + to,   { backgroundColor: "#EDEDEB", duration: 0.14 }, at + 1.14);
  tl.set("#nav-" + to,  { fontWeight: 500 }, at + 1.14);

  tl.to("#v-" + from, { opacity: 0, duration: 0.18, ease: "power1.out" }, at + 1.16);
  tl.to("#v-" + to,   { opacity: 1, duration: 0.22, ease: "power1.out" }, at + 1.2);

  tl.to("#cursor", { x: tip.x + 30, y: tip.y + 190, opacity: 0, duration: 0.7, ease: "power2.inOut" }, at + 1.55);
}
```

The offsets that matter, relative to `at`:

| Offset | What |
|---|---|
| `-0.35` | cursor fades in |
| `0` | travel begins, 1.0s, `power3.inOut` |
| `+0.82` | hover tint lands — **before** the press, while the cursor is still arriving |
| `+1.08` | press |
| `+1.14` | rail state swaps: old item clears, new item `#EDEDEB` + `fontWeight 500` |
| `+1.16 / +1.2` | page cross-fade, old out then new in, 40ms apart |
| `+1.55` | cursor drifts down 190px and fades |

The hover *precedes* the press and the swap *follows* it. Getting that order
wrong is what makes a cursor look fake.

## Cursor targets

Rail items are hit 58px in from the left edge, vertically centred:

```js
function navTip(k) { var b = inStage(q("nav-" + k)); return { x: b.x + 58, y: b.y + b.h / 2 }; }
var tipPrompts = navTip("prompts"), tipSearch = navTip("search");
```

A tab is hit dead centre:

```js
var tabBox = inStage(q("s-tab-report"));
var tipTab = { x: tabBox.x + tabBox.w / 2, y: tabBox.y + tabBox.h / 2 };
```

## Page views

Every page in the scene is present in the DOM at once, stacked, and only
opacity changes:

```js
gsap.set(["#v-prompts", "#v-search"], { opacity: 0 });
```

`#v-<key>` is the view, `#nav-<key>` the rail item. Keeping that naming means
`clickTo` takes only the keys.
