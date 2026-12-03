// Manti (factcheck-docs): check an AI-written document against the input it was written from.

import { toUnits } from "./text.js";
import { sourceValues, sourceFigures, derivedValues, findNumbers } from "./numbers.js";
import { findDates, dateKey } from "./dates.js";
import { CHECKS } from "./checks.js";

const WEIGHT = { error: 10, warning: 3, note: 1 };

/** How findings roll up into a scorecard. Each dimension starts at 100. */
export const DIMENSIONS = [
  { key: "accuracy", label: "Accuracy", checks: ["unsourced-number", "invented-name", "invented-quote", "period-mismatch", "contradiction", "scale-mismatch", "rounding-drift", "direction-flip", "role-change", "notes-conflict", "count-mismatch", "ai-claim"] },
  { key: "maths", label: "Maths", checks: ["math-error", "table-total", "percent-points"] },
  { key: "sources", label: "Sources", checks: ["fake-source", "overclaim", "broken-link"] },
  { key: "dates", label: "Dates", checks: ["date-error", "relative-date"] },
  { key: "completeness", label: "Completeness", checks: ["missing-section", "missing-owner", "leftover", "missing-fact"] },
  { key: "clarity", label: "Clarity", checks: ["vague-claim", "readability"] },
];

/**
 * Check a markdown document.
 * @param {string} doc       The draft to check.
 * @param {object} [opts]
 * @param {string} [opts.source]   What the author actually gave the AI (notes, data, thread). Enables source checks.
 * @param {Date|string} [opts.today]  Date used for past-date checks. Defaults to now.
 * @param {string[]} [opts.only]   Run only these checks.
 * @param {string[]} [opts.allowNames]  Names that are fine even if not in the source (your company, your product).
 * @param {object[]} [opts.extra]  Findings from elsewhere (the optional AI double-check) to score alongside.
 * @returns {{ score: number, grade: string, findings: object[], counts: object, dimensions: {key,label,score,lost,count,ran}[], checksRun: string[] }}
 */
export function factcheck(doc, opts = {}) {
  const source = opts.source ?? "";
  const hasSource = source.trim().length > 0;
  const values = hasSource ? sourceValues(source) : [];
  const figures = hasSource ? sourceFigures(source) : [];
  const today = opts.today === null ? null : toUtcDay(opts.today ? new Date(opts.today) : new Date());
  const sourceDates = new Set();
  if (hasSource) for (const line of source.split("\n")) for (const d of findDates(line)) sourceDates.add(dateKey(d));

  const ctx = {
    hasSource,
    source,
    sourceLower: source.toLowerCase(),
    values,
    figures,
    derived: hasSource ? derivedValues(values, figures) : [],
    sourceDates,
    today,
    assumeYear: today ? new Date(today).getUTCFullYear() : null,
    allowNames: new Set((opts.allowNames ?? []).map((n) => n.toLowerCase())),
  };

  const units = toUnits(doc);
  const names = opts.only?.length ? opts.only : Object.keys(CHECKS);
  const findings = [];
  for (const name of names) {
    const check = CHECKS[name];
    if (!check) throw new Error(`Unknown check: ${name}. Known: ${Object.keys(CHECKS).join(", ")}`);
    findings.push(...check(units, ctx));
  }
  // one wrong number, one finding: when a specific check explains a figure (wrong maths, a total, a 10x slip),
  // drop the generic "not in your notes" flag for that same figure on that line
  const SPECIFIC = new Set(["math-error", "table-total", "scale-mismatch", "percent-points", "period-mismatch", "rounding-drift", "count-mismatch"]);
  for (let k = findings.length - 1; k >= 0; k--) {
    const x = findings[k];
    if (x.check !== "unsourced-number") continue;
    const v = findNumbers(x.text)[0]?.value ?? (/^\d[\d,]*(?:\.\d+)?$/.test(x.text.trim()) ? parseFloat(x.text.replace(/,/g, "")) : null);
    if (v == null) continue;
    if (findings.some((y) => SPECIFIC.has(y.check) && y.line === x.line && (findNumbers(y.text).some((n) => n.value === v) || (y.check === "count-mismatch" && parseFloat(y.text.replace(/,/g, "")) === v)))) findings.splice(k, 1);
  }
  const extra = opts.extra ?? [];
  findings.push(...extra);
  findings.sort((a, b) => a.line - b.line || WEIGHT[b.severity] - WEIGHT[a.severity]);

  const counts = { error: 0, warning: 0, note: 0 };
  for (const x of findings) counts[x.severity]++;
  const penalty = findings.reduce((s, x) => s + WEIGHT[x.severity], 0);
  const score = Math.max(0, 100 - penalty);
  const dimensions = DIMENSIONS.map((d) => {
    const hits = findings.filter((x) => d.checks.includes(x.check));
    const ran = d.checks.some((c) => names.includes(c) || extra.some((x) => x.check === c));
    const lost = hits.reduce((s, x) => s + WEIGHT[x.severity], 0); // the areas' lost points add up to 100 - score (floored at 0)
    return { key: d.key, label: d.label, score: Math.max(0, 100 - lost), lost, count: hits.length, ran };
  });
  return { score, grade: grade(score), findings, counts, dimensions, checksRun: names, sourceChecks: hasSource };
}

export function grade(score) {
  return score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
}

function toUtcDay(d) {
  if (isNaN(d)) throw new Error("Invalid --today date");
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export { CHECKS };
export { fixDraft, fixAll } from "./fix.js";
export { aiCheck, aiProvider, AI_MODEL, GEMINI_MODEL, AI_MODELS } from "./ai.js";
