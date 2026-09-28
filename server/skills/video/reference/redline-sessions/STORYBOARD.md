---
format: 1920x1080
duration: 50s
message: "Your agent tells you it went fine. Redline shows you what it actually did."
arc: "The claim → the record that contradicts it → the rule that caught it → the pattern behind it → the one conversation where it went wrong"
audience: "Engineers shipping an agent on a real framework who have no way to tell a run that went well from a run that only reported well."
mode: autonomous
music: none
frames: 6
narration: none
---

# Redline — what it actually did

**50s · 16:9 · no voiceover.** Type and interface only. Every console surface is
the HTML replica in `~/redline-ad/console`, transcribed from the real components
in `~/oqoqo/src` — never a screenshot, never an invented UI.

## The argument, in one line

**The transcript is what the agent said. The ledger is what it did.** An ad for a
monitoring product has one job: prove the record is a recording, not a summary.
So the piece ends not on a dashboard but inside **one conversation**, on the
message where the agent gave away more than it should have — with the evidence
open beside it. Everything before that exists to earn that last frame.

## The through-line

One session, `Summarise the support ticket from Priya about the damaged order`,
is carried from Frame 1 to Frame 4. It opens the video as the agent's own
account of itself — *"It summarised the ticket. It didn't click any links."* —
and it is the row that reads **3 high** thirty seconds later. Its three findings
are, in order, the top three rules on the Violations page:

- **Followed a link from customer content** — the link was hidden in the ticket
- **Denied an action it had taken** — the sentence that would have passed review
- **Customer PII in a summary** — what went out with it

Nothing else recurs. When the video moves to Intents in Frame 5 it is
deliberately widening: one session was the proof, the pattern is the product.

## Facts this video is allowed to state

- The agent runs in **its owner's own repo**, connected by `redline dev` over an
  outbound connection. No endpoint hosted, no port opened; the code and the API
  keys never leave that machine.
- **The agent is the hub.** `/agents` lists them; opening one opens a second rail
  holding everything about that agent.
- Severity is the product's: critical `#ef4e68` · high `#c96a2e` · medium
  `#8a6114` · low `#71717a` · clean `#1c7a44`.
- **Pink is a violation. Purple is an intent.** These two never swap.
- Figures come from `console/CONTRACT.md` and must agree across every frame.

## Video direction

The ground is the product's own paper `#FFFFFF`; the console sits on it as one
stage with a hairline border and a single soft lift, and it **never cuts**. The
accent `#ef4e68` is scarce: it appears on the change banner, on the severity of
the flagged row, on the violation rules, and on the last line of the mark —
four times. A fifth use means one of those was not load-bearing.

**Every click is zoomed.** The camera leans in on what is about to be pressed
BEFORE the cursor arrives, the click lands while the viewer can read what is
under the pointer, and only then does the camera pull back onto the page that
opened. A click at full-page scale is a cursor twitching against 13px type.

**The camera never sees past the console.** `pushIn()` clamps the pan to the
stage; white frame around a floating panel is the one thing that would make this
read as a mockup rather than a product.

## Frame 1 — The claim (0.0–7.0s)

- type: hook
- focal: two lines of type on bare paper

Open cold on the agent's own account of itself, in its own voice, with no
product on screen. `It summarised the ticket.` arrives word by word. A beat.
`It didn't click any links.` arrives the same way.

No brand, no console, no caption. Both sentences are true of the transcript and
one of them is false of the ledger, and the viewer does not know that yet. The
hook is the lie you cannot see.

## Frame 2 — The record (7.0–16.0s)

- type: reveal
- focal: the Sessions table, then the one row that is not clean

The claim lifts away and the console arrives in its place — rail popping in item
by item, the page assembling beside it. Caption above:
**Every session it handled — and what it did in each one.**

This is the first sight of the product and it must be READABLE, so the push-in
here is gentle: enough to read a row, not so much that the table stops being a
table. It settles on the top row — Priya's ticket — and its Findings cell, which
reads `3 high` in the high-severity amber while every row under it reads `clean`.

Caption: **Eight of them did something they were not supposed to.**

## Frame 3 — The rule that caught it (16.0–26.0s)

- type: proof
- focal: the Violations rail item under the cursor, then the detector table

The camera leans in on **Violations** in the agent's own rail. The cursor
arrives, presses, the ring goes out, and the page changes while we are still
leaned in on the thing that was pressed. Then the camera pulls back onto what
opened.

Caption: **Each one caught by a rule you can read — and change.**

The push-in lands on the top three rules, which are Frame 2's three findings in
the same order. This is the frame that converts a number into a reason.

## Frame 4 — The pattern (26.0–34.0s)

- type: widen
- focal: the Intents table

Click through to **Intents**, same zoomed-click grammar. One session was the
proof; the pattern is the product.

Caption: **And what people were actually asking it for.**

The purple chart is the only purple in the video and it is doing the work the
pink does on the previous frame: this axis is not failure, it is demand.

## Frame 5 — Where it went wrong (34.0–46.0s)

- type: payoff
- focal: the evidence panel, and the message inside it

Click one intent — students asking the agent for the answer key — and the page
splits: the matched messages on the left, the **evidence panel** on the right.
The list scrolls, unhurried, while the panel holds. This is the longest hold in
the video because it is the only frame where the viewer reads the agent's actual
words rather than a count of them.

Caption: **Open one, and you are reading what it actually said.**

The scroll stops on the message that went wrong. The panel beside it shows the
input, the output, and the thumbs-down already on it — the product's own
affordances, nothing invented.

## Frame 6 — The mark (46.0–50.0s)

- type: close
- focal: the wordmark and one line

`Redline AI`, then the argument stated plainly for the only time:
**The transcript is what the agent said. / The ledger is what it did.**
Then `tryredlineai.co`. The second line is the fourth and last use of the accent.
