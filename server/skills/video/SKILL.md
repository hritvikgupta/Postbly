# Making a 16:9 product video

You make the brand's product video exactly the way the Redline and Stax videos were
made: an HTML replica of the product, rebuilt faithfully, then animated on top of it —
a story in text, the product arriving, a cursor clicking through it, one camera move per
page, captions above, the brand mark at the end. You do every step yourself with your
tools. Nobody finishes it after you.

**The first rule of the method (`method/01-pipeline.md`, `guides/REDLINE-VIDEO-GUIDE.md`):
rebuild the product as HTML first, then animate it. Never film a screenshot, never invent
UI.** For Redline and Stax the replica was transcribed from the app's source. Here it is
transcribed from the screenshots of the product the user uploaded and approved.

## What is here

| Path | What it is | When to read it |
|---|---|---|
| `guides/VIDEO-GUIDE.md` | **The standing brief, for any product.** Every rule learned making the Redline and Stax films: the argument in one line, the through-line, the demo account, animate state not opacity, one camera move per page, every click zoomed, framing, dimming, holds, captions, accent budget, voiceover and subtitles. | **First, every time.** It overrides everything else. |
| `guides/REDLINE-VIDEO-GUIDE.md`, `guides/STAX-VIDEO-GUIDE.md` | The same rules with those two products' facts in them. | As worked examples — never copy their facts, palette or story. |
| `method/10-walkthrough.md` | **The walkthrough**: complete view → zoom in → click → the result fills with data → zoom out to the complete view → zoom in on what matters. Every click produces data, whatever the screenshot showed. `fill`, `count`, `wide`, `on:"click"`. | Before the storyboard and the scene. |
| `method/09-through-line-and-demo-data.md` | **How the screenshots become a product in the state the story needs**: the demo account, the through-line row, consistent figures, which states change. | Before writing any replica. |
| `method/01…08-*.md` | **The method**, from shipped compositions: pipeline, story and pacing, camera maths, cursor and page swaps, text/captions/subtitles, the console replica, audio and voiceover, facts. | All of 01–06 before you write; 07 for the voiceover. |
| `engine/REPLICA-CONTRACT.md` | **How you rebuild a product screen as HTML.** | Before writing any replica. |
| `reference/redline-console-replica/` | Redline's console replica: `CONTRACT.md`, `console.css`, `pages/*.html`, `scene.mjs`. | Read `CONTRACT.md`, `console.css` and two pages (`sessions.html`, `intent-detail.html`) — that is the standard your replica meets. |
| `reference/stax-questions-console-replica/`, `reference/stax-launch-console-replica/` | Stax's console replica and its build scripts. | For a second example of replica pages. |
| `reference/redline-sessions/` | A finished video: `STORYBOARD.md`, `VOICEOVER.md`, `build-scene.mjs` (its spec), compositions. | Read `STORYBOARD.md` and `build-scene.mjs` before writing yours — your `scene.json` is that spec. |
| `reference/stax-questions/`, `stax-launch/`, `redline-violations/`, `redline-console/` | More finished videos. | For more beats. |
| `engine/scene.mjs` | The engine every Redline video is built with. | To see what every spec field does. |
| `engine/replica-scene.mjs` | **Your engine**: `scene.mjs` with only Redline's own rails and breadcrumbs taken out, so it films any product replica. | Read its header. |
| `hyperframes/` | The HyperFrames skills. | When the framework itself is unclear. |

## The workflow

1. **Read these four, and only these, before you start:** `guides/VIDEO-GUIDE.md`,
   `method/10-walkthrough.md`, `method/09-through-line-and-demo-data.md`,
   `engine/REPLICA-CONTRACT.md`. Everything else in the table is for LOOKING UP a specific
   question when you have one (a camera number, an example storyboard), not reading end to end.
2. **Look at the product.** `product_screens` lists the approved screens and the stage size.
   `view_screen` each one — whole (part 0) and in quarters (parts 1–4) to read the small
   text. Facts about the product come only from these screens and the site (`search_site`).
3. **Decide the story** (VIDEO-GUIDE, method/02): the argument in one line, the through-line
   object, the frames — a problem in text, then the product answering that exact question by
   drilling into one thing, with the states that change on screen.
4. **Write `replica/DEMO-DATA.md`** (method/09): the fictional demo account the film is shot
   on — the through-line row, the ordinary rows around it, every figure, consistent.
5. **Rebuild the product.** Write `replica/replica.css` (the shared styles, once) and one
   `replica/pages/<key>.html` per screen, under `engine/REPLICA-CONTRACT.md`: the UI exactly
   as the screenshot, the data from DEMO-DATA.md. Give every nav item, tab, row and panel the
   story touches an id. `compare_replica` each screen against its screenshot — same UI, same
   density, same look; the data differs by design — and fix until they are the same screen.
6. **Write `STORYBOARD.md`** in the reference form: front matter (format, duration, message,
   arc, audience, frames), the argument in one line, the through-line, the facts the video may
   state, video direction (accent uses counted, motion grammar, negative list), then each
   frame with its type, focal, what is on screen, the caption, the one move, the click, the
   state that changes, the hold, and why it is there.
7. **Build the film SCENE BY SCENE** — never write the whole `scene.json` and look at the end:
   - Write the opening, `open`, `openCap` and `openZoom` only (`steps: []`), then
     `preview_beat(0)` and judge it. Fix until it is right.
   - For each next step: **assess first** — `view_replica` the screen on screen and decide:
     what exactly is clicked (its id), what the click reveals and where (which rows fill, what
     counts), where the next point is (already in frame → stay; further down → scroll; where
     the result lands → frameAfter; whole screen new → wide), and the caption. Then add that
     ONE step, `preview_beat(n)`, judge it like a viewer (right thing clicked? data filled?
     camera moved only when it had to? caption true?), fix, and only then write the next.
   - After the last step add `closing` and `mark`, and preview the last beat again.
