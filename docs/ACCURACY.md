# How accurate Manti is

[Back to README](../README.md)

Three tests, each with its limits. Short version: Manti is strong on sources, placeholders, maths, dates and anything with a number in it. It also catches claims that flip a status in your notes ("approved" when they say "being evaluated", "mandatory" when they say "preferred", "confirmed" when they say "not confirmed"). Claims with no number and no matching status line ("this improves cash flow") are what the optional AI double-check is for.

| Test | What it measures | Result |
| --- | --- | --- |
| Planted errors (`npm run bench`) | 799 mistakes planted one at a time into 12 hand-written docs | **745 caught on the right line (93%)**, 703 (88%) by the exact check built for that mistake; 2 notes on the 12 clean docs; Fix broke nothing |
| Outside test cases, unseen (`bench/external.js`) | Round 3: 24 docs from ChatGPT and Gemini, scored before any change | **48 of 79 caught (61%)**, or 48 of 82 (59%) if you count 3 key lines that the key itself calls correct; 5 false alarms on 6 clean docs. This is the fairest number: Manti had never seen these docs. |
| Outside test cases, after tuning | All three rounds, 58 docs, 190 mistakes | **164 of 190 (86%)**, 6 false alarms on 16 clean docs. Every round was used to improve the checks, so this is "these phrasings are handled", not a rate on new docs. |
| An AI judge (below) | Real Claude-written PM docs graded by Sonnet for invented figures | **19 of the 25** the judge failed (29 of 36 across all 173 drafts on disk) |

## Planted errors, per check

`node bench/run.js` plants one known error at a time into 12 hand-written, faithful drafts (PRD, exec update, launch plan, board memo, incident review, pricing note, OKRs and more) and records, per check, whether it fires on that line, what it flags on the clean drafts, and whether Fix repairs it without touching anything else. On 2 December 2026: 745 of 799 planted errors caught on the planted line (703 by the exact check; 2 now go to the more specific count check), 2 notes on the 12 clean drafts, and Fix broke nothing. By area: Sources 100%, Clarity 100%, Maths 98%, Completeness 97%, Dates 90%, Accuracy 84%. Many of these phrasings were added after earlier runs of this same benchmark missed them, so read it as "these phrasings are handled", and use the outside cases for an unbiased rate. Per-check results, every miss and the caveats are in [bench/RESULTS.md](../bench/RESULTS.md).

## Outside test cases

The planted-error docs were written by the same person who wrote the checks, so they flatter it. To get away from that, ChatGPT and Gemini were each asked to write 8 realistic notes-and-draft pairs with their own mistakes planted, 2 of them clean, plus an answer key. `node bench/external.js <files>` scores any set in that format (the prompt is in [bench/external-prompt.md](../bench/external-prompt.md); the case files themselves are kept out of the repo).

Three rounds, 58 docs, 190 planted mistakes. Each round was scored first, then used to improve the checks:

| Round | Docs | First score (unseen) | After tuning on it | False alarms on clean docs, after |
| --- | --- | --- | --- | --- |
| Rounds 1 and 2 | 34 | 54 of 111 (49%) | **90 of 111 (81%)** | 6 on 10, and 3 of those were right (the "clean" draft really did invent a date, or add something its notes put out of scope) |
| Round 3 | 24 | **48 of 79 (61%)** | **73 of 79 (92%)** | 0 on 6 (5 before) |

Round 3's answer keys listed 3 figures that the keys themselves called correct; those are not counted. Round 3 moved the first score from 49% to 61% on docs Manti had never seen, which is the best sign that the earlier fixes generalise. The next unseen round is the honest test of the round 3 fixes.

What round 3 added: targets and forecasts must appear in your notes as written (a "Target" column, "expected to reduce churn to 2%", "a 99.99% SLA", a key result), not merely be computable from them; status pairs ("not confirmed" vs "confirmed", "preferred" vs "mandatory", "did not approve" vs "will receive", "before approving" vs "approve immediately", "subject to sign-off" vs "sign-off will be completed"); hybrid vs fully remote; a cost called a saving; "all supplier categories" when the notes say 2; "rose by 4% to 118%, compared to 114%" as points; job titles written before a name ("Engineering Director Marcus") or as a label in the notes ("Design: Chloe"); a severity the notes never gave; and fewer false alarms from table headers, job-title words and "100% of users" in a rollout table.

