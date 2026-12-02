// Finding numbers in text and deciding whether a source supports them.

import { stripUrls } from "./text.js";

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const MULT = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

// A number with optional currency, thousands separators, decimals, scale and unit.
const NUM_RE =
  /(?<cur>[$€£₹¥]|\b(?:USD|EUR|GBP|INR|Rs\.?)\s?)?(?<n>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?<scale>\s?(?:k|m|mn|bn|b|thousand|million|billion)\b)?(?<pct>\s?%|\s?percent\b|\s?pp\b)?(?<x>x\b)?/gi;

/**
 * Every number in a sentence, with its value, kind and position. Dates,
 * list markers, quarter names, versions and years are skipped: dates are
 * handled by the date check.
 */
export function findNumbers(sentence) {
  const text = stripUrls(sentence);
  const found = [];
  for (const m of text.matchAll(NUM_RE)) {
    const { cur, n, scale, pct, x } = m.groups;
    const start = m.index;
    const end = start + m[0].length;
    const before = text.slice(Math.max(0, start - 12), start);
    const after = text.slice(end, end + 14);
    const raw = m[0].trim();

    if (/^\s*$/.test(text.slice(0, start)) && /^[.)]\s/.test(after)) continue; // "1. item"
    if (/[A-Za-z_]$/.test(before) && !cur) continue; // Q1, H2, P0, v2, OKR1
    if (/^\.\d/.test(after) || /\d\.$/.test(before)) continue; // version strings 1.2.3
    if (/^\s?(?:st|nd|rd|th)\b/i.test(after)) continue; // ordinals
    if (new RegExp(`(?:${MONTHS})[a-z]*\\.?\\s*$`, "i").test(before)) continue; // May 15
    if (new RegExp(`^\\s*(?:${MONTHS})[a-z]*\\b`, "i").test(after)) continue; // 15 May
    if (/^[-/]\d/.test(after) && /^\d{4}$/.test(n)) continue; // 2026-05-15
    if (/\d[-/]$/.test(before)) continue; // tail of an ISO date
    if (/^\d{4}$/.test(n) && +n >= 1900 && +n <= 2100 && !cur && !pct && !scale) continue; // a year
    if (/^:\d/.test(after) || /\d:$/.test(before)) continue; // times 10:30
    if (/[A-Za-z][-–]$/.test(before)) continue; // L-14, T-3, D-7 countdown labels
    // Section and key-result numbers: "KR 1.1", "Objective 2", "**3.2**", "Step 4.1"
    if (/^\d{1,2}(\.\d{1,2})?$/.test(n) && !cur && !pct && /(?:\b(?:KR|O|Obj(?:ective)?|Key Result|Step|Phase|Section|Stage|Story|Epic)\s*|^[\s>*|#-]*\**)$/i.test(text.slice(Math.max(0, start - 16), start))) continue;

    let value = parseFloat(n.replace(/,/g, ""));
    if (scale) value *= MULT[scale.trim().toLowerCase()] ?? 1;
    const kind = pct ? "percent" : cur ? "money" : x ? "multiple" : "count";
    // Small bare counts ("3 moves", "2 options") are structure, not claims.
    if (kind === "count" && !scale && value <= 10 && Number.isInteger(value)) continue;
    const duration = !cur && !pct && /^\s?(?:business |working |calendar )?(?:days?|weeks?|wks?|months?|hours?|hrs?|minutes?|mins?|sprints?|quarters?)\b/i.test(after);
    found.push({ raw, value, kind: duration ? "duration" : kind, start, end, decimals: (n.split(".")[1] || "").length });
  }
  return found;
}

/** All numeric values that appear in the source text. */
export function sourceValues(sourceText) {
  const values = [];
  for (const line of sourceText.split(/\n/)) {
    for (const n of findNumbers(line)) values.push(n.value);
    // Also accept small counts and years from the source, so they can be derived from.
    // but not labels and years: Q2, H1, v2 and 2026 are not quantities, and using them lets almost anything "derive"
    for (const m of stripUrls(line).matchAll(/(?<![A-Za-z\d.])\d+(?:\.\d+)?(?![\d])/g)) {
      const v = parseFloat(m[0]);
      if (Number.isInteger(v) && v >= 1900 && v <= 2100) continue;
      values.push(v);
    }
  }
  return [...new Set(values)];
}

/**
 * Values a reader can compute from the source: sums, differences, ratios,
 * percentages and percent changes of any two source numbers, and simple
 * time conversions of one.
 */
export function derivedValues(values) {
  const out = new Set(values);
  for (const a of values) {
    for (const f of [12, 4, 52, 365, 1 / 12, 1 / 4, 1 / 52, 1 / 365]) out.add(a * f);
    if (Math.abs(a) <= 1) out.add(a * 100); // 0.25 -> 25%
    if (Math.abs(a) >= 1) out.add(a / 100); // 25% -> 0.25
  }
  const vs = values.slice(0, 200);
  for (const a of vs) {
    for (const b of vs) {
      if (a === b) continue;
      out.add(a + b);
      out.add(a - b);
      if (b !== 0) {
        out.add(a / b);
        out.add((a / b) * 100);
        out.add(((a - b) / b) * 100);
        out.add(((b - a) / b) * 100);
      }
      out.add((a * b) / 100); // 50% of 3,050
    }
  }
  return [...out];
}

/** True when the value matches a source or derived value, allowing rounding. */
export function isSupported(n, derived) {
  const tol = Math.max(Math.abs(n.value) * 0.005, 0.5 * 10 ** -n.decimals);
  return derived.some((d) => Math.abs(d - n.value) <= tol || Math.abs(Math.abs(d) - n.value) <= tol);
}

/** True when the sentence marks its figures as not-fact. */
export function isLabelled(sentence) {
  return /\b(assum\w*|estimat\w*|target\w*|tbd|goal|hypothes\w*|projected|projection|forecast\w*|illustrative|example|e\.g\.|for instance|placeholder|to (?:be )?(?:confirm|validat|verif)\w*|unverified|guess)\b/i.test(
    sentence,
  );
}
