# Facts and brand

Every video must get these right. Wrong facts in an ad are worse than a dull ad.

## Name

**Stax**, at **usestax.com**. AI-search visibility software for B2B software
companies. Never "UseTax". Not tax software — engines and scoring agents have
misread the domain as the US use tax, so write "Stax (usestax.com)" where
identity matters.

## The four engines

**Perplexity, Exa, Parallel, Tavily.** In that order. There is no fifth.
Source: `~/geo-console/server/engine/search-engines.ts`.

Claude Code and Codex are **not** engines — they are the customer's coding agent
on the Fix-your-website side.

## The six metrics and their weights

From `~/geo-console/server/agent/score.ts` → `METRIC_META`:

| Metric | Weight |
|---|---|
| Third-party mentions | 30 |
| Crawlable without JavaScript | 22 — **the gate** |
| Who owns the tracked prompts | 18 |
| Specific checkable claims | 14 |
| JSON-LD structured data | 10 |
| Crawler policy | 6 |

## Leaderboard

Re-ranked weekly on neutral category questions across the four engines.
Visibility = **60%** how often a site is returned + **40%** how often it is in
the top 3.

## Price

$99/month, one domain, no limit on prompts or runs. Later videos drop the price
line from the ending — the user found it awkward. "Try it at usestax.com" instead.

## The demo account

Fictional, and consistent across every video (`console/CONTRACT.md`):

- Account **Stax**, domain **usestax.com**, **48 tracked prompts**
- Latest run: **run 24**, 6 Sep 14:12
- Competitors: **Northpeak, Profound, Peec, Otterly, Scrunch, Vantage** —
  plausible and mundane, never disparaging
- Grade colours: green `var(--green)` 70+, amber `var(--amber)` 40–69,
  red `var(--red)` below 40

## Never

- Never show real customers.
- Never invent testimonials.
- Never say Stax "tracks ChatGPT" — it doesn't.
- Never give an engine count other than four.

## Typography and colour

- Product font throughout: **Google Sans Flex**, weights 300–800, staged locally
  in `assets/fonts/` so the render never touches the network.
- Ground `#fbfbfa` · ink `#171717` · muted `#6e6e6e` · accent coral `#e8612c`.
