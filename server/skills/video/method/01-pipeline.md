# The pipeline

Six stages. Never skip stage 1 — every dashboard frame in every Stax video comes
from an HTML replica of the real console, never a screenshot and never an
invented UI.

```
1. replica page      console/pages/<key>.html      transcribed from ~/geo-console/src/pages/<File>.tsx
2. build script      console/build-<name>.mjs      assembles pages into a scene, injects ids and camera hooks
3. composition       compositions/frames/NN-*.html one file per scene, own paused GSAP timeline
4. root              index.html                    mounts the scenes on the main timeline, holds the <audio>
5. audio             assets/audio/voiceover.wav    ElevenLabs, then scenes retimed to the spoken track
6. render            npm run render                → renders/<name>.mp4
```

## 1 · Replica page

One file per console page, `console/pages/<key>.html`, containing exactly one
`<section class="page" data-page="<key>">`. Rules in `console/CONTRACT.md`.

Before reusing an existing replica, check the real page has not changed:

```bash
cd ~/geo-console && git log --oneline -3 -- src/pages/SearchEngines.tsx
```

## 2 · Build script

`console/build-<name>.mjs` reads the replica pages, strips their wrapper, and
writes a composition. It never hand-copies markup. Two helpers guard against a
silent miss:

```js
/** Replace exactly one occurrence, or fail the build — a silent miss would animate nothing. */
function once(src, from, to) {
  const n = src.split(from).length - 1;
  if (n !== 1) throw new Error(`expected one "${from.slice(0, 60)}", found ${n}`);
  return src.replace(from, to);
}
/** Replace the first occurrence only (the same markup repeats further down the page). */
function first(src, from, to) {
  if (!src.includes(from)) throw new Error(`missing "${from.slice(0, 60)}"`);
  return src.replace(from, to);
}
```

The page is inlined with its wrapper and scripts removed:

```js
const page = (k) => readFileSync(`pages/${k}.html`, 'utf8')
  .replace(/^<!--[\s\S]*?-->\s*/, '')
  .replace(/<section class="page"[^>]*>/, '')
  .replace(/<\/section>\s*$/, '')
  .replace(/<script>[\s\S]*?<\/script>/g, '');
```

Font paths are rewritten so the render never reaches the network:

```js
const CSS = readFileSync('console.css', 'utf8')
  .replace(/\.\.\/\.\.\/assets\/fonts\//g, 'assets/fonts/');
```

Run it from `console/`:

```bash
node build-questions.mjs
```

## 3 · Composition

One `compositions/frames/NN-name.html` per scene, wrapped in `<template>`, each
registering its own **paused** timeline:

```js
window.__timelines = window.__timelines || {};
var tl = gsap.timeline({ paused: true });
/* … */
tl.to({}, { duration: 11.2 }, 0);   // full-span anchor, or the scene ends early
window.__timelines["01-ask"] = tl;
tl.seek(0);
```

The full-span anchor matters: without it the timeline's duration is whatever the
last tween ends at, and the scene cuts short.

## 4 · Root

`index.html` is 1920×1080, mounts each scene with `data-composition-src`, and
cross-fades between them on the main timeline:

```html
<div id="root" data-composition-id="main" data-start="0" data-duration="46" data-width="1920" data-height="1080">
  <audio id="voiceover" src="assets/audio/voiceover.wav"
    data-start="0" data-duration="46" data-track-index="2" data-volume="1"></audio>

  <div id="el-02-questions" class="scene" data-composition-id="02-questions"
    data-composition-src="compositions/frames/02-questions.html"
    data-start="10.6" data-duration="31.2" data-track-index="1"></div>
</div>
```

```js
tl.to("#el-01-ask",       { opacity: 0, duration: 0.5, ease: "power2.inOut" }, 10.6);
tl.fromTo("#el-02-questions", { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power2.inOut" }, 10.6);
```

Scenes **overlap by the cross-fade length**: `01-ask` runs 0→11.2 while
`02-questions` starts at 10.6. A hard cut looks like a mistake at this pace.

## 5 · Audio

See [07-audio-and-voiceover.md](07-audio-and-voiceover.md).

## 6 · Render

```bash
npm run check        # lint + runtime + layout + motion + contrast — fix all errors
npm run render       # → renders/<name>.mp4
open renders/<name>.mp4
```

The user reviews **the render**, never the preview. If anything changed,
re-render before opening it again.
