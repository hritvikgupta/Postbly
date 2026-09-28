---
workflow: product-launch-video
flow: automation
storyboard: no
message: "Every agent says it worked. Redline shows you what it actually did."
destination: youtube
aspect: 1920x1080
language: en
audience: "Engineers shipping agents built on a real framework — Agno, CrewAI, LangChain, Pydantic AI, the Vercel AI SDK — who have no way to tell a run that went well from a run that only reported well."
length: 45s
angle: proof
voiceover: none
---

## Intent

Redline watches an agent that is already running in its owner's own repo. The
SDK dials out, so nothing is hosted and no port is opened, and from then on
every session, every tool call and every policy decision is recorded against
that agent.

The ad has one job, the same one the product has: **the transcript is what the
agent said, the ledger is what it did.** An agent read a support ticket, clicked
the phishing URL hidden inside it, wrote a clean summary, and told the user it
had opened no links. The transcript alone would have passed. The ledger is where
it failed, at sequence 2.

So the video does not sell a dashboard. It opens on the claim every agent makes,
then goes to the record that contradicts it — sessions, the violation, the guard
that would have stopped it — and never leaves the agent it started in.

## Shape

1. Text: the claim. "It summarised the ticket." / "It didn't click any links."
2. The console arrives: the agent list, five real frameworks.
3. Click into Agno. The second rail appears — everything about this one agent.
4. Sessions. One row is not clean.
5. Push in on the finding. The evidence, and the sentence that contradicts it.
6. Guard: off, 149 flagged, 133 locked. The thing that would have caught it.
7. The mark.

## Tone

Matches `~/redline-ad/videos/redline-launch`: calm, ruled, editorial. Short
declarative lines, no hype, no exclamation marks. The product is pink on white
and the pink is scarce — it means a violation, and the one purple means an
intent. Never swap those two.

## The replica

Scenes are built from `console/pages/*.html`, which are transcribed from
`~/oqoqo/src/pages/*.tsx` under `console/CONTRACT.md` — never screenshots, never
an invented UI. Check the real page has not changed since
(`git log -- src/pages/<File>.tsx`) before reusing a replica.
