# Console page contract

You are reproducing ONE page of the real Redline console as static HTML, faithfully.

## The source is the truth

The real page lives in `~/oqoqo/src/pages/<File>.tsx`. Read it properly before writing
anything. Transcribe real values — labels, column headings, copy strings, paddings,
font sizes, colours, border radii, empty states, chip wording. If a number looks
arbitrary in the source it is arbitrary in the product: keep it.
Shared tokens live in `~/oqoqo/src/App.css` (`:root`), and the tables are the
`RecordsTable` component in `~/oqoqo/src/components/beautiful-ui/RecordsTable.tsx`
with its stylesheet `~/oqoqo/src/bui.css` — a table replica must match that markup,
not an invented `<table>`.

Do not redesign, simplify, "improve", or abbreviate the page. If the real page has six
columns, yours has six columns. This is a replica, not an interpretation.

## What you write

Exactly one file: `~/redline-ad/console/pages/<key>.html`, containing exactly one

    <section class="page" data-page="<key>"> … </section>

Nothing else at the top level — no doctype, no <html>, no <body>, no <link>.

## Styling rules

- `console.css` is already loaded. USE ITS CLASSES AND VARIABLES: `.card`, `.page-title`,
  `.page-sub`, `.solid-btn`, `.ghost-btn`, `.icon-btn`, `.linkish`, `.chip`, `.pill`,
  `.muted`, `.records-*` (the whole records grid), and the `--paper/--card/--sunken/
  --ink/--ink-soft/--muted/--hair/--accent/--green/--amber/--blue/--intent/--radius`
  custom properties. Read `console/console.css` first — it is transcribed from
  `App.css` and `bui.css`, so those classes ARE the real styles.
- Page-specific CSS goes in ONE `<style>` inside your section, with every selector
  prefixed `.pg-<key>` so it cannot leak into another page. Never restyle a shared class.
- **Author at the app's REAL CSS pixel sizes.** Do not double or scale anything —
  a 13px font is `13px`. The video scales the whole stage later with one transform.
- Colours come from the variables. Never hardcode a hex that already has a token.

## The box you have

The stage is **1500 x 1000**. Inside an agent there are TWO rails — the main rail is
214px and the agent rail is 206px — so `.main` is **1080px**, the page inner width is
**1032px**, and a records table's scroll box measures **1030px**. A workspace page (one
rail only) gets **1286px** / **1238px** / **1236px** respectively. The crumb bar takes
56px, leaving about **900px** of height. Fill it like a real app page does.

Measure, do not assume: build the page (`node build.mjs <key>`) and read
`.records-scroll`'s own `clientWidth` in a browser. Better still, give the `<col>`s
percentages of the asked-width sum rather than pixels — then the table ends flush at any
stage rounding, which is what the component's own `fitColumns()` does at runtime.
Content must not overflow: no horizontal scrollbar, no clipped glyphs, no row sliced in
half at the bottom edge. If the real page would scroll, show the number of rows that
genuinely fit and stop on a clean row boundary.

Records tables fit their container exactly — that is the whole point of the width
fitting in `RecordsTable.tsx`. A replica must end flush with its container, with no
empty trailing column.

## State

Static — no JavaScript, no animation, no interactivity. Render the page in its
**loaded, populated** state (traffic has been captured, scans have run), not empty and
not loading.

## The demo account — use these consistently

- Project **My first project**, user **hritvik2920**, plan **Free · 0/100 runs**.
- Five connected agents, all real frameworks, named as the product names them:
  **Agno — learning support agent**, **CrewAI — e-commerce support**,
  **Pydantic AI — bank support**, **LangChain — device support state machine**,
  **Vercel AI SDK — e-commerce support**.
- The agent the story follows is **Agno — learning support agent**: worker offline,
  framework `agno`, pinned version `65a01e453d`, a change detected 17h ago with
  **2 high · 6 medium · 2 low**, 7 tools, 10 findings, 1 change, 8 scans.
- Its guard: **off**, flag at 0.5, lock at 0.9, **149 flagged · 133 locked**, last
  caught 2d ago.
- Its policies: **9 enforced · 9 total · 3 hits**, 5 quantifiable and 4 contextual.
- Workspace totals: **239 experiments · 200 runs · 54% pass rate · 1 agent connected**.
- Severity colours: critical `#ef4e68`, high `#c96a2e`, medium `#8a6114`, low `#71717a`,
  clean `#1c7a44`. Violations are the accent pink; intents are the one purple
  (`--intent`). Never swap those two meanings.
- Security packs: **16 packs, 11,204 adversarial cases**.

Keep every figure internally consistent with those.

## Done means

The file exists, is valid HTML, uses the shared classes, fits the box, and a person who
knows the real page would call it the same page. Report the file path and anything in
the real page you could not reproduce.
