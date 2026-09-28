---
format: 1920x1080
duration: 44s
message: "Your buyers ask an AI which tool to use. Stax shows you what it answered, and what to change."
arc: "The ask → The answer without you → What Stax measures → The fix loop → The rescore"
audience: "Founders and growth leads at SaaS companies whose buyers now shortlist tools by asking an AI agent."
mode: autonomous
music: none
frames: 8
narration: none
---

# Stax — storyboard

**44s · 16:9 · no voiceover.** Type and interface only, as in the two sibling
builds. Design system: `frame.md` (code-editorial, remixed onto the product's
own tokens). Every console surface is rebuilt in HTML at 2x from the real
components in `~/geo-console/src` — never a flat screenshot. The only captured
material used is the public landing page's wordmark and mark.

## The argument, in one line

Three acts. **The question your buyer actually asks** → **the machine that
measures the answer** → **the receipt that the fix worked.**

An ad for a measurement product has one job: prove the number is a recording,
not an estimate. So the piece ends not on a dashboard but on a **rescore** — the
same metric measured again against the live site after a coding agent shipped
the fix. Deployment is not improvement. The rescore is the only frame in the
video that proves anything, and everything before it exists to set it up.

## The through-line

One buyer prompt, `"Best way to audit citations an agent used to answer"`, is
carried from Frame 1 to Frame 7. It is a real row in the product's own tracked
prompt table (`src/pages/Landing.tsx` → `promptRows`), and it is the row that
reads `not named · 0% SOV`. It opens the video as a question with no answer for
you, and closes it as a row that has changed. Nothing else recurs.

## Facts this video is allowed to state

- Four engines, named: **Perplexity · Exa · Parallel · Tavily**
  (`server/engine/search-engines.ts`). Not five. Not Claude, not Codex.
- Six metrics and their real weights: Third-party mentions **30** · Crawlable
  without JavaScript **22** (the gate) · Who owns the tracked prompts **18** ·
  Specific checkable claims **14** · JSON-LD structured data **10** · Crawler
  policy **6** (`server/agent/score.ts` → `METRIC_META`).
- Four things recorded per prompt/engine pair: **mention · rank · tone ·
  citation**.
- One plan: **$99 per month, unlimited prompts, unlimited runs, one domain**.
- Claude Code and Codex appear once, in their true role: the customer's own
  coding agent on the fix side, connected with a scoped key.

## Video direction

**Palette system** — from `frame.md`, never invented. `cream #FBFBFA` is every
stage ground, and it is the app's real page ground. `ink #171717` is all reading
type; ink at 55% is chrome, labels and mono notes. A `hairline` at ink@12% is
every rule, every table edge, every card border: this video has no shadow
heavier than the pack's one warm card lift, and no fill where a hairline will
do. `tile #F9DED4` is the half-step warm surface content gathers on. `navy
#181615` is the code surface and appears in exactly one frame (6). `coral
#E8612C` is the product's one voltage and appears **six times in the whole
video** — the ✱ kicker spike in Frame 1, the `0 of 4` verdict in Frame 2, the
two-beat claim's second line in Frame 3, the `GATE` chip in Frame 5, the scoped
key in Frame 6, and the mark in Frame 8. Frame 7 has no coral at all, which is
what makes its green landing read. A seventh use means one of those was not
load-bearing.

**Type by role** — display ramp for the three text cards only (Frames 1, 3, 7).
Everything inside a console surface uses the pack's `body` / `card-title` /
`mono-label` roles, because that is what the real product uses: sentence case,
one step of weight, never capitals. `kicker` (IBM Plex Mono, uppercase, tracked)
is the eyebrow and the only tracked type in the film. Every figure, id, url,
count and score is mono — the console's own rule, and it is what makes the
numbers read as recordings.

**Motion grammar + reveal model** — long-tail `power3`; smooth over bouncy,
always. There is no voiceover, so reveals pace to the **beat** rather than to a
spoken line: each frame carries its own cadence and each Scene window reveals
exactly one idea. Nothing is ever dumped at t=0 — at t=0 a frame shows only its
first idea. The console frames follow one rule above all: **animate state, not
opacity.** A row really resolves from `unread` to a score, a counter really
counts, a task really moves open to done, layout really reflows. Opacity is
polish laid on top of a real state change, never the change itself.

**Camera** — one camera, held low. A slow push-in is allowed only where the
frame's payload is a single figure (Frames 5 and 7). Every other frame is
locked; the console does the moving. No drift, no breathing, no back-half pan.

