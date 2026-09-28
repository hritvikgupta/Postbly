# Story and pacing

## The shape

Every Stax video is the same three acts:

```
1. TEXT BEATS      2–3 short lines, big type, no UI.         ~8–11s
                   Set up the problem and ask the question.
2. THE DASHBOARD   One continuous shot. The console arrives,  ~30s
                   a cursor clicks through pages, the camera
                   leans in on what matters.
3. THE MARK        Stax logo + the line.                      ~5s
```

`stax-questions` in full: `01-ask` 0→11.2 · `02-questions` 10.6→41.8 ·
`08-mark` 41.3→46.

## The dashboard is one shot

The console does **not** cut between pages. It sits still in the frame and a
visible cursor moves to the left rail and clicks. Pages never change without a
click. This is the single most important rule — it is what makes it read as a
real product rather than a slideshow.

## The timing map

Every dashboard scene opens with one object holding every beat time. Edit this,
not the tweens — it is how the whole scene is retimed to a voiceover in one pass.

```js
var T = {"claim2":2.2,"consoleIn":4.3,"pop":4.9,"lean1":6,"toPrompts":6.4,
         "wide1":7.2,"prompts":7.6,"zeroIn":13.1,"wide2":16.9,"lean2":16.9,
         "toSearch":17.2,"wide3":18.6,"search":19,"zoomPanel":21.5,
         "wide4":24.3,"tabClick":24.9,"zoomReport":26.9,"end":31.2};
```

Read it as the story: claim → console arrives → lean on the rail → click Prompts
→ pull wide → hold → zoom the zero row → pull wide → lean → click Search engines
→ pull wide → zoom an engine panel → pull wide → click the Report tab → zoom the
report → end.

## Hold lengths

From `VIDEO-GUIDE.md`, learned by iteration:

- **1.5–2.5s** per dashboard beat
- **2.5–3.5s** on the key zoom
- Longer elsewhere; the user asked for *slightly less* pause on dashboard frames
  after asking for more holds on the text beats.

A viewer needs to read the page. But a whole scene held at one wide shot is too
static — zoom more than once, including on the click.

## The sidebar pops in with the page

When the console first arrives, the left rail items pop in one by one, in sync
with the page content popping in on the right. It is one arrival, not two.

```js
gsap.set("#stage-wrap", { opacity: 0, scale: S * 0.94, y: 26 });
tl.to("#stage-wrap", { opacity: 1, scale: S, y: 0, duration: 0.9, ease: "power3.out" }, T.consoleIn + 0.25);
```

`S = 0.93` — the console sits slightly under full size so the caption has room
above it.

## Ending

Always the Stax mark. `stax-launch` ends on the price line
(`$99 / month · unlimited prompts · unlimited runs`); later videos drop the price
— the user found it awkward — and end on *"Try it at usestax.com."*

## Don't

- Don't ask questions mid-video. Pick a sensible option and say what you picked.
- Don't cut the spoken audio to fit the video. Retime the video.
- Don't put descriptions below the dashboard.
- Don't use typewriter text anywhere.
