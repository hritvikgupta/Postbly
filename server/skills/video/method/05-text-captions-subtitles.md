# Text, captions and subtitles

Three separate layers. Do not confuse them.

| Layer | Where | Font | When |
|---|---|---|---|
| **Text beats** | Full frame, centred, 84–104px | Google Sans Flex 400 | Act 1, before the console |
| **Captions** | **Above** the dashboard, one short line | Google Sans Flex, product size | Throughout act 2 |
| **Subtitles** | Bottom centre, dark box | Google Sans Flex 400, 36px | Whole video, timed to the audio |

## Text beats — words pop in, never typewriter

Lines are authored as one attribute and split into word spans at runtime.
`|` breaks a line, `*word*` makes it coral.

```html
<div class="o1-big" data-split="Your buyers don’t type keywords.|They ask questions."></div>
<div class="o1-q"   data-split="“Which tool should we use|to track AI answers?”"></div>
<div class="o1-big" data-split="Four engines answer.|*Whose page wins?*"></div>
```

```js
Array.prototype.forEach.call(document.querySelectorAll("[data-split]"), function (el) {
  el.innerHTML = el.getAttribute("data-split").split("|").map(function (line) {
    return "<div>" + line.split(" ").map(function (w) {
      var coral = /^\*.*\*$/.test(w);
      return '<span class="o1-w' + (coral ? " o1-coral" : "") + '">' + w.replace(/\*/g, "") + "</span>";
    }).join("") + "</div>";
  }).join("");
});
```

Three different entrances, so three beats in a row don't feel identical:

```js
/* beat 1 — slide up, one after another */
tl.fromTo(b1, { opacity: 0, y: 46 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.09, ease: "power3.out" }, 0.25);
tl.to(b1, { opacity: 0, y: -36, duration: 0.4, stagger: 0.025, ease: "power2.in" }, 3.35);

/* beat 2 — pop, with a small label above */
tl.fromTo("#o1-label", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.45, ease: "power3.out" }, 3.45);
tl.fromTo(b2, { opacity: 0, scale: 0.6, y: 20 },
  { opacity: 1, scale: 1, y: 0, duration: 0.5, stagger: 0.07, ease: "back.out(2)" }, 3.65);

/* beat 3 — slide in from the side, last word pops hardest */
var lead = b3.slice(0, -1), you = b3[b3.length - 1];
tl.fromTo(lead, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 0.55, stagger: 0.09, ease: "power3.out" }, 7.75);
tl.fromTo(you,  { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.6, ease: "back.out(2.6)" }, 8.35);
```

Type scale: `.o1-big` 104px / 400 / -0.025em · `.o1-q` 84px / 400 / -0.022em ·
`.o1-label` 34px / 400 / `#6e6e6e`. Accent is coral `#e8612c`. Ground `#fbfbfa`.

## Captions — above the dashboard

One short line in the normal product font, regular weight, key phrase in the
accent colour. The dashboard moves down to make room. **Never below the
dashboard, never mono, never "robotic".**

```html
<div class="cap" id="cap-2">Zero here. <b>No engine returned you.</b></div>
<div class="cap" id="cap-3">So you read what each engine answered instead.</div>
```

Each caption gets an in and out time, driven off the same `T` map:

```js
var CAP = [[T.consoleIn + 0.55, T.toPrompts + 1.05], [T.prompts, T.zeroIn + 0.1],
           [T.zeroIn + 0.5, T.wide2 + 0.6], [T.search - 0.2, T.wide4 + 0.6],
           [T.zoomReport - 0.3, T.end + 1]];
gsap.set(".cap", { opacity: 0, y: 14 });
CAP.forEach(function (c, i) {
  tl.to("#cap-" + i, { opacity: 1, y: 0, duration: 0.55, ease: "power3.out" }, c[0]);
  if (c[1] < T.end) tl.to("#cap-" + i, { opacity: 0, y: -10, duration: 0.3, ease: "power2.in" }, c[1]);
});
```

One caption per beat: it arrives as the beat starts and leaves before the next.

## Subtitles — their own scene

`compositions/frames/99-subtitles.html`, mounted for the whole duration on its
own track, `pointer-events:none`.

```css
.sub {
  position: absolute; left: 50%; bottom: 34px; transform: translateX(-50%);
  white-space: nowrap; font-size: 36px; font-weight: 400; line-height: 1.3; letter-spacing: -0.005em;
  color: #ffffff; background: rgba(0, 0, 0, 0.69); padding: 8px 22px 10px; border-radius: 8px;
}
```

Regular weight — **not bold** — on a semi-transparent dark box, radius 8.

Cues are `[start, end, text]`, measured from where the line is actually spoken:

```js
var CUES = [
  [0.12, 1.92, "Your buyers don't type keywords any more."],
  [2.04, 3.28, "They ask questions."],
  [3.40, 7.62, "One of them asks: which tool should we use to track AI answers?"],
  /* … */
  [43.68, 45.74, "Try it at usestax.com."],
];
```

One line on screen at a time. Long sentences are split across two cues at a
natural comma, not wrapped.
