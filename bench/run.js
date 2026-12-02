// Planted-error benchmark. For every clean doc x every mutator that applies, plant one error and ask:
//   recall: does the target check fire on the planted line?
//   fix:    does fixAll remove it without touching any other line or adding a new finding?
// Also runs every check on the clean drafts: anything found there is a false positive.
//
// Usage: node bench/run.js            print the tables and write bench/RESULTS.md
//        node bench/run.js --no-write print only
//        node bench/run.js --verbose  also print every miss and every clean-doc finding

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { factcheck, fixAll, CHECKS, DIMENSIONS } from "../src/index.js";
import { CORPUS } from "./corpus.js";
import { MUTATORS } from "./mutators.js";

const TODAY = "2026-12-02"; // the corpus dates are written relative to this day
const args = new Set(process.argv.slice(2));
// Mutators whose misses on the first run led to a change in the checks: their recall is in-sample now.
const TUNED = new Set(["leftover/xx-percent", "leftover/tbc", "leftover/link-placeholder", "overclaim/certainly", "overclaim/cannot-fail", "source/research-from", "source/most-saas-companies", "source/dated-report", "link/localhost", "link/insert-link", "rounding/tilde", "period/a-week-to-a-month", "table/bold-total-changed", "table/row-changed", "table/total-changed", "unsourced/swap-figure", "unsourced/new-percent", "unsourced/new-count"]);
const FIXABLE = new Set(["math-error", "table-total", "scale-mismatch", "percent-points", "rounding-drift", "role-change", "readability", "period-mismatch", "date-error", "fake-source", "invented-quote", "overclaim", "vague-claim", "unsourced-number"]);

const check = (text, notes) => factcheck(text, { source: notes, today: TODAY }).findings;
const key = (x) => `${x.check}|${x.message}`;
const countBy = (fs) => fs.filter((x) => x.severity !== "note").reduce((m, x) => m.set(`${x.check}|${x.line}`, (m.get(`${x.check}|${x.line}`) ?? 0) + 1), new Map());

// ---- clean docs: false positives, and what Fix does to a correct doc ----
const cleanFindings = new Map();
const fp = {};
const cleanFixDamage = [];
for (const doc of CORPUS) {
  const fs = check(doc.draft, doc.notes);
  cleanFindings.set(doc.id, fs);
  for (const x of fs) (fp[x.check] ??= []).push({ doc: doc.id, ...x });
  const fixed = fixAll(doc.draft, (t) => check(t, doc.notes), 3, { source: doc.notes }).text;
  const a = doc.draft.split("\n"), b = fixed.split("\n");
  const changed = a.filter((s, i) => s !== b[i]).length;
  if (changed) cleanFixDamage.push({ doc: doc.id, changed, lines: a.map((s, i) => (s !== b[i] ? `L${i + 1}: ${s.trim()} -> ${b[i]?.trim()}` : null)).filter(Boolean) });
}

// ---- planted errors ----
const cases = [];
for (const m of MUTATORS) {
  for (const doc of CORPUS) {
    const planted = m.apply(doc);
    if (!planted || planted.draft === doc.draft) continue;
    const found = check(planted.draft, doc.notes);
    const clean = new Set(cleanFindings.get(doc.id).map(key));
    const onTarget = (fs) => fs.filter((x) => x.check === m.check && (planted.lines ? planted.lines.includes(x.line) : !clean.has(key(x))));
    const hits = onTarget(found);
    // Some planted errors are caught by a neighbouring check (a "nearly 30%" growth figure by math-error).
    const anyHit = planted.lines ? found.some((x) => planted.lines.includes(x.line) && x.severity !== "note" && !clean.has(key(x))) : hits.length > 0;
    const c = { mutator: m.id, check: m.check, doc: doc.id, detected: hits.length > 0, any: hits.length > 0 || anyHit, fix: null };
    if (c.detected && FIXABLE.has(m.check)) {
      const fixedText = fixAll(planted.draft, (t) => check(t, doc.notes), 3, { source: doc.notes }).text;
      const a = planted.draft.split("\n"), b = fixedText.split("\n");
      const after = check(fixedText, doc.notes);
      const removed = planted.lines ? onTarget(after).length === 0 : true;
      const others = a.length === b.length && a.every((s, i) => (planted.lines ?? []).includes(i + 1) || s === b[i]);
      const before = countBy(found), now = countBy(after);
      const added = [...now].filter(([k, n]) => n > (before.get(k) ?? 0)).map(([k]) => k);
      const cleanLines = doc.draft.split("\n");
      const restored = planted.lines && a.length === cleanLines.length ? planted.lines.every((l) => b[l - 1] === cleanLines[l - 1]) : null;
      const ok = removed && others && !added.length;
      const status = ok ? "fixed" : fixedText === planted.draft ? "left" : "broke";
      c.fix = { ok, status, removed, others, added, restored, after: planted.lines?.map((l) => b[l - 1]) };
    }
    cases.push(c);
  }
}

