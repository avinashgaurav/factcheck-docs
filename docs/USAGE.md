# Using Manti

[Back to README](../README.md)

## In the browser

[avinashgaurav.github.io/manti](https://avinashgaurav.github.io/manti/): paste text or drop a Word, PDF or markdown file; everything runs in the page and nothing is uploaded. Each flag is explained under its line, "Fix my draft" gives a reason for every change, "Copy summary" gives you a summary to paste into Slack, and a share link carries the draft inside the link itself.

## Command line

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
npx @avinashgaurav/manti --version                                         # which release you have
GEMINI_API_KEY=... npx @avinashgaurav/manti draft.md -s notes.md --ai     # same, with Gemini
```

From code (`npm i @avinashgaurav/manti`):

```js
import { factcheck, fixAll } from "@avinashgaurav/manti";
const { score, dimensions, findings } = factcheck(draft, { source: notes });
const { text } = fixAll(draft, (t) => factcheck(t, { source: notes }).findings);
```

Node 18 or later. No dependencies.

## GitHub Action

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
- Uses `claude-opus-5-5` with a Claude key or `gemini-3.8-flash` with a Gemini key (`--ai-model`, or the model picker on the website, to change). On the website the key stays in your browser tab and is sent only to the provider it belongs to.

## Claude Code

The repo is also a Claude Code plugin with one skill. After Claude drafts a document from your notes, it runs the checker on its own draft, fixes every error (sources it, labels it or cuts it) and tells you what it changed. Ask it to fact-check someone else's doc and it reports the findings instead of rewriting.

```
/plugin marketplace add avinashgaurav/manti
/plugin install manti@manti
```

## Limits

- English. The command line reads markdown or plain text; the website also reads Word (.docx) and PDF files, in your browser.
- From PDFs, tables and bullet lists come through as plain lines, so the table-total and owner checks only work on Word, markdown or text.
- It matches numbers, not meaning: a sourced number used for the wrong thing passes.
- Name detection is a heuristic on capitalised words; use `--allow` for your own company and product names.
- Claims without numbers are caught only when your notes say the opposite ("approved" when the notes say pending). Others ("customers love it") need a reader: use the optional AI double-check.
- Numbers written as words and fractions like "nearly half" are read only where they can be compared with your notes.
- A made-up figure that happens to be computable from other numbers in your notes can pass.
