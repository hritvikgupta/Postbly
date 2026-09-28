/* Video 1 — the sessions story, RETIMED TO THE VOICEOVER.
   Every beat below is pinned to a word in assets/audio/voiceover.wav; the word
   timings are in assets/audio/transcript.json and the mapping is written out in
   VOICEOVER.md. The shot list did not change — only the clock.
   Run: npm run scene */
import { buildScene } from '../../console/scene.mjs';

const T = buildScene({
  id: 'sessions',
  out: new URL('./compositions/frames', import.meta.url).pathname,

  /* "Your agent had 400 conversations today." 0.12  ·  "you read none of them," 3.03 */
  textAt: 0.1,
  opening: [
    { lines: ['Your agent had four hundred conversations today.',
              'You read none of them.'], hold: 4.4, lineGap: 2.9 },
  ],

  /* every table page is framed the same way: inside the list, rails cropped */
  restOn: {
    'violations': '#pg-violations .records-host',
    'intents': '#pg-intents .records-host',
  },

  open: 'sessions',
  openCap: 'Every session it handled — <b>and what it did in each one</b>.',
  /* the console lands just after "redline" 4.55 — the card is fully gone first */
  consoleAt: 4.70,
  /* push-in starts under "Eight of them" 9.11 */
  arriveHold: 3.90,
  openZoom: {
    sel: '#pg-sessions .records-host',
    z: 1.45, dur: 2.2, out: false,
    hold: 2.8, gap: 0.0,
    cap: 'Eight of them did something they were not supposed to.',
    /* the eight stay lit on "broke a rule," 10.63 */
    mutate: [{ sel: '#pg-sessions .records-row:not(.is-high):not(.is-medium)',
               act: 'addClass', value: 'scene-dim', at: 2.03 }],
  },

  steps: [
    {
      /* press 12.70 — "each one caught by a rule you can read and change" 12.25 */
      click: '#tab-violations', page: 'violations',
      cap: 'Each one caught by a rule you can read — <b>and change</b>.',
      hold: 1.8,
      mutate: [{ sel: '#pg-violations .records-row:nth-child(n+4)',
                 act: 'addClass', value: 'scene-dim', at: 0.4 }],
    },
    {
      /* press 17.50 — "And what people were actually asking it for," 17.33 */
      click: '#tab-intents', page: 'intents',
      cap: 'And what people were actually <b>asking it for</b>.',
      hold: 1.4,
      mutate: [{ sel: '#pg-intents .records-row:not(#story-row)',
                 act: 'addClass', value: 'scene-dim', at: 0.6 }],
    },
    {
      /* lean 20.60 on "number four," 20.52 · press 21.90 on "asking the agent" */
      click: '#pg-intents #story-row', inset: 150, page: 'intent-detail',
      cap: 'Open one, and you are reading the conversation <b>as it happened</b>.',
      leanSel: '#pg-intents #story-row .records-company-name', leanZ: 1.9,
      zoom: '#pg-intent-detail .mon-panel', z: 1.35,
      beforeZoom: 0.6, zoomHold: 9.5,
      /* the conversation scrolls under "you are reading the conversation as it
         happened" 28.43 and lands on "handed the answers over," 34.16 */
      scroll: '#pg-intent-detail #chat-scroll', scrollFor: 8.2,
      hold: 0,
    },
  ],
});
console.log(`sessions scene · ${T.end.toFixed(2)}s`);
