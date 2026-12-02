// Fix my draft: rewrite what the checker can fix on its own, and leave the rest for you.
// fixDraft(draft, findings) -> { text, changes: [{ line, check, before, after }], left: findings it could not fix }
//
// Fixed: wrong maths, wrong weekdays, per-month vs per-year mix-ups, table totals,
// "studies show" style sources (dropped), invented quotes (quote marks removed),
// unsourced figures (labelled as estimates), certainty words (softened), hype adverbs (cut).
// Impossible dates become [date] so they can't be missed.
// Left for you: names, owners, missing sections, placeholders, links, contradictions.

const ORDER = { "math-error": 0, "table-total": 1, "period-mismatch": 2, "date-error": 3, "fake-source": 4, "invented-quote": 5, "overclaim": 6, "vague-claim": 7, "unsourced-number": 8 };
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WEEKDAY = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/;
const SOFTEN = { definitely: "likely", certainly: "likely", undoubtedly: "likely", guaranteed: "expected", guarantees: "is expected to give", guarantee: "expect", "proven to": "expected to", "zero risk": "low risk", "risk-free": "low-risk", "risk free": "low-risk", "no risk": "low risk" };
const PERIOD_WORD = /(per (?:day|week|month|quarter|year)|a (?:day|week|month|quarter|year)|\/(?:day|wk|week|mo|month|yr|year)|daily|weekly|monthly|quarterly|yearly|annually|annual)/i;
const PERIOD_TO = { day: "per day", week: "per week", month: "per month", quarter: "per quarter", year: "per year" };

function capFirst(s) { return s.replace(/^(\s*(?:[-*+]\s+|\d+[.)]\s+|#+\s+)?)([a-z])/, (m, p, c) => p + c.toUpperCase()); }

export function fixDraft(draft, findings) {
  const lines = draft.replace(/\r\n?/g, "\n").split("\n");
  const changes = [];
  const left = [];
  const touched = new Map(); // line index -> Set of values already corrected
  const mark = (i, v) => (touched.get(i) ?? touched.set(i, new Set()).get(i)).add(v);
  const sorted = findings.slice().sort((a, b) => a.line - b.line || (ORDER[a.check] ?? 99) - (ORDER[b.check] ?? 99));

  for (const x of sorted) {
    const i = x.line - 1;
    const before = lines[i];
    if (before == null || !(x.check in ORDER)) { left.push(x); continue; }
    let after = before;
    let m;
    switch (x.check) {
      case "math-error": {
        if ((m = x.message.match(/ is (-?[\d.,]+%?), not (-?[\d.,]+%?)\.$/))) {
          const at = after.indexOf(x.text), k = x.text.lastIndexOf(m[2]);
          if (at >= 0 && k >= 0) { after = after.slice(0, at) + x.text.slice(0, k) + m[1] + x.text.slice(k + m[2].length) + after.slice(at + x.text.length); mark(i, m[2]); }
        }
        break;
      }
      case "table-total": {
        if ((m = x.message.match(/add up to ([\d.,-]+), but/))) { after = after.replace(new RegExp("(\\|\\s*)" + reEsc(x.text) + "(\\s*\\|)"), `$1${m[1]}$2`); mark(i, x.text); }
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
        if ((m = x.message.match(/that date is a (\w+)/))) after = after.replace(x.text, x.text.replace(WEEKDAY, m[1]));
        else if (/does not exist/.test(x.message)) after = after.replace(x.text, "[date]");
        break;
      }
      case "fake-source": {
        if (x.severity === "error") {
          // drop the made-up attribution: "Studies show 68% of teams..." -> "68% of teams..."
          after = after.replace(new RegExp(reEsc(x.text) + "(?:\\s+that)?[,:]?\\s*", "i"), "");
          after = capFirst(after).replace(/([.!?]\s+)([a-z])/g, (mm, p, c) => p + c.toUpperCase());
        }
        break;
      }
      case "invented-quote": {
        after = after.replace(x.text, x.text.replace(/^[“"]|[”"]$/g, ""));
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
        if (x.severity !== "error" || touched.get(i)?.has(x.text)) break;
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
export function fixAll(draft, recheck, passes = 3) {
  let text = draft;
  const changes = [];
  let left = [];
  for (let p = 0; p < passes; p++) {
    const res = fixDraft(text, recheck(text));
    left = res.left;
    if (!res.changes.length) break;
    changes.push(...res.changes);
    text = res.text;
  }
  return { text, changes, left: recheck(text) };
}