// ---- tables ----
const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "n/a");
const checkNames = Object.keys(CHECKS);
const rows = checkNames.map((name) => {
  const cs = cases.filter((c) => c.check === name);
  const det = cs.filter((c) => c.detected);
  const fixed = det.filter((c) => c.fix?.ok);
  const left = det.filter((c) => c.fix?.status === "left"), broke = det.filter((c) => c.fix?.status === "broke");
  const fps = fp[name] ?? [];
  return {
    name,
    cases: cs.length,
    detected: det.length,
    recall: pct(det.length, cs.length),
    any: pct(cs.filter((c) => c.any).length, cs.length),
    fps: fps.length,
    fpPerDoc: (fps.length / CORPUS.length).toFixed(2),
    fix: FIXABLE.has(name) ? `${fixed.length}/${det.length} (${pct(fixed.length, det.length)})` : "left for you",
    fixLeft: FIXABLE.has(name) ? left.length : "",
    fixBroke: FIXABLE.has(name) ? broke.length : "",
  };
});
const total = { cases: cases.length, detected: cases.filter((c) => c.detected).length, fps: Object.values(fp).flat().length };
const fixCases = cases.filter((c) => c.fix);

const md = [];
md.push(`# Manti planted-error benchmark`, "");
md.push(`Run on ${new Date().toISOString().slice(0, 10)} (the date checks use ${TODAY} as today). Rerun with \`node bench/run.js\`.`, "");
md.push(`${CORPUS.length} hand-written clean pairs (notes + a faithful draft): ${CORPUS.map((d) => d.id).join(", ")}. ${MUTATORS.length} mutators, each planting one error of one check's type. ${cases.length} planted cases in all (a mutator is skipped on a doc it does not fit).`, "");
md.push(`- **Recall**: the target check fires on the planted line. For deleted sections and figures, any new finding of that check counts.`);
md.push(`- **Any check**: some other check flags the planted line with an error or warning (the user still sees the problem, under another name).`);
md.push(`- **False positives**: findings of that check on the 12 clean drafts, which are all faithful to their notes.`);
md.push(`- **Fix**: of the detected cases, how many \`fixAll\` repairs with the target finding gone, no other line changed, and no new error or warning (a new note, such as the \`[date]\` placeholder Fix writes for an impossible date, is allowed). **Left** = Fix changed nothing (often by design: named sources, past dates, long sentences). **Broke** = Fix changed something but the error is still there, another line changed, or a new error or warning appeared. Checks the fixer never touches say "left for you".`, "");
md.push(`| Check | Cases | Caught | Recall | Any check | False positives (clean docs) | FP per doc | Fix success | Fix left | Fix broke |`);
md.push(`| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`);
for (const r of rows) md.push(`| ${r.name} | ${r.cases} | ${r.detected} | ${r.recall} | ${r.any} | ${r.fps} | ${r.fpPerDoc} | ${r.fix} | ${r.fixLeft} | ${r.fixBroke} |`);
md.push(`| **All** | **${total.cases}** | **${total.detected}** | **${pct(total.detected, total.cases)}** | **${pct(cases.filter((c) => c.any).length, total.cases)}** | **${total.fps}** | **${(total.fps / CORPUS.length).toFixed(2)}** | **${fixCases.filter((c) => c.fix.ok).length}/${fixCases.length}** | **${fixCases.filter((c) => c.fix.status === "left").length}** | **${fixCases.filter((c) => c.fix.status === "broke").length}** |`, "");

