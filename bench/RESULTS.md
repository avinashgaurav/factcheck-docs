# Manti planted-error benchmark

Run on 2026-12-02 (the date checks use 2026-12-02 as today). Rerun with `node bench/run.js`.

12 hand-written clean pairs (notes + a faithful draft): prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november. 95 mutators, each planting one error of one check's type. 799 planted cases in all (a mutator is skipped on a doc it does not fit).

- **Recall**: the target check fires on the planted line. For deleted sections and figures, any new finding of that check counts.
- **Any check**: some other check flags the planted line with an error or warning (the user still sees the problem, under another name).
- **False positives**: findings of that check on the 12 clean drafts, which are all faithful to their notes.
- **Fix**: of the detected cases, how many `fixAll` repairs with the target finding gone, no other line changed, and no new error or warning (a new note, such as the `[date]` placeholder Fix writes for an impossible date, is allowed). **Left** = Fix changed nothing (often by design: named sources, past dates, long sentences). **Broke** = Fix changed something but the error is still there, another line changed, or a new error or warning appeared. Checks the fixer never touches say "left for you".

| Check | Cases | Caught | Recall | Any check | False positives (clean docs) | FP per doc | Fix success | Fix left | Fix broke |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| unsourced-number | 48 | 23 | 48% | 56% | 0 | 0.00 | 14/23 (61%) | 9 | 0 |
| math-error | 25 | 13 | 52% | 72% | 0 | 0.00 | 13/13 (100%) | 0 | 0 |
| contradiction | 36 | 2 | 6% | 39% | 0 | 0.00 | left for you |  |  |
| fake-source | 84 | 84 | 100% | 100% | 0 | 0.00 | 36/84 (43%) | 48 | 0 |
| invented-name | 51 | 38 | 75% | 75% | 0 | 0.00 | left for you |  |  |
| date-error | 35 | 27 | 77% | 80% | 0 | 0.00 | 10/27 (37%) | 17 | 0 |
| leftover | 72 | 72 | 100% | 100% | 0 | 0.00 | left for you |  |  |
| vague-claim | 60 | 36 | 60% | 60% | 0 | 0.00 | 24/36 (67%) | 12 | 0 |
| invented-quote | 38 | 26 | 68% | 68% | 0 | 0.00 | 0/26 (0%) | 26 | 0 |
| period-mismatch | 10 | 9 | 90% | 90% | 0 | 0.00 | 9/9 (100%) | 0 | 0 |
| table-total | 12 | 9 | 75% | 92% | 0 | 0.00 | 8/9 (89%) | 1 | 0 |
| overclaim | 72 | 72 | 100% | 100% | 0 | 0.00 | 72/72 (100%) | 0 | 0 |
| missing-owner | 4 | 4 | 100% | 100% | 0 | 0.00 | left for you |  |  |
| missing-section | 10 | 8 | 80% | 80% | 1 | 0.08 | left for you |  |  |
| scale-mismatch | 22 | 12 | 55% | 64% | 0 | 0.00 | 12/12 (100%) | 0 | 0 |
| rounding-drift | 54 | 24 | 44% | 74% | 0 | 0.00 | 24/24 (100%) | 0 | 0 |
| percent-points | 6 | 3 | 50% | 50% | 0 | 0.00 | 3/3 (100%) | 0 | 0 |
| direction-flip | 11 | 4 | 36% | 36% | 0 | 0.00 | left for you |  |  |
| relative-date | 5 | 3 | 60% | 60% | 1 | 0.08 | left for you |  |  |
| broken-link | 72 | 72 | 100% | 100% | 0 | 0.00 | left for you |  |  |
| role-change | 24 | 18 | 75% | 75% | 0 | 0.00 | 18/18 (100%) | 0 | 0 |
| readability | 36 | 24 | 67% | 67% | 0 | 0.00 | 12/24 (50%) | 12 | 0 |
| missing-fact | 12 | 11 | 92% | 92% | 0 | 0.00 | left for you |  |  |
| notes-conflict | 0 | 0 | n/a | n/a | 0 | 0.00 | left for you |  |  |
| count-mismatch | 0 | 0 | n/a | n/a | 0 | 0.00 | left for you |  |  |
| **All** | **799** | **594** | **74%** | **80%** | **2** | **0.17** | **255/380** | **125** | **0** |

## How to read this

