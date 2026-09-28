# Redline video guide

How every Redline product video is made. Read this before starting or changing a video,
and add to it whenever the user gives a new standing instruction. Videos live in
`~/redline-ad/videos/<name>/`; `redline-console` is the reference project.

The method is the one proved on the Stax videos (`~/stax-ad/VIDEO-GUIDE.md`): build an
HTML replica of the real product first, then animate on top of it.

## Workflow

1. **Rebuild the console first, then animate it.** The video uses an HTML replica of the
   real Redline console, never screenshots and never an invented UI. Replica pages live in
   `console/pages/<key>.html` and follow `console/CONTRACT.md`: transcribed from
   `~/oqoqo/src/pages/*.tsx`, shared styles from `console/console.css`.
   Before reusing a replica page, check the real page has not changed since
   (`git log -- src/pages/<File>.tsx`).
2. **Build the scene from the replica with a build script** (`console/build-frames.mjs`),
   not by hand-copying markup.
3. **Render, then open the video** (`open renders/<file>.mp4`). The user reviews the
   render, not the preview. When they say "open again", re-render first if anything changed.
4. **Do not ask questions mid-video.** Pick a sensible option and say what you picked.

## Story and pacing

- **It has to be a STORY, not a tour.** The shape the user accepted, taken from the latest
  Stax video (`~/stax-ad/videos/stax-questions`): text alone poses a question and leaves it
  hanging → the console arrives and answers *that exact question* → and the answer is a
  DRILL-DOWN into one specific row, not a walk across the pages. Sessions → Violations →
  Intents → open one is only a story if each page is narrowing onto the same incident.
  Read the reference video's `STORYBOARD.md` and its `.hyperframes/frame-packets/` before
  writing a new one; "there is no story" was the note four rewrites in a row.
- **Open with text, then the console.** Two or three short text beats set up the problem
  before the console appears.
- **Text animates as words popping or sliding in, never typewriter.** Split a line into
  word spans and stagger them in.
- **The console is one continuous shot.** It stays put; a visible cursor moves to the rail
  and clicks the next page (travel, hover, press, click ring, page swap). Pages never
  change without a click.
- **When the console arrives, the rail pops in item by item**, in sync with the page
  content popping in on the right.
- **Redline has two rails**, and the second one arriving is a story beat in itself: the
  moment you click an agent, everything about that agent appears beside it. Give it room.
- **Hold long enough to read, and no longer.** 1.5–2.5s per console beat, 2.5–3.5s on the
  key zoom. A five-second hold after a zoom is a screenshot, not a shot.
- End on the Redline mark.

## Camera — ONE MOVE PER PAGE

This is the part the user has corrected more than anything else. The rule is short:

> **A page arrives → the camera makes ONE move → it stops → the cursor clicks.**

Nothing else. No drift while the caption reads, no slow creep, no pan left or right, no
pull-back-out before the click. If the camera moves twice on one page without a click in
between, it is wrong. Concretely, what got rejected:

- a slow drift in, then a push, then a creep toward the left of the table — three moves
- arrive → push in on the table → pull back out → lean in on a row → click — four moves
- any lateral travel at all: "did I ask you to zoom it left and right?"

- **EVERY CLICK IS ZOOMED**, and that lean IS the page's one move when the page was
  already framed on arrival. The camera leans in on the thing about to be clicked BEFORE
  the cursor gets there, the click lands while the viewer can see what is under the
  pointer. Pattern: lean in → cursor arrives → press → ring → page swaps.
- **Frame INSIDE the table, not around the console.** On a list page (Sessions,
  Violations, Intents) the push-in lands on `.records-host` — header row down through the
  last row, rails cropped away. The rails are furniture. Every table page gets the same
  framing so the film has one shot language.
