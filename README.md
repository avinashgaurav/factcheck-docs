<p align="center">
  <img src="assets/manti.svg" width="150" alt="Manti, a mantis shrimp with big gradient eyes">
</p>

<h1 align="center">Manti</h1>

<p align="center"><b>The fact-checker for AI-written docs. Catch what the AI made up, before your boss does.</b></p>

<p align="center">
  <a href="https://github.com/marketplace/actions/manti-fact-check-ai-written-docs"><img alt="GitHub Marketplace" src="https://img.shields.io/badge/Marketplace-Manti-2ea44f?logo=github"></a>
  <a href="https://www.npmjs.com/package/@avinashgaurav/manti"><img alt="npm" src="https://img.shields.io/npm/v/@avinashgaurav/manti?color=e11d48"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-14b8a6"></a>
</p>

<p align="center">
  <a href="https://avinashgaurav.github.io/manti/">Try it in your browser</a> ·
  <a href="#usage">CLI</a> ·
  <a href="#in-a-pull-request-github-action">GitHub Action</a> ·
  <a href="#use-it-in-claude-code">Claude Code</a> ·
  <a href="#how-accurate-is-it">How accurate</a>
</p>

You give an AI your notes and it gives back a PRD, an exec update or a launch plan. Somewhere in there is a "23% lift" you never said, a "studies show" with no study, a quote nobody said, a VP who is really a PM, or a launch date that falls on the wrong weekday, or "approved" when your notes say "pending". Manti reads the draft against what you actually gave the AI, runs 25 checks, shows where the points went across six areas, and fixes what it can.

**What it catches**

- **Numbers:** figures not in your notes, wrong percentages and totals, points written as percent, monthly written as yearly, 1.2M written as 12M
- **Sources:** "studies show", quotes nobody said, names (people, customers, tools, competitors) your notes never mention
- **People and dates:** changed job titles, wrong weekdays, impossible dates, "next month" in a doc with no date
- **Your notes:** claims they contradict, like approved vs pending, confirmed vs not confirmed, mandatory vs preferred, or a date your notes say was never announced
- **Completeness:** next steps with no owner or deadline, leftover [TBD]s, sections a PRD or plan should have

It is a plain script, not another AI: fast, free, private, and the same answer every time. An optional AI double-check is there for reworded claims, with your own key. (Manti is a mantis shrimp. They have the best eyes in the sea.)