What moved the number in rounds 1 and 2: two new checks (`notes-conflict` for status flips, `count-mismatch` for counts that differ, including "five" vs "three"), a check of claimed % changes against the table row they name, "nearly half" style fractions, a quote given to the wrong person, and a dozen smaller fixes. Every fix has a test, and each round was re-run against the planted-error benchmark so nothing that worked before broke.

What is still missed (26 of 190): claims with no number and no status line to contradict ("this improves cash flow", "implement automatic scaling across all environments", "publish a customer announcement"), totals that happen to be computable from other numbers in the notes, and one-off phrasings. A rule that flagged lines whose words barely appear in the notes was tried and dropped: it raised as many false alarms on clean drafts as real finds. The answer keys from both models were also wrong in places, so these numbers are approximate.

## Agreement with an AI judge

I ran it on 96 real drafts from the [pm-os plugin evals](https://github.com/avinashgaurav/pm-os/tree/main/plugin): 8 kinds of PM document, written by Claude with and without a "don't invent figures" skill, each graded by a Sonnet judge on the same rule ("every figure comes from the prompt or is labelled; no outside benchmarks or invented links"). The prompt was used as `--source`.

| Counting as "flagged" | Judge failed, we flagged | Judge failed, we missed | Judge passed, we flagged | Judge passed, we didn't |
| --- | --- | --- | --- | --- |
| Errors and warnings | **19 / 25** | 6 | 30 / 71 | 41 |
| Errors only | 3 / 25 | 22 | 1 / 71 | 70 |

Rerun on 2 December 2026 after the benchmark fixes (it was 32 / 71 and 2 / 25, 2 / 71 before). Both rows use the two checks that match the judge's rule, `unsourced-number` and `fake-source`.

What that means:

- **Errors and warnings catch most of what the judge catches** (19 of 25), at the cost of flagging about 42% of drafts the judge passed. Most of those extra flags are durations and counts ("within 14 days", "25, 50 and 100 seats") that the judge sometimes accepts and sometimes rejects; the judge itself is not consistent on them.
- **Errors alone are rare and usually right**, but most judge failures are warning-level: an invented duration, a count, a norm stated as fact.
- **It is a reviewer's aid, not a verdict.** It cannot tell a reasonable planning choice from a made-up fact; it tells you where to look.
- Small, one-off comparison, and I tuned the rules while looking at these drafts. Reproduce it with `node scripts/validate-against-judge.js <eval-result.json ...>`.

## The Claude Code skill

Tested with `claude plugin eval` (`evals/`), 3 runs each, with and without the plugin, judged by Sonnet, on 1 December 2026:

| Case | With the skill | Without |
| --- | --- | --- |
| Draft a CFO update from notes; final draft has no figure that isn't in the notes, computed from them, or labelled | **3 / 3** | 1 / 3 |
| Fact-check a draft with 5 planted errors; all 5 found | 3 / 3 | 3 / 3 |

Read with care: 2 cases, written by me. The first run of the drafting case scored 0 / 3 with the skill, because Claude kept a header date that was not in the notes; I changed the skill to replace such dates with `[date]` and reran that case. Without the skill, Claude already finds obvious planted errors when asked; the skill's gain is in checking its own drafts.

## Limits of these tests

- The judge comparison above covers `unsourced-number` and `fake-source` only (`ALL=1` runs every check, but the judge's rule is about figures and sources). The other checks are measured by the planted-error benchmark in `bench/`.

## Fixes from a tester's report (3 December 2026)

A tester checked a short weekly update with planted mistakes and reported five lines Manti did not flag: a count written as "Sign-ups this week: 12" in the notes, a job title outside the built-in list ("Marketing Associate"), "per month" vs "per year" with three words in between, "stopped" in the notes vs "still running" in the draft, and "nobody" or 0 in the notes vs "every" in the draft. All five are now caught and each has a regression test. A count that differs from a counting sentence in the notes is an error; one that differs from a labelled count ("Sign-ups: 12") is a warning, since labels are a looser source. These cases are in-sample: they say these phrasings are handled, and they do not change the unseen rate above. The planted-error benchmark kept 745 of 799 and 2 notes on clean drafts; the outside cases went from 163 to 164 of 190 with the same 6 false alarms.
