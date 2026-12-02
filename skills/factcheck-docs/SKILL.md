---
name: factcheck-docs
description: Manti. Fact-check a written document (PRD, exec update, launch plan, report, email, summary) against the notes, data or thread it was written from, and fix or flag made-up numbers, fake sources, wrong maths, broken dates, invented names, leftovers and vague claims. Use after you draft a work document from material the user gave you, and whenever the user asks to fact-check, verify, check numbers in, or review an AI-written document.
---

# Fact-check a document

A script checks the draft against its source material. It catches what a reader would call made up: figures not in the input, "studies show", sums that don't add up, wrong weekdays, names nobody mentioned.

## When to run it

- **After you draft a document from the user's material** (notes, a thread, data, a brief): check your own draft before you show it.
- **When the user asks** to fact-check, verify or review a document, theirs or another AI's.

## Steps

1. **Save the source.** Write exactly what the user gave you (their notes, pasted thread, data, earlier messages with facts) to a temp file, for example `/tmp/factcheck-source.md`. Only the user's own material: never add facts to the source to make a check pass. If there is no source material, skip `--source`; the maths, date, source-phrase, leftover and vague-claim checks still run.
2. **Save the draft** to a temp file, for example `/tmp/factcheck-draft.md`.
3. **Run the checker.** The script ships with this plugin, two folders above this skill's base directory:

   ```bash
   node "<this skill's base directory>/../../bin/manti.js" /tmp/factcheck-draft.md --source /tmp/factcheck-source.md --json
   ```

   If that path is not available, use `npx -y @avinashgaurav/manti` with the same arguments.

   To apply the safe fixes first (maths, weekdays, per-month vs per-year, table totals, fake "studies show" sources dropped, unsourced figures labelled as estimates), add `--fix`: the fixed draft goes to stdout and what is left goes to stderr. Read the fixed draft before using it.
4. **Act on the findings.**
   - **Your own draft:** fix every `error`. For each one, either use the figure from the source, compute it from the source and show the working, label it ("Assumption:", "Target:", "TBD"), or cut it. Never invent a source or a link to satisfy the check. Treat a `warning` on a figure or date the same way: if the user did not give it, label it or replace it with a placeholder such as `[date]` (do not add today's date or a deadline of your own as fact). Keep other warnings only when the user will clearly recognise them (their own company or product name), and say so. Fix `note`s that are cheap. Re-run until there are no errors.
   - **Someone else's document:** do not rewrite it silently. Report the findings grouped by severity, quote the line, and suggest the fix for each.
5. **Report briefly.** Give the score before and after (for your own draft), then list what you changed or what you flagged, one line each. Say which warnings you kept and why.

## Reading the result

- `error`: very likely wrong (an unsourced percent or money figure, a fake source, a sum that doesn't add up, an impossible date or wrong weekday).
- `warning`: needs a look (an unsourced count or duration, a name or link not in the input, the same metric with two values, a norm stated as fact like "usually").
- `note`: tidy up (placeholders such as `[TBD]` or `[link]`, hype words with no number behind them).
- Use `--allow Name1,Name2` for names that are fine without appearing in the source, such as the user's company or product.

The script matches numbers, not meaning. A sourced number used for the wrong thing passes, and a claim with no number ("customers love it") is not checked: read for those yourself.
