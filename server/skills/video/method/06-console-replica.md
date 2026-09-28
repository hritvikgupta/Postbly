# The console replica

The full rules live in `videos/<name>/console/CONTRACT.md` — copy it into any new
video project. This is the summary plus the parts that bite.

## The source is the truth

The real page is `~/geo-console/src/pages/<File>.tsx`. Read it before writing
anything. Transcribe real labels, column headings, copy strings, paddings, font
sizes, colours, radii, empty states, chip wording. Shared tokens are in
`~/geo-console/src/ui/theme.ts`.

> If the real page has six columns, yours has six columns. This is a replica,
> not an interpretation.

## One file, one section

```html
<section class="page" data-page="search"> … </section>
```

Nothing else at top level — no doctype, no `<html>`, no `<body>`, no `<link>`.

## Styling

- `console.css` is already loaded and is transcribed from `theme.ts`, so its
  classes **are** the real styles: `.card`, `.th`, `.td`, `table.t`, `.t-title`,
  `.t-display`, `.t-head`, `.t-lead`, `.t-body`, `.t-small`, `.t-label`, `.rule`,
  `.mono`, `.chip`, `.btn-primary`, `.btn-ghost`, `.input`, `.codebox`, and the
  `--ink / --muted2 / --line / --accent / --green / --amber / --red` variables.
- Page CSS goes in **one** `<style>` inside the section, every selector prefixed
  `.pg-<key>`. Never restyle a shared class.
- **Author at real CSS pixel sizes.** A 14px font is `14px`. The video scales the
  whole stage later with one transform.
- Never hardcode a hex that already has a token.

## The box

Content area is **1254px wide × ~710px tall** (rail 218 + 24px padding each side;
sticky header ~90px). The composition stage is therefore **1520px** wide.

No horizontal scrollbar, no clipped glyphs, no row sliced in half. If the real
page would scroll, show the rows that genuinely fit and stop on a clean row
boundary.

## State

Static. No JavaScript, no animation, no interactivity. Render the **loaded,
populated** state — a real run has completed. Not empty, not loading.

## Pages already built

`stax-questions/console/pages/` has: `billing · chat · evals · leaderboard ·
metrics · overview · prompts · search · settings · skills · traffic`.

Reuse them. Check the real `.tsx` hasn't changed since.

## Build scripts

One per video, `console/build-<name>.mjs`. It inlines the replica pages and
injects the ids the timeline needs (`#nav-<key>`, `#v-<key>`, `#cursor`, `#cam-o`,
`#cam-i`, plus per-element ids like `#q-row-6`, `#s-ep-1`, `#s-tab-report`).

Every injection goes through `once()` or `first()` so a changed replica fails the
build loudly instead of silently animating nothing.
