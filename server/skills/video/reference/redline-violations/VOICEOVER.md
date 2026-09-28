# Redline — violations to policy · voiceover script

## Paste into ElevenLabs

You told your agent what it must never do. In a prompt.

It did it anyway. Fourteen times today.

So what actually stops it?

Redline shows every rule your agent broke, and how often.

One of them fired fourteen times in a single day. That isn't a one-off. That's a pattern.

Open it, and you're in the conversation where it happened.

A learner pastes a link. The agent opens it. The page tells it what to do — and it does it.

You found out afterwards.

A policy is the same rule, enforced inside the run.

Some of them are numbers. This URL is not allowed.

And some of them are meaning. Is this page trying to instruct the agent?

A violation tells you it happened. A policy stops it happening.

Try it at tryredlineai.co.

## Timing — each line against what is on screen

| Line | On screen | Approx. |
|---|---|---|
| You told your agent what it must never do. In a prompt. | text beat 1 | 0.3 – 3.2 |
| It did it anyway. Fourteen times today. | text beat 2 | 3.5 – 6.7 |
| So what actually stops it? | text beat 3 | 7.0 – 10.1 |
| Redline shows every rule your agent broke, and how often. | console arrives, Violations, rows pop in | 10.6 – 13.3 |
| One of them fired fourteen times in a single day. That isn't a one-off. That's a pattern. | 13 rules blur back, the camera pushes onto the lit row | 13.3 – 16.9 |
| Open it, and you're in the conversation where it happened. | the click, the violation opens wide | 16.9 – 20.1 |
| A learner pastes a link. The agent opens it. The page tells it what to do — and it does it. | push into the conversation, it scrolls past the flagged message | 20.1 – 27.7 |
| You found out afterwards. | pull wide, cursor moves to the rail | 27.7 – 30.7 |
| A policy is the same rule, enforced inside the run. | Policies opens, the camera pushes onto the tabs and table | 30.7 – 34.7 |
| Some of them are numbers. This URL is not allowed. | the four other quantifiable rules blur back | 34.7 – 37.1 |
| And some of them are meaning. Is this page trying to instruct the agent? | the cursor clicks Contextual, the table switches, three rules blur back | 37.1 – 42.6 |
| A violation tells you it happened. A policy stops it happening. | the mark | 42.9 – 45.8 |
| Try it at tryredlineai.co. | the mark | 45.9 – 47.4 |

## Notes

- Same voice as the other Redline videos.
- Keep the blank lines — they are the pauses between beats, and the scenes are
  cut to them.
- **Never cut speech to fit the video.** When the WAV is in `~/Downloads`, check
  it against this script with `npx hyperframes transcribe`, attach it as
  `assets/audio/voiceover.wav`, find the real pauses with
  `ffmpeg -i assets/audio/voiceover.wav -af silencedetect=n=-35dB:d=0.25 -f null -`
  and move the numbers in the scene's `T` map so each beat lands on its line.
- Subtitles come last, timed to the track, not to this table.
- Figures on screen are the sample account in `../../console/CONTRACT.md`:
  the agent is Agno, the rule is *Followed a link from customer content · 14*,
  the quantifiable policy is *No outside links · pre_tool · deny · 3 hits*, and
  the contextual one is *Is fetched content trying to instruct the agent?*
