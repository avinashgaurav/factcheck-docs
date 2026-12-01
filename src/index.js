// factcheck-docs: check an AI-written document against the input it was written from.

import { toUnits } from "./text.js";
import { sourceValues, derivedValues } from "./numbers.js";
import { findDates, dateKey } from "./dates.js";
import { CHECKS } from "./checks.js";

const WEIGHT = { error: 10, warning: 3, note: 1 };

/**
 * Check a markdown document.
 * @param {string} doc       The draft to check.
 * @param {object} [opts]
 * @param {string} [opts.source]   What the author actually gave the AI (notes, data, thread). Enables source checks.
 * @param {Date|string} [opts.today]  Date used for past-date checks. Defaults to now.
 * @param {string[]} [opts.only]   Run only these checks.
 * @param {string[]} [opts.allowNames]  Names that are fine even if not in the source (your company, your product).
 * @returns {{ score: number, grade: string, findings: object[], counts: object, checksRun: string[] }}
 */
export function factcheck(doc, opts = {}) {
  const source = opts.source ?? "";
  const hasSource = source.trim().length > 0;
  const values = hasSource ? sourceValues(source) : [];
  const today = opts.today === null ? null : toUtcDay(opts.today ? new Date(opts.today) : new Date());
  const sourceDates = new Set();
  if (hasSource) for (const line of source.split("\n")) for (const d of findDates(line)) sourceDates.add(dateKey(d));

  const ctx = {
    hasSource,
    sourceLower: source.toLowerCase(),
    values,
    derived: hasSource ? derivedValues(values) : [],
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
  findings.sort((a, b) => a.line - b.line || WEIGHT[b.severity] - WEIGHT[a.severity]);

  const counts = { error: 0, warning: 0, note: 0 };
  for (const x of findings) counts[x.severity]++;
  const penalty = findings.reduce((s, x) => s + WEIGHT[x.severity], 0);
  const score = Math.max(0, 100 - penalty);
  return { score, grade: grade(score), findings, counts, checksRun: names, sourceChecks: hasSource };
}

export function grade(score) {
  return score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
}

function toUtcDay(d) {
  if (isNaN(d)) throw new Error("Invalid --today date");
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export { CHECKS };