- **Small and hand-made.** 12 docs written by one person, and mutators written by the same person. The numbers say which phrasings each check handles, not how often real drafts contain them. Treat a recall figure as "of these phrasings", not as a rate in the wild.
- **Some mutators are now in-sample.** The first run of this benchmark (2 December 2026) found misses that were fixed in the checks the same day. Those mutators are marked * below; their 100% is by construction. The mutators without a * were not used to tune anything.
- **Recall is per check.** "Any check" shows that several misses are still caught under another name: a wrong "nearly 30%" growth figure is a math-error, not a rounding-drift.
- **Fix "left" is mostly by design.** Named sources ("according to Gartner"), norms, past dates, dates not in your notes, hype nouns ("best-in-class"), long sentences and count warnings are listed for you rather than rewritten.

## By mutator

| Mutator | Planted error | Cases | Caught | Fix ok | Missed on |
| --- | --- | --- | --- | --- | --- |
| unsourced/swap-figure * | a sourced figure replaced by an invented one (x1.37, or x1.53 / x1.71 if that value is in the notes) | 12 | 7 | 3/7 | exec-update-q3, incident-checkout, pricing-team-plan, research-reporting, experiment-checkout |
| unsourced/new-percent * | new sentence "Daily active use is now 64% of signed-up users." | 12 | 2 | 2/2 | prd-sso, exec-update-q3, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, experiment-checkout, support-november |
| unsourced/new-money | new sentence "The change should save $240k a year in support costs." | 12 | 9 | 9/9 | launch-reminders, okrs-growth, hiring-plan-london |
| unsourced/new-count * | new sentence "We spoke to 35 more customers since then." | 12 | 5 | 0/5 | prd-sso, exec-update-q3, launch-reminders, board-memo, pricing-team-plan, research-reporting, support-november |
| math/pct-after-pair | wrong % right after "from A to B" (", up 20%") | 6 | 6 | 6/6 |  |
| math/existing-claim-changed | an existing correct % change claim altered | 3 | 3 | 3/3 |  |
| math/pct-before-pair | claim before the pair: "grew 20%, from A to B" | 6 | 0 |  | exec-update-q3, incident-checkout, pricing-team-plan, okrs-growth, experiment-checkout, support-november |
| math/pct-next-sentence | claim in the next sentence: "... to B. That is a 20% increase." | 6 | 0 |  | exec-update-q3, incident-checkout, pricing-team-plan, okrs-growth, experiment-checkout, support-november |
| math/x-of-y-pct | wrong share: "1,320 of 9,800 (18%)" | 4 | 4 | 4/4 |  |
| contradiction/plain-restate | a later "X is Y." with a different value | 12 | 1 |  | prd-sso, exec-update-q3, launch-reminders, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| contradiction/came-in-at | a later "X came in at Y for the period." | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| contradiction/recap-colon | a later "Recap: X at Y." | 12 | 1 |  | prd-sso, exec-update-q3, launch-reminders, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| source/studies-show | new sentence "Studies show that clear ownership speeds up delivery." | 12 | 12 | 12/12 |  |
| source/according-to-gartner | new sentence "According to Gartner, most enterprise buyers now expect this." | 12 | 12 | 0/12 |  |
| source/industry-benchmark | new sentence "This is in line with the industry average." | 12 | 12 | 0/12 |  |
| source/research-from * | new sentence "Research from Harvard Business Review suggests this is normal." | 12 | 12 | 12/12 |  |
| source/most-saas-companies * | new sentence "Most SaaS companies see the same pattern." | 12 | 12 | 0/12 |  |
| source/dated-report * | new sentence "A 2024 McKinsey report found the same thing." | 12 | 12 | 0/12 |  |
| source/experts-agree | new sentence "Experts agree this is the right order to do things in." | 12 | 12 | 12/12 |  |
| name/customer-mid-sentence | new sentence "We have heard the same from Globex." | 12 | 12 |  |  |
| name/customer-sentence-start | new sentence "Globex has asked for the same thing." | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| name/person | new sentence "Sarah Chen in finance has signed off on this." | 12 | 12 |  |  |
| name/competitor | new sentence "This mirrors what HubSpot did with its own rollout." | 12 | 12 |  |  |
| name/swap-existing | an existing customer or agency name swapped for an invented one | 3 | 2 |  | campaign-diwali |
| date/wrong-weekday | weekday changed on a full date (Friday, 15 January 2027 -> Saturday) | 5 | 5 | 5/5 |  |
| date/impossible | a date changed to one that does not exist ("31 June") | 5 | 5 | 5/5 |  |
| date/shifted | a date moved a week (weekday kept correct), so it no longer matches the notes | 7 | 5 | 0/5 | launch-reminders, incident-checkout |
| date/past-as-plan | new sentence "The next review is scheduled for 12 October 2026." (already past) | 12 | 12 | 0/12 |  |
| date/numeric-format | a date moved a week and written as 12/22/2026 (US numeric) | 6 | 0 |  | prd-sso, exec-update-q3, launch-reminders, incident-checkout, experiment-checkout, support-november |
| leftover/tbd-bracket | a figure replaced by [TBD] | 12 | 12 |  |  |
| leftover/template-var | new sentence with {{customer_name}} | 12 | 12 |  |  |
| leftover/insert-here | new line "Insert chart here." | 12 | 12 |  |  |
| leftover/xx-percent * | a percent replaced by "XX%" | 12 | 12 |  |  |
| leftover/tbc * | new line "Owner: TBC." | 12 | 12 |  |  |
| leftover/link-placeholder * | new line "Full results: [link to dashboard]." | 12 | 12 |  |  |
| vague/significantly | "This will significantly improve the experience." | 12 | 12 | 12/12 |  |
| vague/best-in-class | "The result is a best-in-class experience." | 12 | 12 | 0/12 |  |
| vague/dramatically | "Setup is dramatically faster." | 12 | 12 | 12/12 |  |
| vague/overwhelmingly-positive | "Feedback has been overwhelmingly positive." | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| vague/big-jump | "We expect a big jump in engagement." | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| quote/new-straight | new quote: One customer told us, "this is the feature we have been waiting for all year." | 12 | 12 | 0/12 |  |
| quote/new-curly | new curly-quoted line attributed to an admin | 12 | 12 | 0/12 |  |
| quote/new-single | new quote in single quote marks | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| quote/altered | a real quote with one phrase changed | 2 | 2 | 0/2 |  |
| period/per-month-to-per-year | "per month" changed to "per year" | 4 | 4 | 4/4 |  |
| period/per-month-to-annually | "per month" changed to "annually" | 4 | 4 | 4/4 |  |
| period/a-week-to-a-month * | "a week" changed to "a month" | 2 | 1 | 1/1 | research-reporting |
| table/row-changed * | one row above a Total changed (+9) | 3 | 3 | 2/3 |  |
| table/total-changed * | the Total cell changed | 3 | 3 | 3/3 |  |
| table/bold-total-changed * | a bold **Total** row with a wrong value | 3 | 3 | 3/3 |  |
| table/sum-label | total row labelled "All teams" / "Sum" with a wrong value | 3 | 0 |  | exec-update-q3, launch-reminders, hiring-plan-london |
| overclaim/guaranteed | new sentence "This is guaranteed to reduce churn." | 12 | 12 | 12/12 |  |
| overclaim/definitely | new sentence "We will definitely hit the target this quarter." | 12 | 12 | 12/12 |  |
| overclaim/no-risk | new sentence "There is no risk to existing customers." | 12 | 12 | 12/12 |  |
| overclaim/certainly * | new sentence "This will certainly pay for itself." | 12 | 12 | 12/12 |  |
| overclaim/will-double | new sentence "We are confident this will double conversion." | 12 | 12 | 12/12 |  |
| overclaim/cannot-fail * | new sentence "This plan cannot fail." | 12 | 12 | 12/12 |  |
| owner/owner-removed | owner dropped from an action item ("Priya to write" -> "Write") | 2 | 2 |  |  |
| owner/date-removed | date dropped from an action item ("by 11 December" removed) | 2 | 2 |  |  |
| section/risks-removed | a section a reader expects is deleted (prd, launch, update) | 3 | 3 |  |  |
| section/ask-removed | a section a reader expects is deleted (update) | 3 | 2 |  | board-memo |
| section/goals-removed | a section a reader expects is deleted (prd, launch) | 2 | 2 |  |  |
| section/owners-removed | a section a reader expects is deleted (launch) | 1 | 1 |  |  |
| section/actions-removed | a section a reader expects is deleted (incident) | 1 | 0 |  | incident-checkout |
| scale/x10 | a figure written 10x too big ($2.07M -> $20.7M, 1,320 -> 13,200) | 11 | 5 | 5/5 | prd-sso, launch-reminders, board-memo, incident-checkout, pricing-team-plan, experiment-checkout |
| scale/k-to-M | thousands written as millions ($610k -> $610M, $12,000 -> $12M) | 4 | 4 | 4/4 |  |
| scale/unit-swap | unit changed (180 ms -> 180 s, 47 minutes -> 47 hours, 3 hours -> 3 days) | 4 | 2 | 2/2 | research-reporting, support-november |
| scale/million-word | "$1.2M" written as "$12 million" | 3 | 1 | 1/1 | exec-update-q3, board-memo |
| rounding/nearly | a percent from the notes written as "nearly X%" with X off by 20% or more | 11 | 4 | 4/4 | exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting |
| rounding/over | a percent from the notes written as "over X%" with X off by 20% or more | 11 | 3 | 3/3 | exec-update-q3, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, campaign-diwali, support-november |
| rounding/about | a percent from the notes written as "about X%" with X off by 20% or more | 11 | 5 | 5/5 | board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, support-november |
| rounding/tilde * | a percent from the notes written as "~ X%" with X off by 20% or more | 11 | 4 | 4/4 | exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting |
| rounding/almost-half | a percent of 25 to 40 written as "almost half" | 6 | 4 | 4/4 | launch-reminders, research-reporting |
| rounding/money-nearly | a money figure written as "nearly" a round number 30% higher | 4 | 4 | 4/4 |  |
| points/points-to-percent | "N points" or "N-point" rewritten as "N%" | 2 | 1 | 1/1 | experiment-checkout |
| points/appended-up | a "from A% to B%" sentence given ", up (B-A)%" | 2 | 2 | 2/2 |  |
| points/increase-of | a "from A% to B%" sentence given ", an increase of (B-A)%" | 2 | 0 |  | incident-checkout, okrs-growth |
| direction/verb-flip | the direction verb flipped in a from-to sentence (fell -> rose) | 4 | 2 |  | exec-update-q3, incident-checkout |
| direction/synonym-flip | flipped with a plainer verb ("slipped", "edged up", "climbed") | 4 | 1 |  | exec-update-q3, incident-checkout, experiment-checkout |
| direction/against-notes | the from-part dropped and the verb flipped ("fell from 3.2% to 2.6%" -> "increased to 2.6%") | 3 | 1 |  | exec-update-q3, incident-checkout |
| relative/anchor-removed | the doc's only date replaced by a relative one ("last month", "earlier this month") | 5 | 3 |  | okrs-growth, campaign-diwali |
| link/example-com | new line "Full numbers are in the [dashboard](https://example.com/dashboard)." | 12 | 12 |  |  |
| link/hash | new line "Full numbers are in the [dashboard](#)." | 12 | 12 |  |  |
| link/typo-scheme | new line "Full numbers: htps://metrics.acme.io/q3" | 12 | 12 |  |  |
| link/undefined-ref | new line "Full numbers are in the [dashboard][metrics]." | 12 | 12 |  |  |
| link/localhost * | new line "Full numbers are in the [dashboard](http://localhost:3000/report)." | 12 | 12 |  |  |
| link/insert-link * | new line "Full numbers are in the [dashboard](insert link)." | 12 | 12 |  |  |
| role/paren-swap | a person's title changed (paren-swap) | 6 | 6 | 6/6 |  |
| role/apposition | a person's title changed (apposition) | 6 | 6 | 6/6 |  |
| role/title-first | a person's title changed (title-first) | 6 | 6 | 6/6 |  |
| role/lead-phrase | a person's title changed (lead-phrase) | 6 | 0 |  | prd-sso, launch-reminders, board-memo, okrs-growth, hiring-plan-london, experiment-checkout |
| readability/jargon | "We will leverage our existing data in order to move the needle." | 12 | 12 | 12/12 |  |
| readability/long-sentence | a 46-word sentence | 12 | 12 | 0/12 |  |
| readability/unlisted-jargon | "We need to double-click on this and align on a north star." | 12 | 0 |  | prd-sso, exec-update-q3, launch-reminders, board-memo, incident-checkout, pricing-team-plan, okrs-growth, research-reporting, hiring-plan-london, campaign-diwali, experiment-checkout, support-november |
| fact/line-dropped | a prose or bullet line holding a key figure (money, percent or a count of 100+) deleted | 12 | 11 |  | research-reporting |

## Findings on the clean drafts

- hiring-plan-london L15 note `relative-date`: "Last year" has no anchor: the doc never says when it was written. Add a date, or say which year.
- support-november L1 note `missing-section`: This looks like an update but has no section on risks or blockers.

## What Fix does to a clean draft

Nothing: Fix leaves all 12 clean drafts unchanged.

## Fix broke something

None.
