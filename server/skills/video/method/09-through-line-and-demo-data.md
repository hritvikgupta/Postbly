# The through-line and the demo account

The screenshots give you the product's UI. They do not give you the film's data. A
replica that only reproduces the rows in the screenshot is a screenshot in HTML: it
cannot tell a story, because the screenshot was not taken to tell one. The Redline and
Stax films were shot on a **fictional demo account written for the story** — every table,
count and detail page populated to carry one incident from the first frame to the last,
consistent everywhere it appears.

## Order of work

1. **The argument in one line**, and **the through-line object** (method `VIDEO-GUIDE.md`).
2. **`replica/DEMO-DATA.md`** — the demo account, written once, before any page:
   - who the account is (a plausible fictional workspace/project/user — never a real
     customer, never the brand pretending to be its own customer);
   - the through-line object in full: its name/title as it appears in a list, every field
     the list columns show, and everything its detail screen shows;
   - the rows around it: enough ordinary, believable rows to fill each list the way the
     product fills it — mundane, varied, none competing with the story row;
   - every figure the screens show (totals, counts, percentages, dates), and how they agree
     (a list of 8 flagged rows means the count badge says 8 and the chart shows 8);
   - which states will change on screen, and from what to what.
3. **Replica pages built from the UI in the screenshots, filled with DEMO-DATA.md.** The
   layout, components, columns, labels, chips and styles are the screenshot's; the rows,
   names and numbers are the demo account's.
4. **The storyboard follows the through-line**: where it first appears (one row among many),
   where the camera narrows onto it, where it resolves.

## Never film an empty state

The Redline replica contract: "Render the page in its loaded, populated state — not empty and
not loading." A screenshot of an empty screen ("0 violations", "No intents yet", "Nothing
matches", a flat chart) gives you the screen's layout, not its content. Populate it from the
demo account with the product's own components — the table and row style, the chips and
severity colours, the chart — as the approved screenshots show them. If the story needs a
flagged session, the sessions list has one; if it needs a violation, the violations table
lists it; the chart shows the spike.

Making up the demo account is the job. It is not "inventing facts": facts are claims about
the brand in the text beats and captions, and those stay true.

## What the data may and may not be

- Columns, labels, chips, statuses and colours: exactly the product's, from the screenshots.
  Never a column, a status or a feature the screenshots do not show.
- Row content: invented for the demo, plausible and mundane. A support message reads like a
  support message; a task name reads like a real task. Not drama, not jokes.
- Numbers: internally consistent across every frame. A figure in a caption or text beat that
  claims something about the BRAND (its customers, its performance) must come from its site;
  a figure inside the demo account is the sample data and is never presented as a customer's
  real result.
- One seeded detail makes the story legible: the story row reads differently from the rows
  around it in exactly the column the story is about (the one flagged row among clean ones,
  the one failing check, the one stale number).

## Screens the story needs

Build the screens the approved screenshots show. A drill-down goes into a screen the user
uploaded (a list and the detail it opens, a tab and what it switches to). A screen that was
not uploaded is not invented: tell the story with the screens you have, or say in your final
message which screen would complete it.

A state of an uploaded screen is not a new screen: a filter applied, a row selected, a panel
opened, a tab switched, a task ticked — those are `mutate` beats on the replica, built from
the components the screenshot shows.
