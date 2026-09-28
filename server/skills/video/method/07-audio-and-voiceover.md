# Audio and voiceover

Videos are built **silent first**. Audio comes after the motion works.

## 1 · Write the script

`videos/<name>/VOICEOVER.md`, with two parts: the block to paste into ElevenLabs,
and notes. Blank lines in the script are deliberate — they give the dashboard a
moment between beats.

```markdown
## Paste into ElevenLabs

Your buyers don't type keywords any more. They ask questions.
One of them asks: which tool should we use to track AI answers?
Four engines answer that. Whose page wins?

Stax tracks the questions your buyers actually ask, and scores every one of them.
…
```

Keep the same voice across all the videos.

## 2 · The user generates it

They run it through ElevenLabs and drop the file in `~/Downloads`. Then:

```bash
ls -t ~/Downloads/*.mp3 ~/Downloads/*.wav | head
```

## 3 · Check it matches the script

```bash
npx hyperframes transcribe <file>
```

Gives word-level timings. **It spells Stax as "Stacks"** — that's the transcriber,
not the audio.

## 4 · Attach it

Copy to `assets/audio/voiceover.wav` and mount it on the root timeline:

```html
<audio id="voiceover" src="assets/audio/voiceover.wav"
  data-start="0" data-duration="46" data-track-index="2" data-volume="1"></audio>
```

## 5 · Retime the scenes to the spoken lines

Find the real pauses:

```bash
ffmpeg -i assets/audio/voiceover.wav -af silencedetect=n=-35dB:d=0.25 -f null - 2>&1 | grep silence_
```

Then move the numbers in the scene's `T` map so each beat lands on its line.
**Never cut speech to fit the video** — stretch the video.

Update `data-duration` on the root and on every scene, and the scene
`data-start` values, so nothing is clipped.

## 6 · Subtitles last

Only once the audio is attached and the scenes are retimed. Cues are measured
from the track, not guessed from the script. See
[05-text-captions-subtitles.md](05-text-captions-subtitles.md).

## Known notes from past runs

- A generated take came back with a breaking/glitchy voice — regenerate rather
  than trying to patch it.
- Long gaps between scenes read as dead air. Either write more script or tighten
  the scene; the user has asked for both at different times.
