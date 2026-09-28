---
workflow: product-launch-video
flow: automation
storyboard: no
message: "Your buyers ask an AI which tool to use. Stax shows you what it answered, and what to change."
destination: youtube
aspect: 1920x1080
language: en
audience: "Founders and marketing/growth leads at SaaS companies whose buyers now shortlist tools by asking an AI agent, and who have no idea whether they are named, cited, or described correctly."
length: 45s
angle: proof
voiceover: none
---

## Intent

Stax is AI-search visibility software. It reads a company's own site, docs and
changelog, generates the buyer prompts a real person would ask, runs each one
through four AI search engines, and records four things per prompt/engine pair:
was the company mentioned, where did it rank among sources, how was it
described, and was it cited. Alongside that it scores the site itself on six
weighted metrics, each one its own agent run with the evidence kept.

The ad has one job, and it is the same job the product has: **close the loop**.
Anyone can sell a visibility dashboard. Only this product hands the findings to
the customer's own coding agent through a scoped key, lets it ship the fix, and
then goes back and rescores the live site to see whether the number actually
moved. Deployment is not improvement. The rescore is the proof.

Tone matches `~/redline-ad/videos/redline-launch`: calm, ruled, editorial.
Engineering-tool sobriety, not startup gloss. Short declarative sentences, no
exclamation, no "revolutionary", no "10x".

## Assets

Nothing is invented. Every surface in this video already exists as markup:

- `~/geo-console/src/ui/theme.ts` — the design tokens. bg `#FBFBFA`, surface
  `#FFFFFF`, line `#E8E8E6`, ink `#171717`, muted `#6E6E6E`, faint `#8A8A8A`,
  one accent `#E8612C`, meaning colours green `#1E8F76` / amber `#C98A3E` /
  red `#C0392B`. Cards are `1px solid #E8E8E6` at `border-radius: 9px`.
  Type: `Google Sans Flex` for everything, `IBM Plex Mono` for figures, ids
  and URLs only.
- `~/geo-console/src/pages/Overview.tsx` — the six headline cards
  (Prompt appearances · Visibility score · Citation rate · AI visibility score ·
  Site GEO score · Runs measured), each a label, a mono figure, a grey note.
- `~/geo-console/src/pages/SearchEngines.tsx` — the four-panel engine view.
  `ENGINE_ORDER = ['perplexity','exa','parallel','tavily']`, labels
  Perplexity · Exa · Parallel · Tavily, colours `#1F1F1F` / `#2A9D82` /
  `#6B7A8F` / `#C98A3E`. Each panel: a status dot, the engine name, a mono
  `done/total`, then chat bubbles — the question right-aligned in ink, the
  answer left-aligned on white, followed by a numbered results list where each
  row is an index, a link-coloured title, a mono url, on a 2px left rule.
- `~/geo-console/src/pages/Skills.tsx` — "Fix your website": Connect your
  coding agent, the scoped key, and the live task board read from the two most
  recent runs.
- `~/geo-console/src/lib/state.ts` — the real console nav, in order: Overview ·
  Metrics · Search engines · Leaderboard · Fix your website · Agent traffic ·
  Ask agent · Evals · Prompts · Settings · Billing.
- `~/geo-console/server/agent/score.ts` — `METRIC_META`, the six metrics and
  their real weights.
- `https://usestax.com` — the live site, for capture, the wordmark and the mark.

## Customizations

- **Rebuild the console in HTML at 2x, do not use flat screenshots.** Same rule
  as `~/redline-ad/videos/redline-launch`, and here it is also the only option:
  every console page is behind a login, so `hyperframes capture` cannot reach
  it. The stage is built at double the app's real dimensions so a push-in walks
  toward 1:1 rather than magnifying a blurry plate. Capture reaches the public
  landing page only, and that is what it is used for.
- **Animate state, not opacity.** Engine panels really tick through their
  prompts, a metric row really resolves from unread to a score, a task really
  moves open to done, the rescore figure really changes. Use `display` and
  `textContent` so layout reflows the way the app does; fades are polish on
  top, never the mechanism.
- **The four engines answer differently.** They are four different retrieval
  APIs and the panels must not read as four copies of one answer. Perplexity
  returns prose with citations; Exa, Parallel and Tavily return ranked results.
- GSAP for the timeline, seek-safe, as in the sibling projects.
- The stage sits inset on a mat with its own rule, never bled to the frame edge.
- No voiceover. Text cards carry it, as the sibling projects do.

## Notes

- **Four engines, not five.** The product tracks Perplexity, Exa, Parallel and
  Tavily — `server/engine/search-engines.ts` and `src/lib/types.ts` both define
  `SearchEngineId` as exactly those four, and the console's own nav says so.
  Several marketing pages still claim five including Claude and Codex. That
  copy is wrong; the video states the four that are real. Claude Code and Codex
  appear in this video only in their true role, as the customer's coding agent
  on the fix side.
- Every number stated must be true: six metrics weighted 30 / 22 / 18 / 14 /
  10 / 6, "Crawlable without JavaScript" is the gate, one plan at $99 per
  month with unlimited prompts and unlimited runs, one domain per account.
- **No customer logo wall.** There are no customers to show, and a strip we
  cannot fill is the one thing in an ad that reads as a lie.
- No neon, no gradient wash, no glassmorphism, no drop shadow. The console is
  paper, hairlines and one orange; radius is 9px on cards and nothing else.
- The accent is rationed: the rule down a lead passage, one selected row, the
  wordmark. Never a coloured button, never a wash.
- No em dashes anywhere in on-screen copy. The site had them stripped
  deliberately and the video follows.
- Reference build for technique only: `~/redline-ad/videos/redline-launch`. Do
  not copy its palette, its type or its story. That is Redline's brand.
