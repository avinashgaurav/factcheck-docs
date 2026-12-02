// Score Manti on test cases written by someone else (another model or person), with their own answer key.
// Usage: node bench/external.js bench/external/*.md   (the case files stay local: bench/external/ is git-ignored)
//
// Format per case: === CASE n ===, TYPE:, --- NOTES ---, --- DRAFT ---, --- ERRORS --- with lines
// "<line> | <kind> | <what the draft says> | <what the notes say>" or "none".
// A planted mistake is found by its quoted text (line numbers in hand-written keys drift); it counts as
// caught when any finding lands on that line. Clean cases count false alarms (errors and warnings).

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { factcheck, fixAll } from "../src/index.js";
import { findDates } from "../src/dates.js";

const norm = (s) => s.toLowerCase().replace(/[*_`"“”'‘’]/g, "").replace(/\s+/g, " ").trim();
const cases = [];
let skippedKeys = 0;
for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, "utf8").replace(/\r/g, "");
  for (const block of text.split(/^=== CASE \d+ ===$/m).slice(1)) {
    const get = (a, b) => (block.split(a)[1] ?? "").split(b)[0];
    const draft = get("--- DRAFT ---\n", "--- ERRORS ---").replace(/^\n+/, "").replace(/\n+$/, "");
    const errs = get("--- ERRORS ---\n", "\u0000").trim();
    cases.push({
      file: basename(file), type: (block.match(/TYPE:\s*(.+)/) || [])[1]?.trim(),
      notes: get("--- NOTES ---\n", "--- DRAFT ---").trim(), draft,
      errors: /^none\b/i.test(errs) ? [] : errs.split("\n").filter((l) => l.includes("|")).map((l) => {
        const [line, kind, says, truth] = l.split("|").map((x) => x.trim());
        return { line: +line, kind, says, truth };
      }).filter((e) => {
        // some keys list a figure and then say it is right: those are not mistakes
        if (/\b(?:is|so|which is)\s+(?:\S+\s+)?correct\b/i.test(e.truth ?? "")) { skippedKeys++; return false; }
        return true;
      }),
    });
  }
}

const rows = [];
let planted = 0, caught = 0, cleanDocs = 0, falseAlarms = 0, cleanNotes = 0;
for (const c of cases) {
  // the doc was written at the meeting: use the first full date in the notes as "today"
  const d = findDates(c.notes).find((x) => x.year);
  const o = { source: c.notes, today: d ? `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` : "2026-12-02" };
  const r = factcheck(c.draft, o);
  const lines = c.draft.split("\n");
  if (!c.errors.length) {
    cleanDocs++;
    const fa = r.findings.filter((x) => x.severity !== "note");
    falseAlarms += fa.length; cleanNotes += r.findings.length - fa.length;
    rows.push({ c, clean: true, fa });
    continue;
  }
  for (const e of c.errors) {
    planted++;
    const key = norm(e.says).slice(0, 28);
    let at = lines.findIndex((l) => key && norm(l).includes(key));
    if (at < 0) at = e.line - 1;
    const hits = r.findings.filter((x) => x.line === at + 1 || (x.check === "missing-fact" && /left out|omit/i.test(e.kind)));
    if (hits.length) caught++;
    rows.push({ c, e, at: at + 1, hits });
  }
}

const out = [];
for (const x of rows) {
  if (x.clean) { out.push(`CLEAN ${x.c.file} ${x.c.type}: ${x.fa.length ? x.fa.map((f) => `L${f.line} ${f.check}: ${f.message.slice(0, 70)}`).join(" || ") : "no false alarms"}`); continue; }
  out.push(`${x.hits.length ? "CAUGHT" : "MISSED"} ${x.c.file} ${x.c.type} L${x.at} [${x.e.kind}] "${x.e.says.slice(0, 50)}"${x.hits.length ? " -> " + [...new Set(x.hits.map((h) => h.check))].join(", ") : ""}`);
}
console.log(out.join("\n"));
const all = planted + skippedKeys;
console.log(`\n${caught}/${planted} planted mistakes caught (${Math.round((100 * caught) / planted)}%)${skippedKeys ? `; counting every key line, ${caught}/${all} (${Math.round((100 * caught) / all)}%)` : ""}. ${cleanDocs} clean docs: ${falseAlarms} false alarms (errors or warnings), ${cleanNotes} notes.${skippedKeys ? ` (${skippedKeys} key lines skipped: the key itself says the figure is correct.)` : ""}`);
