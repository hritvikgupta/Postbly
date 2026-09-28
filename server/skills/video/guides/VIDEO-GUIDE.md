# Product video guide — the standing brief, for any product

Every rule here was learned making the Redline and Stax films, most of them by being
corrected. They are written for ANY product. `REDLINE-VIDEO-GUIDE.md` and
`STAX-VIDEO-GUIDE.md` beside this file are the same rules with those two products' facts
in them — read them as worked examples, never copy their facts, palette, type or story.

## Workflow

1. **Rebuild the product as HTML first, then animate it.** The film is shot on an HTML
   replica of the real product — never a screenshot, never an invented UI. The UI is
   transcribed from its source (here: the screenshots the user approved), under
   `engine/REPLICA-CONTRACT.md`.
2. **Populate it with a demo account designed for the story** (`method/09`). A replica
   showing the screenshot's own rows is a screenshot in HTML; the film needs the product
   in the state the story is about.
3. **Build the scene from a spec** (`scene.json` → `engine/replica-scene.mjs`), never by
   hand-written GSAP. A video is a list of beats.
4. **Verify in frames, then render.** The render is what is reviewed, not a preview.
5. **Do not stop to ask.** Pick the sensible option and say what you picked.

## The story

- **The argument, in one line.** Before anything else, write the one sentence the film
  proves ("Your agent tells you it went fine. X shows you what it actually did."). Every
  frame exists to earn it; the mark states it plainly, once, at the end.
- **It is a STORY, not a tour.** Text poses a problem and leaves it hanging → the product
  arrives and answers THAT question → the answer is a DRILL-DOWN into one specific thing,
  not a walk across pages. Pages A → B → C are only a story if each one narrows onto the
  same incident. "There is no story" was the note four rewrites in a row.
- **The through-line.** One object runs the whole piece — a session, a run, a prompt, a
  task. It appears early as one row among many, the camera narrows onto it, and it
  resolves at the payoff (its verdict, its evidence, its number changing). Nothing else
  recurs. A frame that widens ("one was the proof, the pattern is the product") does it
  on purpose and says so.
- **Open cold, in text.** Two or three short beats before any product: the claim, the
  problem, often the lie the product exposes — in the buyer's words, no brand, no UI.
- **The failure IS the product.** Show what goes wrong and how the product catches it; no
  pass-only ending.
- **Frames, not scenes.** Write each as `type` (hook, reveal, proof, widen, payoff, close)
  and `focal` (the one thing it is about).
- **The ending is a scene of its own.** After the product, one or two closing text beats
  (`closing`) state the payoff plainly — what the viewer just watched, in the buyer's terms,
  the argument landing — the way the opening posed it. Then the brand mark: logo, name, one
  line, the domain. E.g. the Redline film ends "The transcript is what the agent said. / The
  ledger is what it did." then the mark. The ending answers the opening; write them together.

## Animate state, not opacity

The signature moves are state changes the product really makes: a run ticking
queued → running → judging → done, a filter really filtering the list, a row taking the
highlight colour, a modal opening, a tab switching its table, rows appending, a task moving
open → done, a figure changing in place, a conversation scrolling to the message that went
wrong. Use `mutate` (`text`, `html`, `hide`, `show`, `addClass`, `style`) so layout reflows
the way the app does. Opacity is polish over a real change, never the change itself.

## Camera — one move per page

> **A page arrives → the camera makes ONE move → it stops → the cursor clicks.**

- No drift while a caption reads, no slow creep, no lateral pan, no pull-back-out before a
  click. Two moves on one page without a click between them is wrong.
- **Every click is zoomed.** The camera leans in on the thing about to be pressed BEFORE the
  cursor arrives; the click lands while the viewer can read what is under the pointer; only
  then does the camera pull back onto what opened.
- **Frame INSIDE the content, not around the app.** On a list page the push-in lands on the
  table — header row through the last row, navigation cropped away. Every table page gets
  the same framing so the film has one shot language.
- **Leaning on a full-width row needs an explicit zoom** (`leanSel` = the row's own label at
  the left, `leanZ` ~1.9). A row is as wide as the table; a fractional zoom solves to ~0.6
  and the "lean in" throws the product into the distance.
- **The camera never sees past the product.** It is clamped to the stage; white around a
  floating panel reads as a mockup. A gentle push-in can slide the page header under the
  caption band — frame inside the content or use `bandSafe`.
- How far the camera can pan is bought by how deep it zooms: a panel flush to an edge needs
  more zoom to be centred (about 3.0 for a conversation panel on the right edge; more crops it).
- The first page arrives already framed; its push-in is gentle — enough to read a row, not
  so much the table stops being a table.

## Cursor and clicks

- Pages never change without a click, and a click opens what that element opens in the
  product. The cursor is on screen 1.5s before it presses (at 1.0s the click goes unseen).
- The click is travel → hover (before the press) → press → ring → the page changes behind
  the click, while the camera is still leaned in.
- When the product arrives, its navigation pops in item by item with the page content.

## What the viewer is meant to READ

- Keep the rows the story is about lit and dim everything else (`scene-dim`: quiet, not
  blacked out — the dimmed rows are context). Dim about a second after the page settles,
  never at arrival: the full table reads first, then the eye is led.
- **Held reads**: when the payload is a sentence (a quote, a verdict), it lands and nothing
  moves under it. During a hold nothing breathes — stillness reads, drift does not.
- Holds: 1.5–2.5s a product beat, 2.5–3.5s on the key zoom, the longest hold on the payoff.
  A five-second hold after a zoom is a screenshot, not a shot.

## Text on screen

- **Captions ABOVE the product**, in the product's font, regular weight, one short line,
  the key phrase in the accent. The product moves down to make room. Never below it, never
  mono or "robotic". One caption per beat, arriving with it and leaving before the next.
- **Words pop or slide in, never typewriter.** Split lines into word spans and stagger.
  Break a long text scene into 2–3 beats; vary the entrance between beats.
- Tone: calm, editorial, short declarative lines. No exclamation marks, no hype words
  ("revolutionary", "10x"), no benchmark claim the brand has not published.

## Colour and design

- The product's own tokens, from the replica. The ground is the product's own paper.
- **The accent is rationed.** Count its uses in the whole film — about four, each
  load-bearing (the flagged row, the cursor ring, the key caption phrase, the mark). A fifth
  means one was not.
- Colours that carry meaning in the product (severity, status, categories) keep that meaning
  and never swap.
- Negative list: no stock footage, no logo wall, no invented testimonials or customers, no
  glows, gradients or bokeh, no heavy shadow, no cross-fades between unrelated screens — the
  camera moves, the product does not teleport.

## Facts

- Every number stated in text or caption is true of the brand: from its site or its
  screens. The demo account's figures are the product's sample data, internally consistent
  across every frame, and never presented as a customer's real result.
- Quoted messages in the demo data are plausible, mundane traffic — not invented drama.

## Voiceover and subtitles

- Built silent first. Then `VOICEOVER.md`: the script, and a table timing each line to the
  frame on screen. When the audio exists, check it against the script (word timings), attach
  it, and retime the SCENES to the spoken lines. Never cut speech to fit the video.
- Subtitles at the bottom as well as the captions above: one line at a time, regular weight
  (never bold), white on a light, semi-transparent dark box (`rgba(0,0,0,.69)`), 36px, radius
  8px. Long sentences split across two cues at a natural comma, not wrapped.

## When the user asks for a fix

- Change ONLY the scene they named. New framing behaviour is opt-in per page, so a page
  nobody complained about keeps its shot. Verify in frames before saying it is fixed.
