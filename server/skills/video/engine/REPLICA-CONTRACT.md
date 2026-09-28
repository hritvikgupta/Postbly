# Product screen replica contract

You are reproducing ONE screen of the brand's product as static HTML, faithfully —
exactly as `reference/redline-console-replica/CONTRACT.md` asks for a Redline page and
`method/06-console-replica.md` for a Stax page. Read both; this file is the same
contract with the source changed. Look at `reference/redline-console-replica/pages/*.html`
and `reference/stax-questions-console-replica/pages/*.html` for what a finished replica is.

## The source is the truth — for the UI

For Redline and Stax the source was the app's `.tsx`. Here it is the screenshot the user
uploaded and approved — `view_screen` shows it, with the text and position of every
element found on it. Transcribe the UI exactly: layout, navigation, every label, column
heading, chip, badge, icon position, divider, spacing, font size and weight, colour,
radius. If the screenshot has six columns, yours has six columns. This is a replica, not
an interpretation. Do not redesign, simplify, "improve", or abbreviate the screen, and
never add a column, a status or a feature the screenshot does not show.

## The data is the demo account

The rows, names, counts and dates are NOT copied from the screenshot: they come from
`replica/DEMO-DATA.md` (method/09), the fictional demo account written for the story —
populated, consistent across every screen, with the through-line row seeded where the story
needs it. Exactly as the Redline and Stax replicas render their demo accounts
(`reference/redline-console-replica/CONTRACT.md`, "The demo account").

## What you write

- `replica/replica.css` — the product's shared styles, once: fonts, the colour tokens as
  `:root` custom properties, and the classes the screens share (sidebar, nav item, page
  title, card, table, row, chip, button). Every screen uses it. Every selector in it is
  scoped under `.screen` so it cannot leak into the film around the product.
- `replica/pages/<key>.html` — one per screen, containing exactly one

      <section class="screen" data-screen="<key>"> … </section>

  Nothing else at the top level — no doctype, no `<html>`, no `<body>`, no `<link>`, no
  `<script>`. Screen-specific CSS goes in ONE `<style>` inside the section with every
  selector prefixed `.screen[data-screen="<key>"]`.

Each screen is the WHOLE screen of the product — its own sidebar and top bar included,
with the nav item for that screen shown selected, exactly as the screenshot shows it.

## The box

The stage is `stage.w × stage.h` (from `product_screens`; 1500 wide). Author at the
product's real CSS pixel sizes, as the screenshot shows them at that width — if the
screenshot is 3000px wide it was taken at 2x: halve every size. Fill the stage like the
real screen does. No horizontal scrollbar, no clipped glyphs, no row sliced in half at the
bottom edge. A list that would scroll shows the rows that genuinely fit and stops on a clean
row boundary — or sits in a scroll container (`overflow:hidden`) the scene can scroll.

## What the film needs from the markup

The scene names elements by CSS selector, so give them ids — this is what the console
build scripts inject (`#nav-<key>`, `#q-row-6`, `#s-tab-report`), written in directly:

- every nav item and tab: `id="<key>-nav-<name>"` / `id="<key>-tab-<name>"`
- every row the story might point at: `id="<key>-row-<n>"`, with a shared class (`row`)
- the page head, the table, each panel: `id="<key>-head"`, `id="<key>-table"`, `id="<key>-panel-<name>"`
- `data-pop` on each nav item (they pop in one by one when the product arrives)
- `data-arrive` on the page head and each row/card (they land with it)

## State

Static — no JavaScript, no animation, no interactivity. The loaded, POPULATED state, with the
demo account in it — never an empty state, even when the screenshot shows one ("0 results",
"No items yet", a flat chart): the screenshot gives the layout; DEMO-DATA.md fills it. A beat that changes state (a filter that really filters, a row that
really opens) is done by the scene's `mutate`, never by script in the page.

## Done means

`compare_replica` shows your render beside the screenshot and a person who knows the
product would call them the same screen: same layout, same text, same numbers, same
colours, same density. Fix and compare again until they would. Then build.
