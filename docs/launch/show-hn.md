# Show HN post (draft)

**Title** (80 chars max):

Show HN: Manti – check an AI-written doc against the notes you gave the AI

> HN titles use a dash after the product name by convention. If you'd rather avoid it: "Show HN: Manti, a fact-checker for AI-written docs (no AI inside)".

**URL:** https://avinashgaurav.github.io/manti/

**First comment** (post right after submitting):

I'm a PM. I give an AI my notes and it gives back a PRD or an exec update that reads well, and every few drafts there's a "23% lift" I never said, a "studies show" with no study, or a launch date on the wrong weekday. Reading every number against my notes was the slow part, so I wrote a script to do it.

Manti takes the draft and the notes and runs 25 plain checks: figures not in your notes or computable from them, wrong maths and table totals, 1.2M becoming 12M, "up 5%" when it's 5 points, "nearly 50%" when the notes say 38.6%, invented names and quotes, fake sources, impossible dates, action items with no owner. It scores the doc on six areas and fixes what it can without guessing.

Some choices:

- No AI by default. Same answer every time, runs in the browser, nothing is uploaded. There's an optional AI pass with your own key for reworded claims the rules can't see; every AI finding must quote the draft word for word or it's dropped.
- It treats a number as sourced if a reader could compute it from the notes (sums, ratios, percent changes, monthly to yearly), including step by step.
- CLI (`npx @avinashgaurav/manti draft.md -s notes.md --fix`), a GitHub Action that annotates docs in PRs, and a Claude Code plugin.

How good is it? On 96 Claude-written drafts graded by an AI judge, errors plus warnings flagged 19 of the 25 the judge failed, and also flagged 32 of 71 it passed, mostly durations and counts the judge was inconsistent about. Small, one-off and I tuned rules on those drafts, so take it as a reviewer's aid, not a verdict. Method and script are in the README.

It matches numbers, not meaning, so a sourced number used for the wrong thing passes. I'd love drafts that fool it.

Code (MIT, zero dependencies): https://github.com/avinashgaurav/manti

**When to post:** a weekday, around 8 to 10am US Eastern. Stay in the thread for the first two hours and answer every comment.
