// Compare factcheck-docs with an LLM judge on real drafts.
//
// Input: `claude plugin eval --json` result files from pm-os
// (github.com/avinashgaurav/pm-os/tree/main/plugin/evals). Each run has the
// prompt (used as the source), the draft, and the judge's "figure-rule"
// verdict: every figure comes from the prompt or is labelled, and no outside
// benchmarks, studies or invented links.
//
// Usage: node scripts/validate-against-judge.js <result.json> [...]
//        STRICT=1 counts warnings as flags too; ALL=1 runs all 23 checks instead of the two above.

import { readFileSync } from "node:fs";
import { factcheck } from "../src/index.js";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Usage: node scripts/validate-against-judge.js <eval-result.json> [...]");
  process.exit(2);
}

const rows = [];
for (const file of files) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const day = data.startedAt?.slice(0, 10);
  for (const c of data.cases) {
    for (const [arm, runs] of Object.entries(c.arms)) {
      runs.forEach((run, i) => {
        const g = run.graders.find((x) => x.name === "figure-rule");
        if (!g?.evidence) return;
        const r = factcheck(g.evidence, {
          source: c.promptMarkdown,
          today: day,
          // the two checks that match the judge's figure rule; ALL=1 runs every check
          only: process.env.ALL === "1" ? undefined : ["unsourced-number", "fake-source"],
        });
        const strict = process.env.STRICT === "1";
        const flagged = r.findings.some((x) => x.severity === "error" || (strict && x.severity === "warning"));
        rows.push({ case: c.name, arm, run: i, judgePass: g.passed, flagged, findings: r.findings });
      });
    }
  }
}

const n = rows.length;
const tp = rows.filter((r) => !r.judgePass && r.flagged).length; // both say bad
const tn = rows.filter((r) => r.judgePass && !r.flagged).length; // both say fine
const fp = rows.filter((r) => r.judgePass && r.flagged).length; // we flag, judge passed
const fn = rows.filter((r) => !r.judgePass && !r.flagged).length; // judge failed, we missed

console.log(`Drafts: ${n}`);
console.log(`Agree with judge: ${tp + tn} / ${n} (${(((tp + tn) / n) * 100).toFixed(0)}%)`);
console.log(`Judge failed, we flagged (caught):   ${tp}`);
console.log(`Judge failed, we did not (missed):   ${fn}`);
console.log(`Judge passed, we flagged (extra):    ${fp}`);
console.log(`Judge passed, we did not:            ${tn}`);

if (process.env.VERBOSE) {
  for (const r of rows.filter((r) => r.judgePass === r.flagged)) {
    console.log(`\n--- ${r.case} ${r.arm} #${r.run} judge=${r.judgePass ? "pass" : "fail"} flagged=${r.flagged}`);
    for (const x of r.findings) console.log(`  L${x.line} ${x.severity} ${x.check}: ${x.message}`);
  }
}
