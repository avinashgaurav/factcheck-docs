# Prompt for outside test cases

Paste this into another model (ChatGPT, Gemini, Claude) or give it to a colleague. Save each answer as a `.md` file in `bench/external/` (git-ignored) and run `node bench/external.js bench/external/*.md`. Answer keys written this way are sometimes wrong, so read every miss before trusting the number.

```
I'm testing a tool that checks AI-written work documents against the notes they were written from. I need realistic test cases with mistakes planted in them, plus an answer key.

Write 8 test cases. Each case has:
1. NOTES: what a product manager gave an AI. Messy and realistic, like meeting notes, a Slack thread, data points, names with roles, dates with years, money, percentages. 6 to 15 lines.
2. DRAFT: the document the AI wrote from those notes. Markdown, 12 to 30 lines. Vary the type across cases: PRD, exec update, launch plan, board memo, incident review, pricing proposal, OKRs, hiring plan. Use headings, bullets, and at least one table across the set.
3. ERRORS: the answer key, listing every mistake you planted in the draft.

Plant 3 to 6 mistakes per draft, the way a real AI gets things wrong. Mix these kinds, and write each one naturally:
- a number that isn't in the notes and can't be worked out from them
- wrong maths: a percent change, "X of Y (Z%)", or a total that doesn't add up
- a figure with the right digits at the wrong scale or unit (1.2M vs 12M, ms vs s, minutes vs hours)
- a monthly figure written as yearly, or the other way round
- "up 5%" when it went from 20% to 25% (that's 5 points)
- a rounded figure that changes the story ("nearly half" when the notes say 38%)
- up written as down, or down as up
- a made-up source ("studies show", "according to Gartner", "industry average")
- a quote nobody in the notes said
- a person, customer or competitor who isn't in the notes
- someone's job title changed
- a wrong weekday for a date, an impossible date, or a date not in the notes
- a promise stated as certain ("guaranteed", "zero risk")
- an action item with no owner or no deadline
- a key figure from the notes left out of the draft
- "last quarter" or "next month" in a doc that never says when it was written
- a placeholder left in, like [TBD] or a broken link

Also include 2 CLEAN cases, where the draft is completely faithful to the notes and ERRORS says "none". Paraphrasing is fine in clean cases; inventing is not.

Rules:
- Don't make the mistakes obvious or label them in the draft.
- Line numbers in ERRORS count from line 1 of the DRAFT, including headings and blank lines.
- Use exactly this format and nothing else:

=== CASE 1 ===
TYPE: <doc type>
--- NOTES ---
<notes>
--- DRAFT ---
<draft>
--- ERRORS ---
<line number> | <kind of mistake, in a few words> | <what the draft says> | <what the notes actually say>
(one line per mistake, or the single word: none)
=== CASE 2 ===
...
```
