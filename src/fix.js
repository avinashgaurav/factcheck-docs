// Fix my draft: rewrite what the checker can fix on its own, and leave the rest for you.
// fixDraft(draft, findings) -> { text, changes: [{ line, check, before, after }], left: findings it could not fix }
//
// Fixed: wrong maths, wrong weekdays (when the date is in your notes), per-month vs per-year mix-ups, table totals,
// generic "studies show" style sources (dropped, and the claim behind them marked as an estimate; named ones are left),
// unsourced figures (labelled as estimates), certainty words (softened), hype adverbs (cut).
// Impossible dates become [date] so they can't be missed.
// Also from a check's own `suggest`: wrong scale or unit, percent vs points, rounding that drifted, changed job titles, jargon.
// Left for you: invented quotes (only you know what was said), names, owners, missing sections, placeholders, links, contradictions, direction flips, relative dates.

import { findNumbers } from "./numbers.js";

const ORDER = { "math-error": 0, "table-total": 1, "scale-mismatch": 1.2, "percent-points": 1.4, "rounding-drift": 1.6, "role-change": 1.8, readability: 1.9, "period-mismatch": 2, "date-error": 3, "fake-source": 4, "overclaim": 6, "vague-claim": 7, "unsourced-number": 8 };
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WEEKDAY = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/;
const SOFTEN = { "will certainly": "should", "certainly will": "should", "cannot fail": "is likely to work", "can't fail": "is likely to work", "can not fail": "is likely to work", definitely: "likely", undoubtedly: "likely", guaranteed: "expected", guarantees: "is expected to give", guarantee: "expect", "proven to": "expected to", "zero risk": "low risk", "risk-free": "low-risk", "risk free": "low-risk", "no risk": "low risk" };
const PERIOD_WORD = /(per (?:day|week|month|quarter|year)|a (?:day|week|month|quarter|year)|\/(?:day|wk|week|mo|month|yr|year)|daily|weekly|monthly|quarterly|yearly|annually|annual)/i;
const PERIOD_TO = { day: "per day", week: "per week", month: "per month", quarter: "per quarter", year: "per year" };

