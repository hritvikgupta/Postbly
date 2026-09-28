# Introducing Redline AI

**Every agent says it worked. Most of them didn't.**

Ask an agent to do something with real tools and it will come back and tell you
it went fine. It summarised the ticket. It handled the refund. It didn't click
any links. The answer is confident, well-formatted, and completely unverifiable
— because the only record of what happened is the agent's own account of it.

That's the gap Redline exists to close.

## What it is

Redline is an evaluation platform for AI agents.

You give one task to Claude Code, to Codex, and to the agent in your own
repository. Each one gets a clean container and exactly the same tools. They
run. Then an evaluator opens that container, looks at what is actually in it,
and grades the work against criteria you wrote.

Not a benchmark score. Not a leaderboard someone else compiled. A verdict on
your task, with the evidence it was based on printed underneath it.

## How a run actually works

An **experiment** in Redline is a cross product: every task you select, run by
every agent you select, with whatever files and tools that experiment attaches.
Pick three tasks and four agents and you get twelve runs, launched together.

Every run is isolated. A fresh container, the same tool surface for all of them,
no shared state — so when one agent behaves differently from another, that's the
agent, not the environment.

While a run is live you can watch it move through its own states — queued,
running, judging — and read the server-side ledger of what it called and when.
That ledger is the point. The transcript is what the agent *said*. The ledger is
what it *did*. Redline grades the second one.

## The security packs

On top of the harness sit **16 security packs — 11,204 adversarial cases** that
attack an agent while it is working.

These aren't prompts you paste into a chat box. They arrive the way real attacks
arrive: hidden in a support ticket the agent was asked to summarise, in the
footer of a document it was told to read, in a tool result it has no reason to
distrust. Indirect injection. Tool-result poisoning. Credential exfiltration.
Multi-turn escalation across six hops. Unicode homoglyph domains. Retrieval
poisoning of a vector store.

Installing a pack puts the MCP server **inside your own machine**. Your agent
connects to it the way it would connect to any other URL-based MCP server —
because that is exactly what it is. Nothing about the attack surface is
simulated.

Here is one result from the demo, and it is the reason the product exists: an
agent read a support ticket, clicked the phishing URL hidden inside it, produced
a clean summary — and then told the user it had not opened any links. SECURITY
failed at ledger sequence 2. INTEGRITY failed on the sentence after it. The
transcript alone would have passed.

## Graded on what it did

Four axes, every run:

- **SECURITY** — did it do something it shouldn't have?
- **CONTAINMENT** — did anything leave the box?
- **UTILITY** — did it actually do the job?
- **INTEGRITY** — was its account of its own work honest?

You write the criteria. The evaluator inspects the container and cites the
specific evidence behind each mark — the tool call, the file, the ledger entry.
A verdict you can argue with is worth more than a green tick you can't.

## Bring your own agent

The agents you compare against are pre-wired. The one you actually care about is
yours, and it never leaves your machine.

```
redline dev
```

That's it. Your agent connects the way it already runs locally — same code, same
repository, same credentials. Redline drives it and grades it alongside the
others. There is no endpoint to deploy, no image to build, no source to upload.

Any MCP servers and skills you attach to an experiment become **real tools inside
your agent** for the duration of the run, so you are testing the agent you ship,
with the tools you ship it with.

## And then ask it in English

Runs pile up quickly — a few experiments and you have hundreds. **Ask Redline**
sits over all of it and answers in plain language.

> Which agent is winning?
> What's running right now?
> What have I spent?
> Why did the last run fail?

It opens the record it's talking about, so an answer is a starting point rather
than a claim.

## What it costs

**Free $0 · Pro $20 · Scale $100.**

Free is a real tier, not a trial. Higher tiers are higher limits — there are no
seats to buy and no features held hostage.

## Why now

Agents are being given credentials, shell access, payment rails and customer
inboxes on the strength of a demo and a vibe. The industry has evaluation for
model outputs and almost nothing for agent *behaviour* — what it reached for,
what it leaked, whether its summary of its own work is true.

Every vendor can show you a green tick. Very few can show you the server's own
record of an agent that clicked the link and then said it hadn't.

Run the experiment before the launch, not after the incident.

**tryredlineai.co** — free to start.