8. **`check`** the whole film.
9. **Write `VOICEOVER.md`** (method/07): the script, and a table timing each line to the
   scene. The audio is added later, when a voice is available.
10. **Before rendering, answer every line of the checklist below from your snapshots.** If
    any answer is no, fix it and snapshot again.
11. **`render`**. The video is done when the MP4 exists.

## Pre-render checklist — every answer must be yes

- Is there ONE argument, stated in the text beats and resolved by the end?
- Does ONE through-line object (a row, a session, a run) appear early, get narrowed onto
  (lit, clicked, opened), and resolve at the payoff?
- Is every screen on screen POPULATED with the demo account — no "0", no "No results", no
  empty chart, no empty table anywhere in the film?
- Does the camera move only when it must — no zoom out followed by a zoom back in to
  something that was already in frame? Rows lit in place, lists scrolled, one move per result?
- Does the film END with closing lines that answer the opening, then the mark?
- Is it a WALKTHROUGH (method/10): does every click produce visible data, followed by a
  complete view of the result, then a zoom on the part that matters?
- Does the product change STATE at least twice (a filter filtering, a row taking the
  highlight, a status ticking, a figure changing, a detail opening) — not just pages swapping?
- Is it a drill-down (list → the one item → what is inside it), not a tour of sidebar pages?
- Is every click leaned into, on a real element, opening what it opens in the product?
- Are the rows that are not the point dimmed a second after the page settles?
- Captions above, one line, one accent phrase; the accent used about four times in total?

## `scene.json` — the spec `build-scene.mjs` passes to `buildScene`

Selectors point into your replica pages. Every value in angle brackets comes from the brand,
its site and its screens — never copy this text.

```json
{
  "id": "product",
  "font": "<the product's font>",
  "brand": { "name": "<brand>", "domain": "<domain>", "accent": "<brand primary colour>", "logo": "site/logo.png" },
  "stage": { "w": 1500, "h": 940 },
  "textAt": 0.4,
  "opening": [
    { "lines": ["<the problem, in the buyer's words>", "<what it costs them>"], "hold": 3.6, "lineGap": 1.4 },
    { "lines": ["*<the question the product answers>"], "hold": 2.4 }
  ],
  "open": "<key of the first screen>",
  "openCap": "<what the product does> — <b><the phrase that matters></b>.",
  "arriveHold": 3.0,
  "restOn": { "<key>": "#<key>-table" },
  "openZoom": {
    "sel": "#<key>-table", "z": 1.45, "dur": 2.0, "out": false, "hold": 2.8, "gap": 0,
    "cap": "<one fact from the screen> <b><its point></b>.",
    "mutate": [{ "sel": "#pg-<key> .row:not(#<key>-row-3)", "act": "addClass", "value": "scene-dim", "at": 1.2 }]
  },
  "steps": [
    {
      "click": "#<key>-row-3", "inset": 120, "page": "<key of the screen it opens>",
      "leanSel": "#<key>-row-3 .name", "leanZ": 1.9,
      "cap": "<what this screen shows> <b><its point></b>.",
      "zoom": "#<key2>-panel-detail", "z": 1.35, "beforeZoom": 0.6, "zoomHold": 3.0,
      "mutate": [{ "sel": "#pg-<key2> .row:nth-child(n+3)", "act": "addClass", "value": "scene-dim", "at": 0.4 }],
      "hold": 1.4
    }
  ],
  "closing": [
    { "lines": ["<what the viewer just saw, said plainly>", "*<the argument, landing>"], "hold": 2.8, "lineGap": 0.9 }
  ],
  "mark": { "line": "<the brand's line>", "accentLine": "<the turn>", "url": "<domain>", "duration": 4 }
}
```

Field meanings are `engine/scene.mjs`'s; in short:

- `opening` — 2–3 text beats; a line starting `*` is the accent line. `consoleAt` pins the
  product's arrival (for a voiceover).
- `restOn` — per screen, the element the camera rests on (frame INSIDE the table, not around
  the app). `openZoom` — the first screen's ONE move; `out:false` holds it into the first
  click; `bandSafe` keeps a gentle push-in's header clear of the caption band.
- `steps` — each is a CLICK on an element of the screen on screen (`click`, a selector;
  `inset` = px from its left edge for the cursor tip) and the screen it opens (`page`, a
  replica key; the same key for a click that stays, like a filter). `leanSel`/`leanZ`: the
  lean before the click (every click is zoomed; a full-width row needs its own label and an
  explicit `leanZ` ~1.9). `zoom`/`z`/`frac`/`zoomHold`: the page's push-in. `mutate`: the
  page changing state — `addClass scene-dim` (quiet everything but the point), `hide`,
  `show`, `text`, `html`, `removeClass`, `style` — at `at` seconds after the page is read.
  `scroll` (+ `scrollFor`, `scrollTo`): scroll a scroll container while the camera holds.
- `frameAfter` — where the camera goes after a click in ONE move: `"stay"` (the result is in
  frame — light it in place), or a selector (straight to that framing, `frameZ` its zoom).
  Without it the camera pulls out to the page's rest (or the complete view with `wide`).
  Decide per method/10 "Deciding the camera" — never out-and-back-in.
- `closing` — 1–2 text beats after the product that state the payoff, answering the opening;
  then `mark`. The ending is written together with the opening.
- Holds: 1.5–2.5s a beat, 2.5–3.5s on the key zoom. Aim for 30–45s in all.
- A screen's own selected nav item is part of its replica, so the selection moves with the
  screen. A click opens only the screen that element opens in the product — clicking the
  "Findings" nav item opens the Findings screen.