**Rhythm / held-frame allocation** — Frames 1, 3 and 8 are the quiet ones and
are allowed to end still. Frames 2, 4, 5 and 6 are the working frames and keep
resolving into their final second. Frame 7 is the climax and is deliberately the
stillest working frame in the film: one number changes, and the frame then
holds on it. A held read beats bad motion.

**The stage** — every console surface is rebuilt in HTML at 2x the app's real
dimensions, then placed on the cream ground inset within its own hairline mat.
It is never bled to the frame edge and never shown as a flat screenshot. A
push-in therefore walks toward 1:1 instead of magnifying a blurry plate, and the
interface reads at its normal size rather than like a browser at 50% zoom. Where
a value looks arbitrary in a composition it is because it is arbitrary in the
product.

**Caption band** — captions are disabled, but the bottom 17% of every frame
stays clear regardless, so the film keeps one bottom edge.

**Negative list** — no nav chrome that is not the product's own rail, no
scrollbars, no browser frame, no real OS cursor. No neon, no gradient wash, no
glassmorphism, no drop shadow, no bokeh, no purple-blue "AI" gradient. No
customer logo wall. No capitals outside the mono kicker. No em dashes in any
on-screen string. And both motion failure modes are banned by name: **slideshow**
(everything on screen by 25%, then frozen) and **screensaver** (elements
floating independently of any beat).


---

## Frame 1 — The ask

- scene: A buyer's real question types onto bare paper. No product yet.
- duration: 5s
- transition_in: cut
- type: hook
- blueprint: prompt-type-submit-generate
- status: animated
- poster: 3.4s
- src: compositions/frames/01-ask.html
- asset_candidates: none

Open cold on the thing the viewer has never seen: the sentence their buyer
typed into an AI instead of into Google. Coral kicker `✱ A BUYER, JUST NOW`.
The prompt types live, caret and all, in ink on cream. It submits. Nothing
answers yet — the cut comes on the submit, which is what makes Frame 2 land.

No brand, no logo, no claim. The hook is the question.

- persuasion: Curiosity gap
- beat: the question
- blueprint: prompt-type-submit-generate (Adapt)
- focal: the typed prompt line
- roles: none (type only)

Adapt: keep the signature type-into-a-real-input-then-submit move, but the clip
cuts AT the submit and the answer is withheld — the ask itself is the show. The
input is a bare ruled field on cream, not a product input, because the product
does not exist yet at this point in the film.

Scene 1 (0.0-0.9s): cream ground, empty. The coral kicker-spike `✱ A BUYER, JUST NOW` types on with its caret, upper-left of a centred column, mono, tracked — type-on with caret → `discrete-text-sequence` + `context-sensitive-cursor`. Nothing else exists. Centred column at ~62% of frame width, 2 depth layers (ground, type).
Scene 2 (0.9-3.4s): a single hairline rule draws left-to-right beneath the kicker, then the buyer's prompt types into it in ink at display scale, caret blinking, at human cadence: `Best way to audit citations an agent used to answer` — type-on with caret → `discrete-text-sequence`, rule draws → `svg-path-draw`. The line wraps to two lines; the caret holds at the end. Still centred, now ~70% of frame.
Scene 3 (3.4-4.3s): the caret stops blinking and a small mono `↵` chip presses and releases at the line's end — button press → `press-release-spring`. On the release the whole column steps up ~one line-height and the rule beneath it thickens by a hair. That is the submit.
Scene 4 (4.3-5.0s): held, still, answered by nothing. The caret is gone; the prompt sits alone above its rule and reads. The hold is the beat — the cut into Frame 2 arrives while the viewer is still waiting for an answer.


## Frame 2 — Four answers. None of them yours.

- scene: Four engine columns answer at once; every answer names somebody else.
- duration: 6s
- transition_in: cut
- type: pain_point
- blueprint: grid-card-assemble
- status: animated
- poster: 4.6s
- src: compositions/frames/02-answers.html
- asset_candidates: none
- handoff_out: the prompt line holds pinned at the top of frame, x=160 y=118, scale 1, opacity 1, static — Frame 3 receives it in the same place before dissolving it.

The submitted prompt pins to the top. Four columns build beneath it in the
console's real engine order and real colours: Perplexity `#1F1F1F`, Exa
`#2A9D82`, Parallel `#6B7A8F`, Tavily `#C98A3E`. Each fills with its own kind
of answer, because they are four different APIs and must not read as four
copies: Perplexity writes prose with inline citations; Exa, Parallel and Tavily
return ranked, numbered result rows with mono urls.

