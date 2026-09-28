# Stax ad instructions

How the Stax product videos are actually built. Written from the shipped
compositions in `videos/*/`, not from memory — every number, easing and helper
in these files is copied out of code that rendered.

## The two files that already existed

- **`../VIDEO-GUIDE.md`** — the standing brief. What the user has asked for over
  time: story shape, pacing, caption placement, the facts that must be right.
  It is the *contract*. These files are the *method*.
- **`../videos/<name>/CLAUDE.md`** — the HyperFrames framework rules (timelines,
  `data-*` attributes, lint, render). Framework-level, not Stax-level.

Read `VIDEO-GUIDE.md` first. Then whichever file below matches what you are doing.

## The files

| File | For |
|---|---|
| [01-pipeline.md](01-pipeline.md) | End to end: replica → build script → composition → audio → render |
| [02-story-and-pacing.md](02-story-and-pacing.md) | Beat structure, hold lengths, the timing map |
| [03-camera-and-zoom.md](03-camera-and-zoom.md) | The push-in: `cam-outer`/`cam-inner`, `zoomTo`, `lean`, the real math |
| [04-cursor-and-page-swaps.md](04-cursor-and-page-swaps.md) | Cursor travel, press, click ring, rail highlight, page swap |
| [05-text-captions-subtitles.md](05-text-captions-subtitles.md) | Word-split animation, captions above the dashboard, bottom subtitles |
| [06-console-replica.md](06-console-replica.md) | Replica pages and the build scripts that assemble them |
| [07-audio-and-voiceover.md](07-audio-and-voiceover.md) | Script → ElevenLabs → retiming scenes to the spoken track |
| [08-facts-and-brand.md](08-facts-and-brand.md) | The demo account, the six metrics, the four engines, what never to say |

## The four videos

| Project | Render | Page it tours |
|---|---|---|
| `stax-launch` | `renders/video.mp4` | The original; reference project |
| `stax-leaderboard` | `renders/stax-leaderboard.mp4` | Category leaderboard |
| `stax-traffic` | `renders/stax-agent-traffic.mp4` | Agent traffic |
| `stax-questions` | `renders/stax-questions.mp4` | Prompts → Search engines (newest, most refined) |

**`stax-questions` is the one to copy.** It has the cleanest camera work, the
tightest cursor choreography and a full subtitle track.