function capFirst(s) { return s.replace(/^(\s*(?:[-*+]\s+|\d+[.)]\s+|#+\s+)?)([a-z])/, (m, p, c) => p + c.toUpperCase()); }

const GENERIC_SOURCE = /^(studies|research|data|surveys?|experts?|reports?|evidence|statistics|analysts?|science|it is (?:well )?known|everyone knows|industry (?:data|research|benchmarks?))\b/i;

/**
 * @param {string} draft
 * @param {object[]} findings  from factcheck()
 * @param {object} [opts]
 * @param {string} [opts.source]  the notes; a wrong weekday is only corrected when the date itself is in them
 * @param {Map<number, Set<string>>} [opts.protect]  values per line that fixes produced (never labelled as estimates)
 */
export function fixDraft(draft, findings, opts = {}) {
  const srcLower = (opts.source ?? "").toLowerCase();
  const lines = draft.replace(/\r\n?/g, "\n").split("\n");
  const changes = [];
  const left = [];
  const touched = opts.protect ?? new Map(); // line index -> Set of values a fix wrote or replaced
  const mark = (i, v) => (touched.get(i) ?? touched.set(i, new Set()).get(i)).add(v);
  const sorted = findings.slice().sort((a, b) => a.line - b.line || (ORDER[a.check] ?? 99) - (ORDER[b.check] ?? 99));

  for (const x of sorted) {
    const i = x.line - 1;
    const before = lines[i];
    if (before == null || !(x.check in ORDER)) { left.push(x); continue; }
    let after = before;
    let m;
    const exact = x.suggest && new RegExp("(?<![\\w.])" + reEsc(x.suggest.from) + "(?!\\w)");
    if (exact && exact.test(after)) {
      after = after.replace(exact, () => x.suggest.to);
      mark(i, x.text); mark(i, x.suggest.to.trim());
    }
    else switch (x.check) {
      case "math-error": {
        if ((m = x.message.match(/ is (-?[\d.,]+%?), not (-?[\d.,]+%?)\.$/))) {
          const at = after.indexOf(x.text), k = x.text.lastIndexOf(m[2]);
          if (at >= 0 && k >= 0) { after = after.slice(0, at) + x.text.slice(0, k) + m[1] + x.text.slice(k + m[2].length) + after.slice(at + x.text.length); mark(i, m[2]); mark(i, m[1]); }
        }
        break;
      }
      case "table-total": {
        // a total that is in your notes is right; the wrong figure is one of the rows, so leave it for you
        const totalInNotes = srcLower && new RegExp("(?<![\\d.,])" + reEsc(x.text.replace(/[^\d.,-]/g, "")) + "(?![\\d,]|\\.\\d)").test(srcLower);
        if (!totalInNotes && (m = x.message.match(/add up to ([\d.,-]+), but/))) {
          const cell = x.text.replace(/-?\d[\d,]*(?:\.\d+)?/, m[1]); // keep "$", "**" and suffixes around the number
          after = after.replace(new RegExp("(\\|\\s*)" + reEsc(x.text) + "(\\s*\\|)"), (all, a, b) => a + cell + b);
          mark(i, x.text); mark(i, m[1]); mark(i, cell);
        }
        break;
      }
      case "period-mismatch": {
        if ((m = x.message.match(/is per (\w+) in your notes/))) {
          const at = after.indexOf(x.text);
          if (at >= 0) { const tail = after.slice(at + x.text.length).replace(PERIOD_WORD, PERIOD_TO[m[1]]); after = after.slice(0, at + x.text.length) + tail; }
        }
        break;
      }
      case "date-error": {
        // only when the date itself came from your notes; otherwise the date may be the wrong part
        if ((m = x.message.match(/that date is a (\w+)/))) { const date = x.text.replace(WEEKDAY, "").replace(/^[\s,]+/, "").toLowerCase(); if (date && srcLower.includes(date)) after = after.replace(x.text, x.text.replace(WEEKDAY, m[1])); }
        else if (/does not exist/.test(x.message)) after = after.replace(x.text, "[date]");
        break;
      }
      case "fake-source": {
        if (x.severity === "error" && GENERIC_SOURCE.test(x.text)) { // named sources ("according to Gartner") are left for you
          // drop the made-up attribution: "Studies show 68% of teams..." -> "68% of teams..."
          const at = Math.max(0, after.search(new RegExp(reEsc(x.text), "i")));
          after = after.replace(new RegExp(reEsc(x.text) + "(?:\\s+that)?[,:]?\\s*", "i"), "");
          // the claim behind the dropped source still has no source: say so, never let it pass silently
          const n = findNumbers(after.slice(at)).find((k) => k.kind !== "duration");
          if (n && !/^\s*\((?:estimate|unverified)\)/.test(after.slice(at + n.end))) {
            after = after.slice(0, at + n.end) + " (estimate)" + after.slice(at + n.end);
            mark(i, n.raw);
          }
          after = capFirst(after).replace(/([.!?]\s+)([a-z])/g, (mm, p, c) => p + c.toUpperCase());
        }
        break;
      }
      case "overclaim": {
        const rep = SOFTEN[x.text.toLowerCase()] ?? (/^will (\w+)/i.test(x.text) ? x.text.replace(/^will/i, "could") : null);
        if (rep) after = after.replace(x.text, x.text[0] === x.text[0].toUpperCase() ? rep[0].toUpperCase() + rep.slice(1) : rep);
        break;
      }
      case "vague-claim": {
        if (/ly$/i.test(x.text)) after = after.replace(new RegExp("\\s+" + reEsc(x.text) + "\\b"), "");
        break;
      }
      case "unsourced-number": {
        if (x.severity !== "error" || touched.get(i)?.has(x.text) || /^\d+(\.\d+)?%?$/.test(x.text) && [...(touched.get(i) ?? [])].some((v) => v === x.text)) break;
        after = after.replace(new RegExp(reEsc(x.text) + "(?! \\(estimate\\))"), x.text + " (estimate)");
        break;
      }
    }
    if (after !== before) { lines[i] = after; changes.push({ line: x.line, check: x.check, before, after }); }
    else if (!touched.get(i)?.has(x.text)) left.push(x);
  }
  return { text: lines.join("\n"), changes, left };
}

/**
 * Fix, re-check and fix again until nothing more changes (at most `passes` rounds).
 * Some problems only show once others are fixed, e.g. a figure that was hidden by a fake source.
 * @param {string} draft
 * @param {(text: string) => object[]} recheck  returns findings for a text
 */
export function fixAll(draft, recheck, passes = 3, opts = {}) {
  let text = draft;
  const protect = new Map();
  const changes = [];
  let left = [];
  for (let p = 0; p < passes; p++) {
    const res = fixDraft(text, recheck(text), { ...opts, protect });
    left = res.left;
    if (!res.changes.length) break;
    changes.push(...res.changes);
    text = res.text;
  }
  return { text, changes, left: recheck(text) };
}
