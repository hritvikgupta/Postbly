# Console page contract

You are reproducing ONE page of the real Stax console as static HTML, faithfully.

## The source is the truth

The real page lives in `~/geo-console/src/pages/<File>.tsx`. Read it properly before
writing anything. Transcribe real values — labels, column headings, copy strings,
paddings, font sizes, colours, border radii, empty states, chip wording. If a number
looks arbitrary in the source it is arbitrary in the product: keep it.
Shared tokens and helpers are in `~/geo-console/src/ui/theme.ts`.

Do not redesign, simplify, "improve", or abbreviate the page. If the real page has six
columns, yours has six columns. This is a replica, not an interpretation.

## What you write

Exactly one file: `compositions/console/pages/<key>.html`, containing exactly one

    <section class="page" data-page="<key>"> … </section>

Nothing else at the top level — no doctype, no <html>, no <body>, no <link>.

## Styling rules

- `console.css` is already loaded. USE ITS CLASSES AND VARIABLES: `.card`, `.th`,
  `.td`, `table.t`, `.t-title`/`.t-display`/`.t-head`/`.t-lead`/`.t-body`/`.t-small`/
  `.t-label`, `.rule`, `.mono`, `.chip`, `.btn-primary`, `.btn-ghost`, `.input`,
  `.codebox`, and the `--ink/--muted2/--line/--accent/--green/--amber/--red/...`
  custom properties. Read `compositions/console/console.css` first — it is
  transcribed from `theme.ts`, so those classes ARE the real styles.
- Page-specific CSS goes in ONE `<style>` inside your section, with every selector
  prefixed `.pg-<key>` so it cannot leak into another page. Never restyle a shared class.
- **Author at the app's REAL CSS pixel sizes.** Do not double or scale anything —
  a 14px font is `14px`. The video scales the whole stage later with one transform.
- Colours come from the variables. Never hardcode a hex that already has a token.

## The box you have

The page content area is **1254px wide** and about **710px tall** (the rail is 218px,
main has 24px side padding, and the sticky header takes ~90px). Fill it like a real
app page does. Content must not overflow: no horizontal scrollbar, no clipped glyphs,
no row sliced in half at the bottom edge. If the real page would scroll, show the
number of rows that genuinely fit and stop on a clean row boundary.

## State

Static — no JavaScript, no animation, no interactivity. Render the page in its
**loaded, populated** state (a real run has completed), not empty and not loading.

## The demo account — use these consistently

- Account: **Stax**, domain **usestax.com**, 48 tracked prompts.
- Latest run: **run 24**, 6 Sep 14:12.
- The four engines, in this order and no others: **Perplexity, Exa, Parallel, Tavily**
  (`server/engine/search-engines.ts`). There is no fifth engine. Claude and Codex are
  NOT engines here — they are the customer's coding agent on the Fix-your-website side.
- The six metrics and their real weights (`server/agent/score.ts` → `METRIC_META`):
  Third-party mentions 30 · Crawlable without JavaScript 22 (the gate) · Who owns the
  tracked prompts 18 · Specific checkable claims 14 · JSON-LD structured data 10 ·
  Crawler policy 6.
- Grade colours: green `var(--green)` at 70+, amber `var(--amber)` 40-69, red
  `var(--red)` below 40.
- Competitor names, when a page needs them: Northpeak, Profound, Peec, Otterly,
  Scrunch, Vantage. Plausible and mundane. Never disparaging.

Keep every figure internally consistent with those.

## Done means

The file exists, is valid HTML, uses the shared classes, fits the box, and a person who
knows the real page would call it the same page. Report the file path and anything in
the real page you could not reproduce.
