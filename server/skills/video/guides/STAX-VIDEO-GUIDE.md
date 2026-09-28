# Stax video guide

How every Stax product video is made. Read this before starting or changing a video,
and add to it whenever the user gives a new standing instruction. Videos live in
`~/stax-ad/videos/<name>/`; `stax-launch` is the reference project.

> **The method, in detail:** `ad-instructions/` — the pipeline, the camera/zoom math,
> the cursor choreography, text/captions/subtitles, the replica contract, the voiceover
> workflow, and the facts. Written from the shipped compositions. Start at
> [`ad-instructions/README.md`](ad-instructions/README.md).

## Workflow

1. **Rebuild the dashboard first, then animate it.** The video uses an HTML replica
   of the real Stax console, never screenshots or an invented UI. Replica pages live in
   `console/pages/<key>.html` and follow `console/CONTRACT.md`: transcribed from
   `~/geo-console/src/pages/*.tsx`, shared styles from `console/console.css`.
   Before reusing a replica page, check the real page has not changed since
   (`git log -- src/pages/<File>.tsx`).
2. **Build the scene from the replica with a build script** (`console/build-*.mjs`),
   not by hand-copying markup.
3. **Render, then open the video** (`open renders/<file>.mp4`). The user reviews the
   render, not the preview. When they say "open again", re-render first if anything changed.
4. **Do not ask questions mid-video.** Pick a sensible option and say what you picked.

## Story and pacing

- **Open with text, then the dashboard.** Two or three short text beats set up the
  problem before the console appears.
- **Text animates as words popping or sliding in, never typewriter.** Split a line into
  word spans and stagger them in (slide up, pop with `back.out`, slide from the side).
  Break a long text scene into 2–3 beats.
- **The dashboard is one continuous shot.** The console stays put; a visible cursor moves
  to the left sidebar and clicks the next page (travel, hover, press, click ring, page
  swap). Pages never change without a click.
- **When the console arrives, the left sidebar pops in item by item, in sync with the
  page content popping in on the right.**
- **Hold long enough to read.** After each page appears and after each zoom, hold so a
  viewer can take it in. Do not over-hold dashboard frames either: the user asked for
  "slightly less pause" there after asking for more holds elsewhere. Rough guide:
  1.5–2.5s hold per dashboard beat, 2.5–3.5s on the key zoom.
- **Zoom in on the one thing that matters** with the camera push-in (outer scales,
  inner counter-translates onto the target's centre). The user liked this zoom; keep it.
- **Zoom more than once, including on the click.** As the cursor goes to a sidebar item,
  lean the camera in on that item, click, then pull back out onto the page it opened.
  A whole scene held at one wide shot is too static.
- End on the Stax mark with the price: "$99 / month · unlimited prompts · unlimited runs".

## Text on screen

- **Describe the dashboard in a caption ABOVE it,** in the normal product font
  (Google Sans Flex), regular weight, one short line, with the key phrase in the accent
  colour. Move the dashboard down to make room.
- **Never put descriptions below the dashboard,** and never use mono or "robotic"
  styling for captions.
- One caption per beat: it arrives as the beat starts and leaves before the next.

## Voiceover and subtitles

- Videos are built silent first. Then write `VOICEOVER.md`: the script to paste into
  ElevenLabs, plus a table timing each line to the scene on screen.
- The user generates the audio and puts it in `~/Downloads`. Check it matches the
  script (`npx hyperframes transcribe` gives word timings; it spells Stax "Stacks"),
  attach it as `assets/audio/voiceover.wav`, and retime the scenes to the spoken lines
  (silence gaps from `ffmpeg -af silencedetect`). Never cut speech to fit the video.
- Captions above the dashboard stay; subtitles are added at the bottom as well.
- Then add subtitles timed to the spoken audio (measure the pauses in the track):
  bottom centre, one line at a time, regular weight (not bold), white text on a
  semi-transparent dark box (`rgba(0,0,0,.69)`), 36px, radius 8px.

## Facts every video must get right

- **Stax (usestax.com)**, never "UseTax". AI-search visibility software for B2B software companies.
- **Four search engines:** Perplexity, Exa, Parallel, Tavily. No fifth. Claude Code and
  Codex are the customer's coding agent on the Fix-your-website side, not engines.
- **Six metrics and weights:** Third-party mentions 30 · Crawlable without JavaScript 22
  (the gate) · Who owns the tracked prompts 18 · Specific checkable claims 14 · JSON-LD
  structured data 10 · Crawler policy 6.
- **Leaderboard:** re-ranked weekly on neutral category questions across the four
  engines; visibility = 60% how often a site is returned + 40% how often it is in the top 3.
- **Price:** $99/month, one domain, no limit on prompts or runs.
- Demo data is the fictional sample account in `console/CONTRACT.md` (competitors
  Northpeak, Profound, Peec, Otterly, Scrunch, Vantage). Never show real customers or
  invented testimonials.

## Design

- Tokens from `~/geo-console/src/ui/theme.ts`: bg `#FBFBFA`, ink `#171717`, one accent
  `#E8612C`; green `#1E8F76` / amber `#C98A3E` / red `#C0392B` only for meaning.
- Fonts are staged locally in `assets/fonts` (Google Sans Flex, IBM Plex Mono for figures,
  ids and URLs only).
- Tone: calm, editorial, short declarative lines. No exclamation marks, no hype words.
