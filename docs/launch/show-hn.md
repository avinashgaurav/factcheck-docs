# Show HN post (draft)

**Title** (80 chars max):

Show HN: Manti, check AI-written docs against the notes you gave the AI

**URL:** https://avinashgaurav.github.io/manti/

**First comment** (post right after submitting):

I'm a PM. I give an AI my notes and it gives back a PRD or a weekly update that reads well, and every few drafts there's a "23% lift" I never said, a "studies show" with no study, or "approved" when my notes say pending. Reading every line against my notes was the slow part, so I wrote a script to do it.

Manti takes the draft and the notes and runs 25 plain checks: figures not in your notes or computable from them, wrong maths and table totals, 1.2M becoming 12M, "up 5%" when it's 5 points, monthly written as yearly, invented names and quotes, fake sources, changed job titles, wrong weekdays, status flips (approved vs pending, mandatory vs preferred), and action items with no owner. Each problem shows on its line, and Fix repairs what it can without guessing.

Some choices:

- Rules, not an LLM. Same answer every time, runs in the browser, nothing is uploaded. There's an optional AI double-check with your own Claude or Gemini key for reworded claims the rules can't see; every AI finding must quote the draft word for word or it's dropped.
- A number counts as sourced if a reader could compute it from the notes (sums, ratios, percent changes, monthly to yearly). Targets and forecasts must appear in the notes as written.
- A Chrome extension, in beta and not in the Web Store yet (load unpacked from the release zip; right-click a selected draft on any page; no network calls), a CLI (`npx @avinashgaurav/manti draft.md --source notes.md --fix`), a GitHub Action that annotates docs in PRs (on the Marketplace), and a Claude Code plugin.

How good is it? Three numbers, from most to least flattering:

- 745 of 799 mistakes I planted one at a time into 12 docs (93%), and Fix broke nothing. I tuned on this, so it means "these phrasings are handled".
- 163 of 190 mistakes in 58 docs written by ChatGPT and Gemini (86%), after tuning on them.
- 48 of 79 (61%) on the latest round of those docs, scored before I changed anything. That's the fair number. That round also raised false alarms on 5 of 6 clean docs (after tuning, 6 false alarms across 16 clean docs).

The misses are mostly claims with no number and nothing in the notes to contradict them ("this improves cash flow"). It matches numbers and statuses, not meaning, so a sourced number used for the wrong thing passes. Every miss is listed in docs/ACCURACY.md. I'd love drafts that fool it.

Code (MIT, zero dependencies): https://github.com/avinashgaurav/manti

**When to post:** a weekday, around 8 to 10am US Eastern. Stay in the thread for the first two hours and answer every comment. Don't post on the same day as Product Hunt; HN is better a few days later.
