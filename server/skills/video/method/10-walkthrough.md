# The walkthrough — clicks that fill the product with data

A product video is a walkthrough: the viewer watches the product being used, and every
click DOES something they can see. This is the grammar for any product, any screen.

## The shot, around every click

The table below is the full sequence; use only the moves the moment needs (see "Deciding
the camera").

1. **Complete view.** The screen arrives whole — the viewer sees where they are (its
   navigation, its title, its layout). Hold 1.2–1.8s.
2. **Zoom in on what is about to be clicked** — a button, a tab, a row, a search box
   (`leanSel` + `leanZ` ~1.8–2.2). The cursor arrives while the camera leans in.
3. **Click.** Press, ring.
4. **The result fills with data while the camera is still in** — `mutate` with `on:"click"`:
   rows `fill` in one after another, a figure `count`s up, a panel shows, a status changes.
5. **Zoom out to the complete view** (`wide: true`) — the whole result, so the viewer sees
   what the click produced across the screen.
6. **Zoom in on the one part of the result that matters** (`zoom` + `z`), with everything
   else dimmed a second after it settles (`addClass scene-dim`). Hold to read.
7. Pull back and go to the next click.

## Deciding the camera — move only when you must

Zooming out and back in to point at something that was already on screen is the most
common mistake. Before every camera move ask where the NEXT thing to show is:

| The next thing is… | The camera… | In `scene.json` |
|---|---|---|
| already in the frame (the story row is one of the rows you are framed on) | does NOT move — light it in place: dim the others | `frameAfter: "stay"`, `mutate … addClass scene-dim` |
| on this screen, below or above the view (further down a list) | stays still; the LIST scrolls to it | `scroll: "<scroll container>"`, `scrollTo` |
| where the click's result appears (the table that just filled) | goes straight there in ONE move from the lean | `frameAfter: "<selector>"`, `frameZ` |
| the whole screen changed (a new page, a layout that is new everywhere) | pulls out to the complete view | `wide: true` |

- Never zoom out only to zoom back in on something that was inside the first frame.
- Never two moves where one reaches the same framing.
- A complete view is for when the WHOLE screen is the news (a new page arrived, a click
  changed everything); a result that lands in one place is shown where it lands.
- Dimming is not a camera move: it is how you point inside a frame you already have.

## Every click produces data — no matter what

Whatever the screenshot shows AFTER a click is not the limit. A button like "Run", "Search", "New", "Refresh", "Generate", a tab, a filter chip or a row always leads
to a FILLED result in the film:

- The screenshot shows the screen empty ("0", "No results yet", "Nothing matches", a flat
  chart)? Then that screen is the BEFORE state. Build the AFTER state in the same replica
  page, hidden until the click: the rows, cards, chart points, counts and messages the click
  would produce, using the product's own components as the approved screenshots show them
  (its table rows, chips, chart, cards), filled from `replica/DEMO-DATA.md`.
- The click opens a detail? It opens populated — the fields, the conversation, the evidence.
- A search box? The query appears in it (`text`) and the results `fill`.
- A counter or chart tied to the result? It `count`s to the new figure; the chart's bars or
  points `fill`.

The data is the demo account (method/09): plausible, mundane, consistent everywhere it
appears, with the story's one item seeded in it so the zoom-in has something to land on.

## In the replica

Put the after-state content in the page with a class the scene can name (e.g. every result
row has class `fr`, inside `#<key>-results`), and give the empty-state message an id so the
click can `hide` it. The engine hides `fill` targets from the start of the film, so the
page reads as before-the-click until the press.

## In `scene.json`

```json
{
  "click": "#<key>-run", "page": "<key>", "inset": 40,
  "leanSel": "#<key>-run", "leanZ": 2.0,
  "cap": "<what the click does> <b><its point></b>.",
  "wide": true,
  "mutate": [
    { "sel": "#<key>-empty", "act": "hide", "on": "click" },
    { "sel": "#<key>-results .fr", "act": "fill", "on": "click", "at": 0.1 },
    { "sel": "#<key>-count", "act": "count", "value": "<n>", "on": "click", "at": 0.1, "dur": 1.4 },
    { "sel": "#<key>-results .fr:not(#<key>-row-<story>)", "act": "addClass", "value": "scene-dim", "at": 0.9 }
  ],
  "zoom": "#<key>-row-<story>", "z": 1.9, "zoomHold": 2.4, "hold": 1.0
}
```

- `on:"click"` — lands at the press; without it the change lands once the page is read.
- `fill` — shows the matched elements one after another (`stagger`, default 0.09s).
- `count` — ticks the element's number from `from` (default 0) to `value`, keeping its format.
- `wide: true` — the pull-out after the click goes to the complete view of the screen.

## Checks before render

- Does every click produce visible data in the frames right after it?
- Is there a complete view after each click that changed the screen?
- Is there any frame showing an empty state? There must not be.