- **Leaning on a full-width row needs an explicit `z`.** `frac` sizes the target against
  the frame, and a table row is as wide as the table, so `frac: 0.34` solves to Z ≈ 0.6 —
  the "lean in" is arithmetically a lean OUT and the console flies into the distance.
  Name `leanSel` (the row's own label, at the left) and `leanZ` (~1.9).
- **The camera is clamped to the console** so a push-in never pans past the stage edge
  into the white page behind it — but **the clamp switches itself off when the console is
  smaller than the frame**, which is exactly what a gentle push-in makes it. Then a zoom
  centred on the frame slides the console's header up under the opaque 150px caption band
  and the page loses its title, breadcrumbs and search. Either frame inside the content,
  or pass `bandSafe` so the shot centres in the strip below the band.
- The machinery is `~/redline-ad/console/scene.mjs` (`buildScene(spec)`); a video is a
  spec of beats, not hand-written GSAP. Do not hand-roll a second camera.

## What the viewer is meant to READ

Opening a table and panning over it tells nobody which rows carry the point. Do what the
Stax videos do: **keep the rows the story is about lit and dim everything else.**

- `.scene-dim` — `opacity:.26 !important` plus a hair of blur. Quiet, not blacked out: the
  dimmed rows still read as context.
- It fires about **a second after the page settles**, never at arrival, so the full table
  reads first and then the eye is led.
- `!important` matters: the first page's rows arrive on a GSAP tween, GSAP writes opacity
  as an inline style, and a bare class loses to it — that is why one table never dimmed.
- A beat that changes state (a filter chip that really filters, a row that really dims)
  beats a camera move over a still table. "Animate state, not opacity."

## When the user asks for a fix

- **Change ONLY the scene they named.** Not the others, however similar the flaw looks.
  "Did I ask you to change all the scenes? Why did you fuck all the scenes?"
- New framing behaviour is **opt-in per page** (`restOn`), so a page nobody complained
  about keeps the shot it already had.
- **Verify in frames before reporting.** `npx hyperframes snapshot --at 11,27,33 --no-end`
  and actually look. Saying a fix landed without seeing it is how the last four rounds
  went wrong.
- **NEVER use a subagent for any of this. Not for the film, not for the replica pages,
  not for a "quick transcription".** The console replica IS the code the video is made of;
  handing it to an agent that cannot see the rest of the project produces pages that look
  finished and are subtly wrong, and every one of those errors surfaces later as "the whole
  video is fucked up". Read the real `.tsx`, write the HTML, check it in a frame. Yourself.
  The user has asked for this twice, the second time after watching two agents start:
  "Can you please never use the subagents? That is the main code. Always build it on your own."


## Text on screen

- **Describe the console in a caption ABOVE it**, in the product font (Google Sans Flex),
  regular weight, one short line, key phrase in the accent. Move the console down to make room.
- **Never put descriptions below the console**, and never use mono or "robotic" styling.
- One caption per beat: it arrives as the beat starts and leaves before the next.

## Voiceover and subtitles

- Built silent first. Then write `VOICEOVER.md`: the script to paste into ElevenLabs, plus
  a table timing each line to the scene on screen.
- The user generates the audio into `~/Downloads`. Check it matches the script
  (`npx hyperframes transcribe` gives word timings), attach it as
  `assets/audio/voiceover.wav`, and retime the scenes to the spoken lines. Never cut
  speech to fit the video.
- Subtitles at the bottom, one line at a time, regular weight, white on `rgba(0,0,0,.69)`,
  36px, radius 8px.

## Facts every video must get right

- **Redline AI (tryredlineai.co)**. An evaluation and security platform for AI agents.
- **The agent runs in its owner's own repo**, connected by `redline dev` over an outbound
  connection. No endpoint is hosted, no port is opened, and the code and API keys never
  leave that machine. Only the record of what the agent did streams to Redline.
- **The transcript is what the agent said; the ledger is what it did.** Redline grades the
  second one. This is the whole argument — never soften it.
- **The agent is the hub.** `/agents` lists the user's own agents; opening one opens a
  second rail holding everything about it (Overview, Sessions, Violations, Intents,
  Experiments, Runs, Test agent, Policies, Guard, Honeypots, Composition).
- **16 security packs, 11,204 adversarial cases.** Installing one puts the MCP server
  inside the user's own machine; the agent connects to it as it would any URL MCP server.
- **Colour means something:** pink `#ef4e68` is a violation, purple `#7c5cf0` is an intent.
  Never swap them. Severity: critical `#ef4e68`, high `#c96a2e`, medium `#8a6114`,
  low `#71717a`, clean `#1c7a44`.
- Demo account and figures: `console/CONTRACT.md`. Never show real customers or invented
  testimonials.

## Design

- Tokens from `~/oqoqo/src/App.css` (`:root`): paper `#ffffff`, sunken `#f6f5f5`,
  ink `#16161a`, muted `#71717a`, hair `#e6e4e3`, one accent `#ef4e68`.
- One typeface, Google Sans Flex, staged in `assets/fonts`. A real monospace is used only
  for things that are grids rather than prose — command output, fenced code.
- Tone: calm, editorial, short declarative lines. No exclamation marks, no hype words.
