// Finding numbers in text and deciding whether a source supports them.

import { stripUrls } from "./text.js";
import { findDates } from "./dates.js";

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
const MULT = { k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, lakh: 1e5, lakhs: 1e5, crore: 1e7, crores: 1e7, cr: 1e7 };

// A number with optional currency, thousands separators, decimals, scale and unit.
const NUM_RE =
  /(?<cur>[$€£₹¥]|\b(?:USD|EUR|GBP|INR|Rs\.?)\s?)?(?<n>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?<scale>\s?(?:k|m|mn|bn|b|thousand|million|billion|lakhs?|crores?|cr)\b)?(?<pct>\s?%|\s?percent\b|\s?pp\b)?(?<x>x\b)?/gi;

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
    if (/\b(?:version|ver|release|v)\.?\s*$/i.test(before) && !cur) continue; // Version 2.1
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
    if (/^\d{1,2}(\.\d{1,2})?$/.test(n) && !cur && !pct && /\b(?:KR|O|Obj(?:ective)?|Key Result|Step|Phase|Section|Stage|Story|Epic)\s*$/i.test(text.slice(Math.max(0, start - 16), start))) continue;
    // At the start of a line only when it reads as a number label ("3.2 Scope", "**3**", "2: Pricing"),
    // not "19 enterprise deals are blocked".
    if (/^\d{1,2}(\.\d{1,2})?$/.test(n) && !cur && !pct && /^[\s>*|#-]*\**$/.test(text.slice(0, start)) && (n.includes(".") || /\*\*$/.test(text.slice(0, start)) || /^\**(?:\s+[A-Z]|[:.)]|\s*$)/.test(text.slice(end)))) continue;
    // ...and the rest of a list of them: "KR1.1–1.4", "KR 1.1, 1.2 and 3.2"
    if (/^\d{1,2}(\.\d{1,2})?$/.test(n) && !cur && !pct && /\b(?:KRs?|Key Results?|Steps?|Sections?|Phases?)\s*\d{1,2}(?:\.\d{1,2})?(?:\s*(?:[,–-]|and|to)\s*\d{1,2}(?:\.\d{1,2})?)*\s*(?:[,–-]|and|to)\s*$/i.test(text.slice(Math.max(0, start - 60), start))) continue;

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

/** The numbers in the source a reader would compute with: everything but dates, years, times and list markers. */
export function sourceFigures(sourceText) {
  const values = [];
  for (const line of sourceText.split(/\n/)) {
    const text = stripUrls(line);
    const dates = findDates(text).map((d) => [d.index, d.index + d.raw.length]);
    for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
      const at = m.index, v = parseFloat(m[0].replace(/,/g, ""));
      if (dates.some(([a, b]) => at >= a && at < b)) continue; // "11 December", "2026-05-15"
      if (/^\d{4}$/.test(m[0]) && v >= 1900 && v <= 2100) continue; // a year
      if (/^\s*$/.test(text.slice(0, at)) && /^[.)]\s/.test(text.slice(at + m[0].length))) continue; // "1. item"
      if (/\d:$/.test(text.slice(0, at)) || /^:\d/.test(text.slice(at + m[0].length))) continue; // 14:05
      if (/[A-Za-z][-–]?$/.test(text.slice(0, at))) continue; // Q3, KR1, INC-2291
      values.push(v);
    }
  }
  return [...new Set(values)];
}

/**
 * Values a reader can compute from the source: sums, differences, ratios,
 * percentages and percent changes of any two source numbers, and simple
 * time conversions of one.
 * Two-number results only combine `figures`: a day of the month, a year or a list number
 * is not something a reader computes with, and letting them in made almost every
 * invented number look derived (any value within 10 of a real one, and nearly any
 * percentage as the "change" between two dates).
 */
export function derivedValues(values, figures = values) {
  const out = new Set(values);
  const fig = new Set(figures);
  for (const a of values) {
    for (const f of [12, 4, 52, 365, 1 / 12, 1 / 4, 1 / 52, 1 / 365]) out.add(a * f);
    if (Math.abs(a) <= 1) out.add(a * 100); // 0.25 -> 25%
    if (Math.abs(a) >= 1) out.add(a / 100); // 25% -> 0.25
  }
  const vs = values.filter((v) => fig.has(v)).slice(0, 200);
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
