# Manti

**The fact-checker for AI-written docs. Catch what the AI made up, before your boss does.**

You give an AI your notes and it gives back a PRD, an exec update or a launch plan. Somewhere in there is a "23% lift" you never said, a "studies show" with no study, a quote nobody said, or a launch date that falls on the wrong weekday. Manti reads the draft against what you actually gave the AI, runs 14 checks, scores it on six things a reviewer cares about, and fixes what it can.

It is a plain script, not another AI: fast, free, offline, and the same answer every time. (Manti is a mantis shrimp. They have the best eyes in the sea.)

**Use it in your browser: [avinashgaurav.github.io/manti](https://avinashgaurav.github.io/manti/)**. Paste text or drop a Word, PDF or markdown file; it all runs in the page and nothing is sent anywhere.

```
$ npx manti draft.md --source notes.md

draft.md against notes.md
Score 20/100 (F)  6 errors, 5 warnings, 5 notes
Accuracy 68  ·  Maths 80  ·  Sources 87  ·  Dates 90  ·  Completeness 96  ·  Clarity 99

  L1    note     missing-section  This looks like a PRD but has no section on goals or success metrics.
  L4    error    unsourced-number 68% is not in your input, not computed from it, and not labelled as an assumption or target.
  L4    error    fake-source      Cites "Studies show" but your input gives no such source. Name it and link it, or cut it.
  L5    warning  invented-name    "Globex" does not appear in your input. If it is a person, customer, tool or competitor, check it is real and relevant.
  ...

$ npx manti draft.md --source notes.md --fix > fixed.md
Fixed 6 things. 8 left for you ...
```

## What it checks

| Scorecard | Check | Catches | Needs notes |
| --- | --- | --- | --- |
| Accuracy | `unsourced-number` | Figures not in your notes, not computed from them, and not labelled as an estimate or target | Yes |
| | `invented-name` | People, customers, tools or competitors your notes never mention | Yes |
| | `invented-quote` | Words in quote marks that nobody in your notes said | Yes |
| | `period-mismatch` | A per-month figure in your notes written as per year here, or the other way round | Yes |
| | `contradiction` | The same metric with two values in one doc | No |
| Maths | `math-error` | Percent changes, "X of Y (Z%)" and `a + b = c` that don't add up | No |
| | `table-total` | A Total row that doesn't match the rows above it | No |
| Sources | `fake-source` | "Studies show", "according to Gartner", norms stated as fact, links not in your notes | Partly |
| | `overclaim` | "Guaranteed", "risk-free", "definitely": forecasts written as certainties | No |
| Dates | `date-error` | Impossible dates, wrong weekdays, past dates written as plans, dates not in your notes | Partly |
| Completeness | `missing-section` | A PRD with no risks or goals, a launch plan with no owner or rollback, an update with no ask | No |
| | `missing-owner` | Next steps or action items with no owner or no date | No |
| | `leftover` | `[TBD]`, `[link]`, "insert X here", `{{template}}` text | No |
| Clarity | `vague-claim` | "Significantly", "industry-leading", "best-in-class" with no number behind them | No |

A number counts as sourced if it is in your notes, or a reader could compute it from them (sums, differences, ratios, percentages, percent changes, monthly to yearly), including step by step through numbers the doc already derived. A sentence that says "assumption", "estimate", "target", "TBD" or similar is treated as labelled.

**Score:** the overall score starts at 100 and loses 10 per error, 3 per warning and 1 per note. Each of the six scorecard areas is scored the same way on its own checks.

**Fix:** `--fix` (or "Fix my draft" on the website) rewrites only what it can do without guessing: it corrects wrong maths, wrong weekdays, per-month vs per-year mix-ups and table totals; drops "studies show" style sources; removes quote marks from invented quotes; labels unsourced figures "(estimate)"; softens certainty words; cuts hype adverbs; and turns impossible dates into `[date]`. Names, owners, missing sections, links and contradictions are left for you, and listed.

## Usage

```bash
npx manti draft.md --source notes.md          # check a draft against your notes
npx manti draft.md -s thread.txt -s data.csv  # several sources
cat draft.md | npx manti - -s notes.md         # from stdin
npx manti draft.md                             # no source: maths, dates, sources, leftovers, vague claims only
npx manti draft.md -s notes.md --json          # machine-readable
npx manti draft.md -s notes.md --fail-under 80 # exit 1 below 80, for CI
npx manti draft.md -s notes.md --fix > fixed.md  # safe fixes; what's left goes to stderr
npx manti draft.md -s notes.md --allow Acme,Northwind   # names that are fine
```

From code:

```js
import { factcheck, fixAll } from "manti";
const { score, dimensions, findings } = factcheck(draft, { source: notes });
const { text } = fixAll(draft, (t) => factcheck(t, { source: notes }).findings);
```

Node 18 or later. No dependencies.

## Use it in Claude Code

The repo is also a Claude Code plugin with one skill. After Claude drafts a document from your notes, it runs the checker on its own draft, fixes every error (sources it, labels it or cuts it) and tells you what it changed. Ask it to fact-check someone else's doc and it reports the findings instead of rewriting.

```
/plugin marketplace add avinashgaurav/manti
/plugin install manti@manti
```

Tested with `claude plugin eval` (`evals/`), 3 runs each, with and without the plugin, judged by Sonnet, on 1 December 2026:

| Case | With the skill | Without |
| --- | --- | --- |
| Draft a CFO update from notes; final draft has no figure that isn't in the notes, computed from them, or labelled | **3 / 3** | 1 / 3 |
| Fact-check a draft with 5 planted errors; all 5 found | 3 / 3 | 3 / 3 |

Read with care: 2 cases, written by me. The first run of the drafting case scored 0 / 3 with the skill, because Claude kept a header date that was not in the notes; I changed the skill to replace such dates with `[date]` and reran that case. Without the skill, Claude already finds obvious planted errors when asked; the skill's gain is in checking its own drafts.

## How well does it agree with an AI judge?

I ran it on 96 real drafts from the [pm-os plugin evals](https://github.com/avinashgaurav/pm-os/tree/main/plugin): 8 kinds of PM document, written by Claude with and without a "don't invent figures" skill, each graded by a Sonnet judge on the same rule ("every figure comes from the prompt or is labelled; no outside benchmarks or invented links"). The prompt was used as `--source`.

| Counting as "flagged" | Judge failed, we flagged | Judge failed, we missed | Judge passed, we flagged | Judge passed, we didn't |
| --- | --- | --- | --- | --- |
| Errors and warnings | **19 / 25** | 6 | 32 / 71 | 39 |
| Errors only | 2 / 25 | 23 | 2 / 71 | 69 |

What that means:

- **Errors and warnings catch most of what the judge catches** (19 of 25), at the cost of flagging about 45% of drafts the judge passed. Most of those extra flags are durations and counts ("within 14 days", "25, 50 and 100 seats") that the judge sometimes accepts and sometimes rejects; the judge itself is not consistent on them.
- **Errors alone are rare and usually right**, but most judge failures are warning-level: an invented duration, a count, a norm stated as fact.
- **It is a reviewer's aid, not a verdict.** It cannot tell a reasonable planning choice from a made-up fact; it tells you where to look.
- Small, one-off comparison, and I tuned the rules while looking at these drafts. Reproduce it with `node scripts/validate-against-judge.js <eval-result.json ...>`.

## Limits

- English. The command line reads markdown or plain text; the website also reads Word (.docx) and PDF files, in your browser.
- From PDFs, tables and bullet lists come through as plain lines, so the table-total and owner checks only work on Word, markdown or text.
- It matches numbers, not meaning: a sourced number used for the wrong thing passes.
- Name detection is a heuristic on capitalised words; use `--allow` for your own company and product names.
- Claims without numbers ("customers love it") need an AI judge. That is the next layer.
- The judge comparison below was run with the original checks; the six new ones are covered by tests, not yet by that comparison.

## Roadmap

1. ~~Script checks, scorecard, CLI~~
2. ~~Paste-and-check web page~~ (`index.html`; runs in the browser, nothing is sent anywhere)
2b. ~~Six more checks, a six-part scorecard and safe auto-fix~~ (0.2.0)
3. ~~Claude Code skill: check drafts as they are written~~
4. AI-judge layer: unsupported claims, hearsay written as fact, missing essentials by doc type, commitments with no owner
5. Eval mode: test your own AI-writing prompts against cases, with and without a change

## License

MIT