[![Manti: a draft checked against its notes, with 30% corrected to 21.4%, a made-up source flagged, a job title and a weekday fixed](og.png)](https://avinashgaurav.github.io/manti/)

**On the website** ([avinashgaurav.github.io/manti](https://avinashgaurav.github.io/manti/)) you paste text or drop a Word, PDF or markdown file; everything runs in the page and nothing is uploaded. You get each flag explained under its line, "Fix my draft" with a reason for every change, a summary to paste into Slack, and a share link that carries the draft inside the link itself. Try the PRD, exec update or launch plan examples to see it work.

```
$ npx @avinashgaurav/manti draft.md --source notes.md

draft.md against notes.md
Score 14/100 (F)  6 errors, 7 warnings, 5 notes
Accuracy 68  ·  Maths 80  ·  Sources 84  ·  Dates 87  ·  Completeness 96  ·  Clarity 99

  L1    note     missing-section  This looks like a PRD but has no section on goals or success metrics.
  L4    error    unsourced-number 68% is not in your input, not computed from it, and not labelled as an assumption or target.
  L4    error    fake-source      Cites "Studies show" but your input gives no such source. Name it and link it, or cut it.
  L5    warning  invented-name    "Globex" does not appear in your input. If it is a person, customer, tool or competitor, check it is real and relevant.
  ...

$ npx @avinashgaurav/manti draft.md --source notes.md --fix > fixed.md
Fixed 5 things. 10 left for you ...
```

## What it checks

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

<a id="usage"></a>
## Usage

```bash
npx @avinashgaurav/manti draft.md --source notes.md                       # check a draft against your notes
npx @avinashgaurav/manti draft.md -s thread.txt -s data.csv               # several sources
cat draft.md | npx @avinashgaurav/manti - -s notes.md                     # from stdin
npx @avinashgaurav/manti draft.md                                         # no source: maths, dates, sources, leftovers, vague claims only
npx @avinashgaurav/manti draft.md -s notes.md --json                      # machine-readable
npx @avinashgaurav/manti draft.md -s notes.md --fail-under 80             # exit 1 below 80, for CI
npx @avinashgaurav/manti draft.md -s notes.md --fix > fixed.md            # safe fixes; what's left goes to stderr
npx @avinashgaurav/manti draft.md -s notes.md --allow Acme,Northwind      # names that are fine
ANTHROPIC_API_KEY=... npx @avinashgaurav/manti draft.md -s notes.md --ai  # add the optional AI double-check
GEMINI_API_KEY=... npx @avinashgaurav/manti draft.md -s notes.md --ai     # same, with Gemini
```

From code (`npm i @avinashgaurav/manti`):

```js
import { factcheck, fixAll } from "@avinashgaurav/manti";
const { score, dimensions, findings } = factcheck(draft, { source: notes });
const { text } = fixAll(draft, (t) => factcheck(t, { source: notes }).findings);
```

Node 18 or later. No dependencies.

## In a pull request (GitHub Action)

Listed on the [GitHub Marketplace](https://github.com/marketplace/actions/manti-fact-check-ai-written-docs). Put docs in your repo and Manti checks each one a PR adds or changes: every finding shows on its line in the PR, a score table goes in the job summary, and the job fails below `fail-under`. Notes are picked up from a sibling `<name>.notes.md` or `<name>.source.md`, or set with `source`.

```yaml
# .github/workflows/manti.yml
name: manti
on: pull_request
permissions:
  contents: read
jobs:
  docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: avinashgaurav/manti@v1
        with:
          fail-under: 70          # 0 to only annotate
          # files: "docs/**/*.md"  # default: the .md files changed in the PR
          # source: notes/q3.md    # default: <name>.notes.md next to each doc
          # allow: Acme,Northwind
```

No AI and no secrets: it runs the same checks as the CLI, on the runner, using the runner's Node (GitHub-hosted runners have it; on a self-hosted runner, add `actions/setup-node` first).

## AI double-check (optional)

The rules catch what can be checked exactly. A claim that was reworded ("revenue grew because of the new pricing" when your notes give no cause) needs a reader. `--ai` (or the AI switch on the website) sends the draft and your notes to Claude or Gemini with **your own** key (`ANTHROPIC_API_KEY`, or `GEMINI_API_KEY` from Google AI Studio, which has a free tier) and adds what it finds as `ai-claim` findings under Accuracy.

- Off by default. Without it, nothing leaves your machine.
- Every AI finding must quote your draft word for word; anything it can't point to is dropped, so it can't invent problems on lines that don't exist.
- AI suggestions are shown, never applied by Fix.
- Uses `claude-opus-5-5` by default (`--ai-model` to change). On the website the key stays in your browser and is sent only to `api.anthropic.com`.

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

## How accurate is it?

Three tests, each with its limits. Short version: Manti is strong on sources, placeholders, maths, dates and anything with a number in it. It also catches claims that flip a status in your notes ("approved" when they say "being evaluated", "mandatory" when they say "preferred", "confirmed" when they say "not confirmed"). Claims with no number and no matching status line ("this improves cash flow") are what the optional AI double-check is for.

| Test | What it measures | Result |
| --- | --- | --- |
| Planted errors (`npm run bench`) | 799 mistakes planted one at a time into 12 hand-written docs | **745 caught on the right line (93%)**, 705 (88%) by the exact check built for that mistake; 2 notes on the 12 clean docs; Fix broke nothing |
| Outside test cases, unseen (`bench/external.js`) | Round 3: 24 docs from ChatGPT and Gemini, scored before any change | **48 of 79 caught (61%)**, or 48 of 82 (59%) if you count 3 key lines that the key itself calls correct; 5 false alarms on 6 clean docs. This is the fairest number: Manti had never seen these docs. |
| Outside test cases, after tuning | All three rounds, 58 docs, 190 mistakes | **163 of 190 (86%)**, 6 false alarms on 16 clean docs. Every round was used to improve the checks, so this is "these phrasings are handled", not a rate on new docs. |
| An AI judge (below) | Real Claude-written PM docs graded by Sonnet for invented figures | **19 of the 25** the judge failed (29 of 36 across all 173 drafts on disk) |

### Planted errors, per check

`node bench/run.js` plants one known error at a time into 12 hand-written, faithful drafts (PRD, exec update, launch plan, board memo, incident review, pricing note, OKRs and more) and records, per check, whether it fires on that line, what it flags on the clean drafts, and whether Fix repairs it without touching anything else. On 2 December 2026: 745 of 799 planted errors caught on the planted line (705 by the exact check), 2 notes on the 12 clean drafts, and Fix broke nothing. By area: Sources 100%, Clarity 100%, Maths 98%, Completeness 97%, Dates 90%, Accuracy 84%. Many of these phrasings were added after earlier runs of this same benchmark missed them, so read it as "these phrasings are handled", and use the outside cases for an unbiased rate. Per-check results, every miss and the caveats are in [bench/RESULTS.md](bench/RESULTS.md).

### Outside test cases

The planted-error docs were written by the same person who wrote the checks, so they flatter it. To get away from that, ChatGPT and Gemini were each asked to write 8 realistic notes-and-draft pairs with their own mistakes planted, 2 of them clean, plus an answer key. `node bench/external.js <files>` scores any set in that format (the prompt is in [bench/external-prompt.md](bench/external-prompt.md); the case files themselves are kept out of the repo).

Three rounds, 58 docs, 190 planted mistakes. Each round was scored first, then used to improve the checks:

| Round | Docs | First score (unseen) | After tuning on it | False alarms on clean docs, after |
| --- | --- | --- | --- | --- |
| Rounds 1 and 2 | 34 | 54 of 111 (49%) | **90 of 111 (81%)** | 6 on 10, and 3 of those were right (the "clean" draft really did invent a date, or add something its notes put out of scope) |
| Round 3 | 24 | **48 of 79 (61%)** | **73 of 79 (92%)** | 0 on 6 (5 before) |

Round 3's answer keys listed 3 figures that the keys themselves called correct; those are not counted. Round 3 moved the first score from 49% to 61% on docs Manti had never seen, which is the best sign that the earlier fixes generalise. The next unseen round is the honest test of the round 3 fixes.

What round 3 added: targets and forecasts must appear in your notes as written (a "Target" column, "expected to reduce churn to 2%", "a 99.99% SLA", a key result), not merely be computable from them; status pairs ("not confirmed" vs "confirmed", "preferred" vs "mandatory", "did not approve" vs "will receive", "before approving" vs "approve immediately", "subject to sign-off" vs "sign-off will be completed"); hybrid vs fully remote; a cost called a saving; "all supplier categories" when the notes say 2; "rose by 4% to 118%, compared to 114%" as points; job titles written before a name ("Engineering Director Marcus") or as a label in the notes ("Design: Chloe"); a severity the notes never gave; and fewer false alarms from table headers, job-title words and "100% of users" in a rollout table.

What moved the number in rounds 1 and 2: two new checks (`notes-conflict` for status flips, `count-mismatch` for counts that differ, including "five" vs "three"), a check of claimed % changes against the table row they name, "nearly half" style fractions, a quote given to the wrong person, and a dozen smaller fixes. Every fix has a test, and each round was re-run against the planted-error benchmark so nothing that worked before broke.

What is still missed (27 of 190): claims with no number and no status line to contradict ("this improves cash flow", "implement automatic scaling across all environments", "publish a customer announcement"), totals that happen to be computable from other numbers in the notes, and one-off phrasings. A rule that flagged lines whose words barely appear in the notes was tried and dropped: it raised as many false alarms on clean drafts as real finds. The answer keys from both models were also wrong in places, so these numbers are approximate.

### Agreement with an AI judge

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

## Limits

- English. The command line reads markdown or plain text; the website also reads Word (.docx) and PDF files, in your browser.
- From PDFs, tables and bullet lists come through as plain lines, so the table-total and owner checks only work on Word, markdown or text.
- It matches numbers, not meaning: a sourced number used for the wrong thing passes.
- Name detection is a heuristic on capitalised words; use `--allow` for your own company and product names.
- Claims without numbers are caught only when your notes say the opposite ("approved" when the notes say pending). Others ("customers love it") need a reader: use the optional AI double-check.
- Numbers written as words and fractions like "nearly half" are read only where they can be compared with your notes.
- A made-up figure that happens to be computable from other numbers in your notes can pass.
- The judge comparison above covers `unsourced-number` and `fake-source` only (`ALL=1` runs every check, but the judge's rule is about figures and sources). The other checks are measured by the planted-error benchmark in `bench/`.

## Roadmap

1. ~~Script checks, scorecard, CLI~~
2. ~~Paste-and-check web page~~ (`index.html`; runs in the browser, nothing is sent anywhere)
2b. ~~Six more checks, a six-part scorecard and safe auto-fix~~ (0.2.0)
2c. ~~Eleven more checks (25 in all), a GitHub Action, and an optional AI double-check~~ (0.3.0)
2d. ~~Claims that clash with your notes, Claude or Gemini double-check with a model picker, GitHub Marketplace listing~~ (0.4.0)
3. ~~Claude Code skill: check drafts as they are written~~
4. Chrome extension: check a doc where you write it
5. Eval mode: test your own AI-writing prompts against cases, with and without a change

## License

MIT
