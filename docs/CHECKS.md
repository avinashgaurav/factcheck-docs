# What Manti checks

[Back to README](../README.md)

| Scorecard | Check | Catches | Needs notes |
| --- | --- | --- | --- |
| Accuracy | `unsourced-number` | Figures not in your notes, not computed from them, and not labelled as an estimate; targets, forecasts and SLAs must be in your notes as written | Yes |
| | `invented-name` | People, customers, tools or competitors your notes never mention | Yes |
| | `invented-quote` | Words in quote marks that nobody in your notes said | Yes |
| | `period-mismatch` | A per-month figure in your notes written as per year here, or the other way round | Yes |
| | `contradiction` | The same metric with two values in one doc | No |
| | `scale-mismatch` | Right digits, wrong size or unit: 1.2M in your notes, 12M here; 200 ms written as 200 s | Yes |
| | `rounding-drift` | Rounding that changes the story: 38.6% in your notes becomes "nearly 50%" | Yes |
| | `direction-flip` | "Rose" when the numbers fell, or when your notes say it went down | Partly |
| | `role-change` | Priya the PM in your notes becomes Priya the VP | Yes |
| | `notes-conflict` | The opposite of a status in your notes: "Azure is included" when it is out of scope, "approved" when it is being evaluated, "completed" when it is pending, a revenue figure when none was quantified | Yes |
| | `count-mismatch` | "10 existing customers" when your notes say 5, including numbers written as words ("five") | Yes |
| Maths | `math-error` | Percent changes, "X of Y (Z%)" and `a + b = c` that don't add up | No |
| | `table-total` | A Total row that doesn't match the rows above it | No |
| | `percent-points` | "Up 5%" when 20% to 25% is 5 points (a 25% rise) | No |
| Sources | `fake-source` | "Studies show", "according to Gartner", norms stated as fact, links not in your notes | Partly |
| | `overclaim` | "Guaranteed", "risk-free", "definitely": forecasts written as certainties | No |
| | `broken-link` | Empty links, example.com, "htps://", reference links never defined | No |
| Dates | `date-error` | Impossible dates, wrong weekdays, past dates written as plans, dates not in your notes | Partly |
| | `relative-date` | "Last quarter", "next month" in a doc that never says when it was written | No |
| Completeness | `missing-section` | A PRD with no risks or goals, a launch plan with no owner or rollback, an update with no ask | No |
| | `missing-owner` | Next steps or action items with no owner or no date | No |
| | `leftover` | `[TBD]`, `[link]`, "insert X here", `{{template}}` text | No |
| | `missing-fact` | Key figures in your notes that never made it into the draft | Yes |
| Clarity | `vague-claim` | "Significantly", "industry-leading", "best-in-class" with no number behind them | No |
| | `readability` | Jargon ("utilize", "move the needle"), 40-word sentences, a reading grade too high for busy readers | No |

A number counts as sourced if it is in your notes, or a reader could compute it from them (sums, differences, ratios, percentages, percent changes, monthly to yearly), including step by step through numbers the doc already derived. A sentence that says "assumption", "estimate", "target", "TBD" or similar is treated as labelled.

**Score:** the overall score starts at 100 and loses 10 per error, 3 per warning and 1 per note. Each of the six scorecard areas is scored the same way on its own checks.

**Fix:** `--fix` (or "Fix my draft" on the website) rewrites only what it can do without guessing: it corrects wrong maths, wrong weekdays, per-month vs per-year mix-ups and table totals; drops "studies show" style sources and marks the figure behind them "(estimate)"; labels unsourced figures "(estimate)"; softens certainty words; cuts hype adverbs; puts back the right scale, unit, rounded figure or job title from your notes; writes "5 points" for a points change; swaps jargon for plain words; and turns impossible dates into `[date]`. Invented quotes, names, owners, missing sections, links, contradictions, direction flips and relative dates are left for you, and listed. Fix never hides a problem: it marks a claim rather than quietly rewording it.