The pain is delivered by absence, not by a caption. The viewer reads four
answers and finds a competitor in each. Then one mono line resolves under the
row, the product's own verdict for that prompt: `you: not named · 0 of 4 ·
0% SOV`. That line is the whole problem, and it is the last thing on screen
before the cut.

- persuasion: Pain by absence
- beat: four answers, a competitor in each
- blueprint: grid-card-assemble (Adapt)
- focal: the four engine columns
- roles: none (rebuilt UI)

Adapt: keep the staggered self-assembling array signature, but the four tiles
are live panels that keep filling after they land, and the array is four
columns rather than a grid. The payoff is not the assembled array; it is the
one mono verdict line that resolves under it.

Scene 1 (0.0-0.8s): the prompt from Frame 1 is already pinned at the top of frame on its hairline, inherited in place. Beneath it the ground clears and four column mats draw their hairlines in from left to right, empty — sequential reveal → `dynamic-content-sequencing`. Full-width strip across the top 78%, 3 depth layers (cream ground, column mats, content).
Scene 2 (0.8-2.2s): the four headers resolve in order, each a status dot then the engine name then a mono counter — `Perplexity` in ink2, `Exa` in green, `Parallel` in slate, `Tavily` in amber, the console's own four colours. Each dot starts hollow and fills as its column begins. Per-column stagger, not simultaneous → `dynamic-content-sequencing`.
Scene 3 (2.2-4.2s): the four answers arrive in their four different shapes, and this is the point of the frame. Perplexity writes prose, word-chunked, with two inline mono citation chips. Exa, Parallel and Tavily each fill a numbered result list, row by row, each row an index, a link-coloured title, a mono url, on a 2px left rule — rows arrive on a per-row beat → `dynamic-content-sequencing`. Competitor names are readable in all four; the viewer's own name is in none.
Scene 4 (4.2-5.3s): every column finishes and its counter locks. A hairline draws across all four, and the verdict resolves under it in mono, in coral, one segment at a time: `you: not named` then `· 0 of 4` then `· 0% SOV` — hard-cut segment reveal → `discrete-text-sequence`.
Scene 5 (5.3-6.0s): held. Nothing moves except the four status dots, which stay lit. The verdict reads. This is the problem stated without a single adjective.


## Frame 3 — So measure it.

- scene: The claim lands, then the console assembles under it.
- duration: 6s
- transition_in: crossfade
- type: product_intro
- blueprint: kinetic-type-beats
- status: animated
- poster: 4.8s
- src: compositions/frames/03-claim.html
- asset_candidates: none
- handoff_in: the pinned prompt line arrives at x=160 y=118, scale 1, opacity 1, static, and dissolves over the first 0.6s as the claim builds in the cleared centre.

The message, in the product's own plain register, built in two beats:
**"Stax records what AI search says about you."** then **"And what to change so
it says something better."** No exclamation, no adjective.

Then the claim lifts to a corner and the console arrives beneath it at 2x — the
real left rail in the real order (Overview · Metrics · Search engines ·
Leaderboard · Fix your website · Agent traffic · Ask agent · Evals · Prompts),
and the Overview's six headline cards populating one after another with their
real labels: Prompt appearances · Visibility score · Citation rate · AI
visibility score · Site GEO score · Runs measured.

This is the reverse-iceberg beat: the value claim is on screen before a single
feature is explained.

- persuasion: The promise
- beat: value claim, then the surface that delivers it
- blueprint: kinetic-type-beats (Adapt)
- focal: the two-line claim, then the Overview card row
- roles: none (rebuilt UI)

Adapt: keep the statement-builds-across-beats signature, but instead of a
spring-pop payoff the claim demotes itself to a corner label and hands the
frame to the console. The demotion IS the payoff: the claim stops being a
headline and becomes the thing the product is titled with.

Scene 1 (0.0-0.7s): the inherited prompt line dissolves from its pinned position as the centre clears. Nothing replaces it yet — one beat of empty cream. 2 depth layers.
Scene 2 (0.7-2.0s): the claim's first line builds per-word, centred, display scale, ink: `Stax records what AI search says about you.` — per-word staggered reveal → `dynamic-content-sequencing`. Centred, ~66% of frame.
Scene 3 (2.0-3.1s): the second line builds beneath it on the same cadence, its final clause in coral: `And what to change so it says something better.` — per-word staggered reveal → `dynamic-content-sequencing`.
Scene 4 (3.1-4.3s): the two lines shrink and travel together to the upper-left as a small ink label while the console scales up from beneath them into the vacated centre — the two hand off at one shared centre → `scale-swap-transition`. The console arrives as its real left rail plus an empty content well, the rail's nine items already in their real order.
Scene 5 (4.3-6.0s): the Overview's six headline cards populate the well left to right, each landing its label first and its mono figure a beat later, the figure arriving whole the way the real page renders it — staggered reveal → `dynamic-content-sequencing`. Real labels, in the app's order: Prompt appearances · Visibility score · Citation rate · AI visibility score · Site GEO score · Runs measured. Asymmetric 22/78 (rail / well), 3 depth layers. The row is still filling at the cut.


## Frame 4 — Every prompt, through four engines.

- scene: The engine panels run for real, question then answer then numbered sources.
- duration: 7s
- transition_in: cut
- type: feature_showcase
- blueprint: agent-progress-theater
- status: animated
- poster: 5.2s
- src: compositions/frames/04-engines.html
- asset_candidates: none

The longest frame, and the product's signature surface. The four panels from
Frame 2 return, now inside the console, doing the work rather than presenting a
result: each header carries a status dot, the engine name, and a mono `done/
total` that really counts up. A question bubble posts right-aligned in ink; the
answer container opens left-aligned on white; the numbered results list fills
row by row, each an index, a link-coloured title, a mono url, on a 2px left
rule.

Underneath, four small mono labels resolve one at a time — `mention` `rank`
`tone` `citation` — the four things recorded for every prompt/engine pair.
That is the beat's actual payload: not "we search", but "we record four
specific things, per engine, per prompt."

- persuasion: Mechanism, shown working
- beat: four engines running, four things recorded
- blueprint: agent-progress-theater (Reproduce)
- focal: the four running engine panels
- roles: none (rebuilt UI)

Scene 1 (0.0-1.0s): hard cut into the console with `Search engines` now the selected rail item, its coral marker set. The content well holds four empty panels at full height, their headers already showing a live dot and a mono `0/6` — the work is starting, not starting from nothing. Full-width strip, asymmetric 22/78, 3 depth layers.
Scene 2 (1.0-2.6s): a question bubble posts into each panel, right-aligned, ink fill, the console's own asymmetric corner — staggered per panel so they read as four machines, not one broadcast → `dynamic-content-sequencing`. Each panel's mono counter ticks `0/6` → `1/6` as its bubble lands → `counting-dynamic-scale`.
Scene 3 (2.6-4.6s): each answer container opens left-aligned on white beneath its question and fills with that engine's real answer shape — Perplexity prose with citation chips, the other three with numbered result rows arriving one row at a time on a 2px left rule → `dynamic-content-sequencing`. Counters keep climbing at their own independent rates, which is what sells them as four separate APIs. Layout reflows as each container grows; nothing fades in over a reserved gap.
Scene 4 (4.6-6.2s): a hairline draws across the foot of the well and four mono labels resolve along it, one at a time, on their own beats: `mention` `rank` `tone` `citation`. As each lands, the corresponding element in the nearest panel takes a brief marker emphasis — a competitor name for `mention`, a result index for `rank`, a phrase for `tone`, a url for `citation` → `css-marker-patterns`. This is the frame's real payload.
Scene 5 (6.2-7.0s): counters finish and lock at `6/6`. The four labels hold lit. Everything stills at once, which after six seconds of independent motion is itself the punctuation.


## Frame 5 — Six metrics. Weighted.

- scene: The six site metrics resolve from unread to scored, in weight order.
- duration: 5s
- transition_in: cut
- type: feature_showcase
- blueprint: dataviz-countup
- status: animated
- poster: 3.8s
- src: compositions/frames/05-metrics.html
- asset_candidates: none

Search says what the engines did; this says what the site gave them to work
with. Six rows, real names, real weights, in descending weight so the hierarchy
is the layout: Third-party mentions 30 · Crawlable without JavaScript 22 ·
Who owns the tracked prompts 18 · Specific checkable claims 14 · JSON-LD
structured data 10 · Crawler policy 6.

Each row resolves in turn from a grey `unread` to a scored figure that counts
up, taking the console's own grade colour (green at 70, amber at 40, red
below). `Crawlable without JavaScript` carries a coral `GATE` chip and is the
one that lands red — the video does not show a wall of green, for the same
reason the product does not.

One mono footnote under the card, in the product's own voice: `each metric is
its own agent run · evidence kept`.

- persuasion: Rigour, and one honest failure
- beat: six weighted metrics resolve, the gate fails
- blueprint: dataviz-countup (Adapt)
- focal: the `Crawlable without JavaScript` row
- roles: none (rebuilt UI)

Adapt: keep the count-up-is-the-argument signature and the push-in that lands
on one hero figure, but the chart is the product's own six-row weighted card
and the hero figure is a FAILING score, not a triumphant one.

Scene 1 (0.0-0.9s): hard cut, `Metrics` selected in the rail. Six rows draw their hairlines in from the top, each showing only its name and its mono weight — `30` `22` `18` `14` `10` `6` — in descending weight, so the hierarchy is the layout. Every score column reads a grey `unread`. Centred card at ~72% of frame, 3 depth layers.
Scene 2 (0.9-2.8s): the rows resolve top to bottom, one at a time, each `unread` replaced by a figure that counts up and takes its grade colour from the console's own thresholds — green at 70, amber at 40, red below → `counting-dynamic-scale`. The weight bar behind each figure fills on the same beat. Third-party mentions lands green, Who owns the tracked prompts lands amber, and the rows keep resolving underneath.
Scene 3 (2.8-3.9s): the `Crawlable without JavaScript` row resolves last and lands red at `34`, and a coral `GATE` chip spring-pops beside its name → `spring-pop-entrance`. A slow push-in begins toward that row → `coordinate-target-zoom`; the five rows above it pass out of frame as it travels.
Scene 4 (3.9-5.0s): the push settles with the failing row framed. One mono footnote resolves beneath the card: `each metric is its own agent run · evidence kept`. Held, still. The video shows a failure at its midpoint for the same reason the product does.


## Frame 6 — Hand it to your coding agent.

- scene: A scoped key goes into a terminal; the task board ticks itself off.
- duration: 6s
- transition_in: cut
- type: feature_showcase
- blueprint: transcript-scroll-artifact-reveal
- status: animated
- poster: 4.4s
- src: compositions/frames/06-fix.html
- asset_candidates: none

The half of the product that changes the site rather than measuring it, and the
only claim here no competitor can copy. Split stage: on the left the real
Connect step and its scoped key on the warm-navy code surface; on the right the
live task board, its rows drawn from the real gap list.

The agent is the customer's own — Claude Code or Codex, named honestly as the
thing at the other end of the key, never as an engine Stax searches. Rows tick
from open to done one at a time, each with the agent's commit beside it. The
red gate task from Frame 5 is one of them.

- persuasion: The differentiator
- beat: the key goes out, the work comes back
- blueprint: transcript-scroll-artifact-reveal (Adapt)
- focal: the task board
- roles: none (rebuilt UI)

Adapt: keep the travel-the-work-then-pivot-to-the-artifact signature, but the
traversal is the board ticking itself off rather than a scrolled transcript,
and the artifact is a commit rather than a document. The split stage is the
adaptation: the key and the work are on screen together, because the whole
claim is that the two are connected.

Scene 1 (0.0-1.1s): hard cut, `Fix your website` selected in the rail. The well splits: on the left a navy code surface draws itself in, on the right the task board's hairline mat. Split-screen 42/58, 3 depth layers. Both empty.
Scene 2 (1.1-2.3s): on the navy surface the connect line types in mono, syntax-coloured, with the scoped key in coral — type-on with caret → `discrete-text-sequence` + `context-sensitive-cursor`. Under it one honest mono line resolves: `your agent · Claude Code or Codex`.
Scene 3 (2.3-4.4s): the board fills on the right, rows arriving one at a time from the real gap list — `No comparison page for the two competitors agents pair you with`, `Pricing is not machine-readable, so engines quote a stale number`, `Docs never state which engines you support by name`, and the red gate task carried over from Frame 5 — each with its severity chip → `dynamic-content-sequencing`. All open.
Scene 4 (4.4-5.5s): the agent works. Rows tick from open to done one at a time, each checkbox filling and a mono commit sha resolving beside it — state change, not a fade → `dynamic-content-sequencing`. The gate task ticks last and its row's severity chip goes from red to a struck grey.
Scene 5 (5.5-6.0s): the board holds with its counter reading `4 of 4 done`. The navy surface dims a step. The frame does not celebrate; it just stops.


## Frame 7 — Then it goes back and checks.

- scene: The same metric, measured again against the live site. The number moves.
- duration: 5s
- transition_in: cut
- type: benefit_highlight
- blueprint: dataviz-countup
- status: animated
- poster: 3.6s
- src: compositions/frames/07-rescore.html
- asset_candidates: none

The payoff, and the reason the video exists. The gate metric from Frame 5
returns alone on the stage, still red, still 34. A mono line states what
happened: `task 02 marked done · rescoring the live site`. Then the row
re-measures in place and the figure counts from 34 to 81 and turns green.

Beneath it, the through-line closes: the Frame 1 prompt row returns and its
verdict changes from `not named · 0 of 4` to `named on 3 of 4 · cited by 2`.

The card under it carries the argument in two lines:
**"Shipping a fix is not the same as fixing it."** / **"So Stax measures the
live site again."**

- persuasion: Proof
- beat: the same metric, measured again
- blueprint: dataviz-countup (Adapt)
- focal: the gate metric's score
- roles: none (rebuilt UI)

Adapt: keep the one-hero-figure signature and the push that lands on it, but
the count is a RE-count of a figure the viewer has already seen fail in Frame
5, and the frame carries no coral at all so the green landing has the screen
to itself. This is the only frame in the film that proves anything.

Scene 1 (0.0-1.0s): hard cut to the gate metric's row alone on the cream ground, lifted out of its card, still red, still reading `34`, still carrying the `GATE` chip — the exact row the push-in landed on in Frame 5, returned at the same scale so the match is unmistakable. Centred, ~58% of frame, 2 depth layers.
Scene 2 (1.0-2.0s): one mono line resolves beneath it, segment by segment: `task 02 marked done` then `· rescoring the live site` — hard-cut segment reveal → `discrete-text-sequence`. A thin progress rule fills left to right under the row while it runs → `stat-bars-and-fills`.
Scene 3 (2.0-3.1s): the row re-measures in place. The figure counts `34` up to `81` and the row's colour crosses from red through amber to green as it climbs, the grade following the number rather than being set at the end → `counting-dynamic-scale`. The `GATE` chip loses its coral and goes quiet ink. Nothing else on screen moves.
Scene 4 (3.1-4.2s): beneath it the Frame 1 prompt row returns on its own hairline and its verdict changes in place — `not named · 0 of 4` hard-cuts to `named on 3 of 4 · cited by 2` → `discrete-text-sequence`. The through-line closes here.
Scene 5 (4.2-5.0s): the two-line card resolves at the foot, display scale, ink, no accent: `Shipping a fix is not the same as fixing it.` / `So Stax measures the live site again.` Then everything holds, completely still. The stillest working frame in the film, at its loudest moment.


## Frame 8 — Stax

- scene: The mark assembles, the wordmark settles, the plan states itself once.
- duration: 4s
- transition_in: crossfade
- type: branding
- blueprint: logo-assemble-lockup
- status: animated
- poster: 3s
- src: compositions/frames/08-mark.html
- asset_candidates: assets/favicon.svg

Everything clears to cream. The mark draws on, the wordmark settles beside it,
and `usestax.com` sets in mono beneath. One line of terms, stated once and
without a button: `$99 / month · unlimited prompts · unlimited runs`.

The coral appears here for the last time, on the mark alone.

- persuasion: Identity and terms
- beat: the mark, the domain, the price, once
- blueprint: logo-assemble-lockup (Reproduce)
- focal: assets/favicon.svg
- roles: mark = cutout

Scene 1 (0.0-1.2s): everything clears to bare cream. The Stax mark draws itself on at centre, stroke by stroke → `svg-path-draw`, the mark carrying its own coral gradient, its final use in the film. Centred, ~34% of frame, 2 depth layers.
Scene 2 (1.2-2.2s): the mark settles left and the wordmark `Stax` sets beside it on the same baseline, arriving whole rather than per-letter — the lockup completes → `spring-pop-entrance`, long-tail, no overshoot.
Scene 3 (2.2-3.1s): `usestax.com` resolves in mono beneath the lockup, tracked, ink at 55%. A hairline draws beneath it.
Scene 4 (3.1-4.0s): one line of terms resolves under the rule, mono, stated once and with no button: `$99 / month · unlimited prompts · unlimited runs`. Held, completely still, to the end of the film.