md.push(`## How to read this`, "");
md.push(`- **Small and hand-made.** 12 docs written by one person, and mutators written by the same person. The numbers say which phrasings each check handles, not how often real drafts contain them. Treat a recall figure as "of these phrasings", not as a rate in the wild.`);
md.push(`- **Some mutators are now in-sample.** The first run of this benchmark (2 December 2026) found misses that were fixed in the checks the same day. Those mutators are marked * below; their 100% is by construction. The mutators without a * were not used to tune anything.`);
md.push(`- **Recall is per check.** "Any check" shows that several misses are still caught under another name: a wrong "nearly 30%" growth figure is a math-error, not a rounding-drift.`);
md.push(`- **Fix "left" is mostly by design.** Named sources ("according to Gartner"), norms, past dates, dates not in your notes, hype nouns ("best-in-class"), long sentences and count warnings are listed for you rather than rewritten. Targets and forecasts not in the notes are warnings, and are left for you too: labelling a target "(estimate)" would be wrong.`);
md.push(`- **For a rate on docs Manti has not seen, use the outside cases**, not this table: \`node bench/external.js\` on docs written by other models. The README's "Outside test cases" section has each round's first (unseen) score and its score after tuning.`, "");

md.push(`## By mutator`, "");
md.push(`| Mutator | Planted error | Cases | Caught | Fix ok | Missed on |`);
md.push(`| --- | --- | --- | --- | --- | --- |`);
for (const m of MUTATORS) {
  const cs = cases.filter((c) => c.mutator === m.id);
  const id = TUNED.has(m.id) ? `${m.id} *` : m.id;
  if (!cs.length) { md.push(`| ${id} | ${m.what} | 0 | | | (applies to no doc) |`); continue; }
  const fx = cs.filter((c) => c.fix);
  md.push(`| ${id} | ${m.what.replace(/\|/g, "/")} | ${cs.length} | ${cs.filter((c) => c.detected).length} | ${fx.length ? `${fx.filter((c) => c.fix.ok).length}/${fx.length}` : ""} | ${cs.filter((c) => !c.detected).map((c) => c.doc).join(", ")} |`);
}
md.push("");

// by scorecard area, counting a planted mistake as caught when any check flags its line
md.push(`## By area (caught on the planted line by any check)`, "", `| Area | Caught | Cases | Share |`, `| --- | --- | --- | --- |`);
const areaTotals = [];
for (const d of DIMENSIONS) {
  const cs = cases.filter((c) => d.checks.includes(c.check));
  if (!cs.length) continue;
  const caught = cs.filter((c) => c.any).length;
  areaTotals.push({ area: d.label, caught, cases: cs.length });
  md.push(`| ${d.label} | ${caught} | ${cs.length} | ${Math.round((100 * caught) / cs.length)}% |`);
}
const anyAll = cases.filter((c) => c.any).length;
md.push(`| **All** | **${anyAll}** | **${cases.length}** | **${Math.round((100 * anyAll) / cases.length)}%** |`, "");
console.log(areaTotals.map((a) => `${a.area} ${a.caught}/${a.cases}`).join(", ") + ` | any ${anyAll}/${cases.length}`);
md.push(`## Findings on the clean drafts`, "");
const allFp = Object.values(fp).flat();
if (!allFp.length) md.push("None.");
for (const x of allFp) md.push(`- ${x.doc} L${x.line} ${x.severity} \`${x.check}\`: ${x.message.replace(/\|/g, "/")}`);
md.push("");
md.push(`## What Fix does to a clean draft`, "");
if (!cleanFixDamage.length) md.push("Nothing: Fix leaves all 12 clean drafts unchanged.");
for (const d of cleanFixDamage) md.push(`- ${d.doc}: ${d.changed} line(s) changed. ${d.lines.join("; ")}`);
md.push("");
md.push(`## Fix broke something`, "");
const bad = fixCases.filter((c) => c.fix.status === "broke");
if (!bad.length) md.push("None.");
for (const c of bad) md.push(`- ${c.mutator} on ${c.doc}: ${!c.fix.removed ? "error still there" : ""}${!c.fix.others ? " other lines changed" : ""}${c.fix.added.length ? ` new finding(s): ${c.fix.added.join(", ")}` : ""}${c.fix.after ? ` (line now: "${c.fix.after.join(" / ").trim().slice(0, 120)}")` : ""}`);
md.push("");

const out = md.join("\n");
console.log(out.split("## By mutator")[0].trim());
console.log(`\n${total.detected}/${total.cases} planted errors caught; ${total.fps} findings on clean drafts.`);
if (args.has("--verbose")) console.log("\n" + out.split("## By mutator")[1]);
if (!args.has("--no-write")) writeFileSync(fileURLToPath(new URL("./RESULTS.md", import.meta.url)), out);
