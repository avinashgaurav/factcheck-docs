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
  <a href="#quick-start">Quick start</a> ·
  <a href="docs/USAGE.md">Full usage</a> ·
  <a href="docs/CHECKS.md">All 25 checks</a> ·
  <a href="docs/ACCURACY.md">Accuracy</a>
</p>

You give an AI your notes and it writes the PRD, the exec update or the launch plan. Somewhere in it is a "23% lift" you never said, a "studies show" with no study, or "approved" when your notes say "pending". Manti checks the draft against your notes, shows each problem on its line, and fixes what it safely can.

It is a plain script, not another AI: fast, free, private, and the same answer every time.

[![Manti checking a draft against its notes](og.png)](https://avinashgaurav.github.io/manti/)

## What it catches

- **Numbers:** figures not in your notes, wrong percentages and totals, points written as percent, monthly written as yearly, 1.2M written as 12M
- **Sources:** "studies show", quotes nobody said, names your notes never mention
- **People and dates:** changed job titles, wrong weekdays, impossible dates, "next month" with no date
- **Your notes:** claims they contradict, like approved vs pending or mandatory vs preferred
- **Completeness:** next steps with no owner or deadline, leftover [TBD]s, missing sections

25 checks in all: [docs/CHECKS.md](docs/CHECKS.md).

## Quick start

Every option, the full workflow file and the limits are in [docs/USAGE.md](docs/USAGE.md).

**In the browser:** [avinashgaurav.github.io/manti](https://avinashgaurav.github.io/manti/). Paste text or drop a Word, PDF or markdown file. Nothing is uploaded.

**In Chrome** (beta): select a draft on any page, right-click, **Check with Manti**. [Install steps](extension/README.md#install).

**In the terminal** (Node 18+, no dependencies):

```bash
npx @avinashgaurav/manti draft.md --source notes.md          # check
npx @avinashgaurav/manti draft.md --source notes.md --fix    # print a fixed copy
```

**On every pull request** ([GitHub Marketplace](https://github.com/marketplace/actions/manti-fact-check-ai-written-docs)):

```yaml
- uses: actions/checkout@v4
  with:
    fetch-depth: 0
- uses: avinashgaurav/manti@v1
  with:
    fail-under: 70   # 0 to only annotate
```

Each problem shows on its line in the PR. Notes are read from `<name>.notes.md` next to each doc, or set with `source`. Other inputs: `files` (globs, default: the .md files changed in the PR), `only` (checks to run), `allow` (names that are fine). All in [action.yml](action.yml).

**In Claude Code:** `/plugin marketplace add avinashgaurav/manti`, then `/plugin install manti@manti`. Claude checks its own drafts before you see them.

**From code:** `npm i @avinashgaurav/manti`, then `factcheck(draft, { source: notes })`.

## Accuracy

| Test | Result |
| --- | --- |
| 799 mistakes planted in 12 docs | **93%** caught on the right line; Fix broke nothing |
| 190 mistakes in 58 docs written by ChatGPT and Gemini | **86%**, after tuning on them |
| A fresh round of those docs, before tuning | **61%** (48 of 79), the fairest number |

Method, every miss and the caveats: [docs/ACCURACY.md](docs/ACCURACY.md).

## AI double-check (optional)

For reworded claims the rules can't match, `--ai` (or the button on the website) asks Claude or Gemini with **your own** key (`ANTHROPIC_API_KEY` or `GEMINI_API_KEY`). Off by default. Every AI finding must quote your draft word for word, or it is dropped.

## Limits

- English only. Matches numbers and statuses, not meaning.
- Claims with no number and nothing in your notes to contradict them need the AI double-check.
- Name detection is a heuristic; use `--allow` for your own company and product names.
- More in [docs/USAGE.md](docs/USAGE.md#limits).

## License

MIT
