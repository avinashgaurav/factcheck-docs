// The script checks (eight here, six in evalchecks.js, nine in morechecks.js). Each takes the document units and a context, and
// returns findings: { check, severity, line, text, message }.
//
// severity: "error" (very likely wrong), "warning" (check it), "note" (tidy up).

import { findNumbers, isLabelled, isSupported, derivedValues, sourceValues } from "./numbers.js";
import { findDates, daysInMonth, weekdayOf, dateKey } from "./dates.js";
import { URL_RE } from "./text.js";
import { inventedQuotes, periodMismatch, tableTotals, overclaims, missingOwners, missingSections } from "./evalchecks.js";
import { notesConflict, countMismatch } from "./notecheck.js";
import { topicWords } from "./morechecks.js";
import { scaleMismatch, roundingDrift, percentPoints, directionFlip, relativeDates, brokenLinks, roleChanges, readability, missingFacts } from "./morechecks.js";

const f = (check, severity, unit, text, message) => ({ check, severity, line: unit.line, text, message });

/** 1. Figures that are neither in the source nor labelled as assumptions. */
export function unsourcedNumbers(units, ctx) {
  if (!ctx.hasSource) return [];
  // Numbers the doc derives step by step (a rate, then a gap from that rate)
  // are supported if each step is. Grow the pool of supported values over a
  // few passes, and let each sentence or table row combine its own supported
  // numbers (an ICE score is the product of the row's three inputs).
  let pool = ctx.values.slice();
  const figPool = (ctx.figures ?? ctx.values).slice();
  let derived = ctx.derived;
  const sortAbs = (arr) => Float64Array.from(arr.filter(Number.isFinite).map(Math.abs)).sort();
  let derivedSorted = sortAbs(derived);
  const supported = new Set();
  const supKeys = new Set(); // line|start|raw of each supported figure, so later passes can look them up
  for (let pass = 0; pass < 2; pass++) {
    ctx._topicPass = pass;
    let grew = false;
    for (const u of units) {
      const nums = findNumbers(u.text);
      const local = [];
      const labelled = isLabelled(u.text); // "a target of 45% (my assumption)": figures computed from it are fine too
      for (const n of nums) {
        if (supported.has(n) || labelled || (inSorted(n, derivedSorted) && (isLiteral(n, ctx) || inSorted(n, topicDerived(u, units, supported, ctx))))) {
          if (!supported.has(n)) { supported.add(n); supKeys.add(`${u.line}|${n.start}|${n.raw}`); grew = true; pool.push(n.value); figPool.push(n.value); }
          local.push(n.value);
        }
      }
      const combos = rowCombos(local);
      for (const n of nums) {
        if (!supported.has(n) && combos.some((d) => Math.abs(d - n.value) <= Math.max(Math.abs(n.value) * 0.005, 0.5 * 10 ** -n.decimals))) {
          supported.add(n); supKeys.add(`${u.line}|${n.start}|${n.raw}`); grew = true; pool.push(n.value); figPool.push(n.value);
        }
      }
    }
    if (!grew) break;
    derived = derivedValues([...new Set(pool)], [...new Set(figPool)]);
    derivedSorted = sortAbs(derived);
  }
  const out = [];
  ctx._topicPass = "final";
  const noteNums = noteNumbers(ctx.source ?? "");
  // an incident severity the notes never gave: "Severity: SEV-1"
  const sevInNotes = /\b(?:sev(?:erity)?|priority)\b|\bP[0-4]\b/i.test(ctx.source ?? "");
  if (!sevInNotes) for (const u of units) {
    const m = u.text.match(/\bSEV[- ]?[0-4]\b|\bSeverity\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(?:P[0-4]|S[0-4]|critical|high|major)\b/i);
    if (m && !u.heading) { out.push(f("unsourced-number", "warning", u, m[0], `Your notes give no severity for this incident, so "${m[0]}" was chosen by the AI. Confirm it.`)); break; }
  }
  let targetCols = null; // columns headed "Target", "Goal", "Forecast" in the current table
  for (const u of units) {
    if (u.heading) { targetCols = null; continue; }
    if (u.header) { targetCols = cells(u.text).map((c, i) => (TARGET_HEAD.test(c) ? i : -1)).filter((i) => i >= 0); continue; }
    if (!u.table) targetCols = null;
    // a target, forecast or SLA is a commitment: it must be in the notes as written, not merely computable from them
    const targetUnit = !SOFT_LABEL.test(u.text) && (TARGET_CTX.test(u.text) || (u.table && targetCols?.length));
    if (targetUnit) {
      out.push(...targetFindings(u, u.table && targetCols?.length && !TARGET_CTX.test(u.text) ? targetCols : null, noteNums));
      continue;
    }
    for (const n of findNumbers(u.text)) {
      if (supKeys.has(`${u.line}|${n.start}|${n.raw}`) && inSorted(n, derivedSorted)) continue;
      if (isLabelled(u.text)) continue;
      if (inSorted(n, derivedSorted)) {
        // a figure that is only "computable" must be computable from notes about the same thing:
        // two unrelated numbers in the notes can combine to almost anything
        if (ctx.values.some((v) => Math.abs(v - n.value) <= Math.max(Math.abs(n.value) * 0.005, 0.5 * 10 ** -n.decimals))) continue;
        if (inSorted(n, topicDerived(u, units, supported, ctx))) continue;
      }
      const severity = n.kind === "count" || n.kind === "duration" ? "warning" : "error";
      const what = n.kind === "duration" ? "This duration" : n.raw;
      out.push(f("unsourced-number", severity, u, n.raw, n.kind === "duration" ? `${n.raw} (a duration or deadline) is not in your input. If you chose it, say so; if not, confirm it.` : `${what} is not in your input, not computed from it, and not labelled as an assumption or target.`));
    }
  }
  return out;
}

// Targets and forecasts: "Target a 50% reduction", "| Onboarding | 4.5 days | Under 2 days |" under a "Target" column,
// "expected to reduce churn from 3.5% to 2%", "a 99.99% SLA", "KR 2.4: an NPS of 50".
const TARGET_CTX = /\b(?:target(?:s|ed|ing)?|goals?|aim(?:s|ing)? (?:for|to)|SLAs?|SLOs?|expected to (?:reduce|increase|cut|lift|grow|generate|save|reach|deliver|improve|drop|rise)|projected to|forecast(?:ed)? to|would (?:generate|add|save|increase|reduce|deliver|lift|cut|bring)|KR\s*\d+(?:\.\d+)?\s*:)/i;
const SOFT_LABEL = /\b(?:assum\w*|estimat\w*|tbd|hypothes\w*|illustrative|example|e\.g\.|for instance|placeholder|to (?:be )?(?:confirm|validat|verif)\w*|unverified|guess|my|our own)\b/i;
const TARGET_HEAD = /\b(?:target|goal|forecast|projected|projection|sla|plan(?:ned)?\s+(?:value|figure))\b/i;
const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
const DURATION_WORD = /^(?:day|week|month|hour|minute|min|year|sprint|quarter|second|sec|ms)/;
const cells = (row) => row.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split("|");
const nextWord = (text, end) => (text.slice(end).match(/^\s*(?:-\s*)?([a-z]+)/i)?.[1] ?? "").toLowerCase();
function smallInts(text) {
  // whole numbers findNumbers leaves out as structure ("2 days", "10 of 18"), minus dates and list markers
  const out = [];
  for (const m of text.matchAll(/(?<![\w.,:/$€£₹-])(\d{1,2})(?![\w.,:%/]|\.\d)/g)) {
    const end = m.index + m[0].length;
    if (/^\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(text.slice(end))) continue;
    if (/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*$/i.test(text.slice(Math.max(0, m.index - 10), m.index))) continue;
    if (/^[\s>*|#-]*$/.test(text.slice(0, m.index)) && /^[.)]\s/.test(text.slice(end))) continue;
    if (/\b(?:KR|Phase|Step|Objective|Section|v|Q|H|P|SEV)\s*-?$/i.test(text.slice(Math.max(0, m.index - 10), m.index))) continue;
    out.push({ raw: m[1], value: +m[1], kind: "count", start: m.index, end, decimals: 0 });
  }
  return out;
}
function noteNumbers(source) {
  const out = [];
  for (const line of source.split("\n")) {
    const nums = findNumbers(line);
    for (const n of [...nums, ...smallInts(line).filter((x) => !nums.some((y) => x.start >= y.start && x.start < y.end))]) out.push({ value: n.value, kind: n.kind, word: nextWord(line, n.end) });
    for (const m of line.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty|hundred)\b/gi)) out.push({ value: WORDS[m[1].toLowerCase()], kind: "count", word: nextWord(line, m.index + m[0].length) });
  }
  return out;
}
function targetFindings(u, cols, noteNums) {
  let text = u.text;
  if (cols) { const cs = cells(u.text); text = cols.map((i) => cs[i] ?? "").join(" | "); }
  const nums = findNumbers(text);
  const all = [...nums, ...smallInts(text).filter((x) => !nums.some((y) => x.start >= y.start && x.start < y.end))];
  const close = (a, b, d = 0) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.001, 0.5 * 10 ** -d); // 99.7% is not 99.99%
  const literal = (n) => {
    const w = nextWord(text, n.end);
    return noteNums.some((m) => close(m.value, n.value, n.decimals) && (n.kind !== "percent" || m.kind === "percent") && (n.kind !== "money" || m.kind === "money") &&
      (!DURATION_WORD.test(w) || DURATION_WORD.test(m.word) && m.word.slice(0, 3) === w.slice(0, 3)));
  };
  const lit = all.filter(literal);
  // figures this line works out from its own literal figures are fine: "from 68% to 78%, +10 points", "65% of 2,000 = 1,300"
  const lv = findNumbers(u.text).filter(literal).map((n) => n.value);
  const combos = rowCombos(lv);
  for (const x of lv) for (const y of lv) if (x !== y) combos.push(x - y, (x * y) / 100, ...(y ? [(x / y) * 100, ((x - y) / y) * 100] : []));
  const out = [];
  for (const n of all) {
    if (lit.includes(n) || combos.some((d) => close(d, n.value, n.decimals))) continue;
    out.push(f("unsourced-number", "warning", u, n.raw, `${n.raw}${DURATION_WORD.test(nextWord(text, n.end)) ? " " + nextWord(text, n.end) : ""} is a target or forecast your notes don't give. If you set it, say so; if the AI chose it, check it.`));
  }
  return out;
}

const isLiteral = (n, ctx) => ctx.values.some((v) => Math.abs(v - n.value) <= Math.max(Math.abs(n.value) * 0.005, 0.5 * 10 ** -n.decimals));

// Values a reader could combine for this sentence: figures from note lines that share a topic word with it,
// plus figures this draft already established nearby or about the same thing. Built once per sentence and cached:
// a naive version of this was quadratic to cubic on long docs.
function topicDerived(u, units, supported, ctx) {
  const memo = (ctx._topic ??= { unitWords: new Map(), unitNums: new Map(), table: new Map(), cache: new Map(), notes: null, idx: new Map(units.map((x, k) => [x, k])) });
  const tw = (v) => memo.unitWords.get(v) ?? memo.unitWords.set(v, topicWords(v.text)).get(v);
  const nums = (v) => memo.unitNums.get(v) ?? memo.unitNums.set(v, findNumbers(v.text)).get(v);
  memo.notes ??= (ctx.source ?? "").split("\n").filter((l) => l.trim()).map((l) => ({ words: topicWords(l), vals: sourceValues(l) }));
  if (!memo.table.size) {
    let b = 0;
    units.forEach((x, k) => { if (x.table && !(k && units[k - 1].table)) b++; memo.table.set(x, x.table ? b : 0); });
  }
  // one build per sentence per pass of the caller (the supported pool only grows between passes that matter)
  const hit = memo.cache.get(u);
  if (hit && hit.pass === ctx._topicPass) return hit.out;
  if (memo.supPass !== ctx._topicPass || memo.supSize !== supported.size) { memo.supVals = new Set([...supported].map((x) => x.value)); memo.supPass = ctx._topicPass; memo.supSize = supported.size; }
  const supVals = memo.supVals;
  const idx = memo.idx.get(u);
  const near = units.slice(Math.max(0, idx - 2), idx + 1);
  // the topic is this sentence plus the two before it ("...target (45%)... It's an 11-point gain, or 32% relative")
  const words = new Set(near.flatMap((v) => [...tw(v)]));
  const vals = [];
  const shares = (set) => { for (const w of set) if (words.has(w)) return true; return false; };
  for (const n of memo.notes) if (shares(n.words)) vals.push(...n.vals); // includes "2 roles", "12 months"
  for (const m of u.text.matchAll(/(?<![\w.$€£₹])\d{1,2}(?![\d.,%])/g)) vals.push(+m[0]); // "2 | $185,000 | $370,000"
  const block = memo.table.get(u);
  for (let k = Math.max(0, idx - 200); k <= idx; k++) {
    const v = units[k];
    if (!(k >= idx - 2 || (block && memo.table.get(v) === block) || shares(tw(v)))) continue;
    for (const n of nums(v)) if (supVals.has(n.value)) vals.push(n.value);
  }
  const uniq = [...new Set(vals)].slice(0, 40);
  const out = derivedValues(uniq);
  // a figure from the sentences just before may combine with any figure in the notes (34% today, 45% target -> 32% relative)
  const nearVals = near.flatMap((v) => nums(v)).filter((n) => supVals.has(n.value)).map((n) => n.value);
  // within one topic, products are fair: 2 roles x $185k, 312 accounts x 11 seats x $10 (triples on the first 12 only)
  for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
    out.push(uniq[i] * uniq[j]);
    if (j < 12) for (let k = j + 1; k < 12 && k < uniq.length; k++) out.push(uniq[i] * uniq[j] * uniq[k]);
  }
  const sorted = Float64Array.from(out.filter(Number.isFinite).map(Math.abs)).sort();
  sorted.nearVals = nearVals; // checked lazily against the notes in inSorted (pairing them up front was millions of values)
  sorted.noteVals = ctx.values;
  memo.cache.set(u, { pass: ctx._topicPass, out: sorted });
  return sorted;
}

// is n within rounding of a value in a sorted list? (binary search; the list can hold tens of thousands of values)
function inSorted(n, arr) {
  const v = Math.abs(n.value), tol = Math.max(v * 0.005, 0.5 * 10 ** -n.decimals);
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < v - tol) lo = mid + 1;
    else if (arr[mid] > v + tol) hi = mid - 1;
    else return true;
  }
  // a figure from the sentences just before may combine with any figure in the notes (34% today, 45% target -> 32% relative)
  if (arr.nearVals) for (const a of arr.nearVals) for (const b of arr.noteVals) {
    const c = [a + b, a - b, b - a];
    if (b) c.push((a / b) * 100, ((a - b) / b) * 100, ((b - a) / b) * 100);
    if (a) c.push((b / a) * 100, ((b - a) / a) * 100, ((a - b) / a) * 100);
    if (c.some((x) => Math.abs(Math.abs(x) - v) <= tol)) return true;
  }
  return false;
}

function rowCombos(vals) {
  const out = [];
  const v = vals.slice(0, 8);
  for (let i = 0; i < v.length; i++)
    for (let j = i + 1; j < v.length; j++) {
      out.push(v[i] * v[j], v[i] + v[j]);
      for (let k = j + 1; k < v.length; k++) out.push(v[i] * v[j] * v[k], v[i] + v[j] + v[k], (v[i] * v[j]) / v[k]);
    }
  return out;
}

/** 2. Arithmetic the document states and gets wrong. */
// is "nearly 20%" a fair way to say 12.5%? (nearly: just below; over: below the actual; about: within 10%)
function approxOk(q, actual, claimed) {
  if (/nearly|almost|just under/.test(q)) return claimed >= actual - 0.5 && claimed <= actual * 1.12 + 1;
  if (/just over/.test(q)) return claimed <= actual && claimed >= actual * 0.88 - 1;
  if (/over|more than/.test(q)) return claimed <= actual + 0.5;
  if (/under|less than/.test(q)) return claimed >= actual - 0.5;
  return Math.abs(actual - claimed) <= Math.max(1, actual * 0.1);
}

export function mathErrors(units, ctx = {}) {
  const out = [];
  const num = (s) => parseFloat(s.replace(/,/g, ""));
  for (const u of units) {
    const t = u.text;
    // "from 42,000 to 51,000 (+21%)" or "from 10% to 6%, a 40% drop"
    for (const m of t.matchAll(/from\s+[$€£₹]?([\d,.]*\d)(?![\d,.]*\d)\s*%?\s*(?:[a-zA-Z]+\s+){0,3}to\s+[$€£₹]?([\d,.]*\d)(?![\d,.]*\d)\s*%?([^.%\d]{0,40}?)(?<![\d.])([+-]?\d+(?:\.\d+)?)\s*%\s*(increase|rise|growth|jump|up|drop|decrease|decline|fall|down|lift|more|less|higher|lower)?/gi)) {
      // the % must read as the change: "(+21%)", ", up 21%", ", a 21% rise"; not "..., and CSAT was 91%"
      // an approximation word before the % ("up nearly 20%", "(about 7% more)") is allowed and judged by its meaning
      const q = (/(?:nearly|almost|just under|just over|about|around|roughly|approximately|over|more than|under|less than|~)\s*$/i.exec(m[3]) || [""])[0].trim().toLowerCase();
      const lead = q ? m[3].trimEnd().slice(0, m[3].trimEnd().length - q.length) : m[3];
      if (!m[5] && !/(?:^|[\s(])(?:up|down|by|an?|or)\s*$|[(,:;\u2013\u2014-]\s*$|^[\s\w]{0,3}$/i.test(q ? lead.replace(/\s+$/, "") + " " : m[3])) continue;
      if (!m[5] && /\b(?:and|but|while|whereas|was|were|is|are)\b/i.test(m[3])) continue;
      const a = num(m[1]), b = num(m[2]), claimed = Math.abs(num(m[4]));
      if (!a || isNaN(b) || isNaN(claimed)) continue;
      const actual = Math.abs(((b - a) / a) * 100);
      const tol = Math.max(1, actual * 0.05);
      const wrong = q ? !approxOk(q, actual, claimed) : Math.abs(actual - claimed) > tol;
      if (wrong && Math.abs(Math.abs(b - a) - claimed) > 0.5) {
        out.push(f("math-error", "error", u, m[0].trim(), `Change from ${m[1]} to ${m[2]} is ${actual.toFixed(1)}%, not ${m[4]}%.`));
      }
    }
    // "300 of 1,200 (25%)" / "300 out of 1,200, or 25%"
    for (const m of t.matchAll(/([\d,]+(?:\.\d+)?)\s+(?:out\s+)?of\s+(?:the\s+)?([\d,]+(?:\.\d+)?)\b([^.%\d]{0,40}?)(\d+(?:\.\d+)?)\s*%/gi)) {
      const a = num(m[1]), b = num(m[2]), claimed = num(m[4]);
      const qq = (/(?:nearly|almost|just under|just over|about|around|roughly|approximately|over|more than|under|less than|~)\s*$/i.exec(m[3]) || [""])[0].trim().toLowerCase();
      if (qq && b && !approxOk(qq, (a / b) * 100, claimed)) { out.push(f("math-error", "error", u, m[0].trim(), `${m[1]} of ${m[2]} is ${((a / b) * 100).toFixed(1)}%, so "${qq} ${m[4]}%" is wrong.`)); continue; }
      if (qq) continue;
      if (!b) continue;
      const actual = (a / b) * 100;
      if (Math.abs(actual - claimed) > Math.max(0.6, actual * 0.02)) {
        out.push(f("math-error", "error", u, m[0].trim(), `${m[1]} of ${m[2]} is ${actual.toFixed(1)}%, not ${m[4]}%.`));
      }
    }
    // "a + b = c" and "a x b = c"
    for (const m of t.matchAll(/([\d,]+(?:\.\d+)?)\s*([+\-x×*\/÷])\s*([\d,]+(?:\.\d+)?)\s*=\s*([\d,]+(?:\.\d+)?)/g)) {
      const a = num(m[1]), b = num(m[3]), c = num(m[4]);
      const op = m[2];
      const r = op === "+" ? a + b : op === "-" ? a - b : /[x×*]/.test(op) ? a * b : a / b;
      if (Math.abs(r - c) > Math.max(0.01, Math.abs(r) * 0.005)) {
        out.push(f("math-error", "error", u, m[0].trim(), `${m[1]} ${op} ${m[3]} is ${+r.toFixed(2)}, not ${m[4]}.`));
      }
    }
  }
  // the claim before the pair ("grew 16%, from 35.1% to 38.6%") or in the next sentence ("... to 38.6%. That is a 16% increase.")
  const pairOf = (t) => {
    const m = t.match(/from\s+([$€£₹]?)([\d,.]*\d)\s*(%|[kmb]n?\b)?\s*(?:[a-zA-Z]+\s+){0,3}?to\s+([$€£₹]?)([\d,.]*\d)\s*(%|[kmb]n?\b)?/i);
    if (!m) return null;
    const a = num(m[2]), b = num(m[5]);
    const isYear = (x, cur, suf) => !cur && !suf && Number.isInteger(x) && x >= 1900 && x <= 2100;
    if (isYear(a, m[1], m[3]) || isYear(b, m[4], m[6])) return null; // "from 2025 to 2026" is a span of time
    return { a, b, pct: m[3] === "%" && m[6] === "%" };
  };
  units.forEach((u, i) => {
    const before = u.text.match(/\b(?:up|down|rose|fell|grew|increased|decreased|dropped|declined|climbed|jumped|went up|went down)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s?%,?\s+from\s/i);
    const next = /^(?:that|this|which)(?:'s|\s+is|\s+was|\s+means)\s+(?:an?\s+|about\s+|roughly\s+)?(\d+(?:\.\d+)?)\s?%\s+(?:increase|rise|growth|drop|decrease|decline|improvement|jump|fall|gain|lift|reduction|cut)/i.exec(u.text);
    const claimed = before ? before[1] : next ? next[1] : null;
    if (!claimed) return;
    if (next && /\b(?:over|than|versus|vs\.?|against|compared (?:to|with)|relative to)\s+(?:the\s+)?(?:plan|target|budget|forecast|goal|last|prior|previous)/i.test(u.text)) return;
    const p = pairOf(before ? u.text.slice(before.index) : (units[i - 1]?.text ?? ""));
    if (!p || !p.a || isNaN(p.b)) return;
    const actual = Math.abs(((p.b - p.a) / p.a) * 100), c = parseFloat(claimed);
    if (Math.abs(actual - c) > Math.max(1, actual * 0.05) && !(p.pct && Math.abs(Math.abs(p.b - p.a) - c) < 0.05)) {
      out.push(f("math-error", "error", u, `${claimed}%`, `From ${p.a} to ${p.b} is a ${actual.toFixed(1)}% change, not ${claimed}%.`));
    }
  });
  // tables: a change column that doesn't match the two figures before it ("$99 | $115 | +18.2%")
  const cellNum = (c) => { const m = c.replace(/\*\*/g, "").match(/^\s*[$€£₹]?\s*([\d,]+(?:\.\d+)?)\s*(k|m)?\b(?!\s*%)/i); return m ? parseFloat(m[1].replace(/,/g, "")) * ({ k: 1e3, m: 1e6 }[(m[2] || "").toLowerCase()] ?? 1) : null; };
  let header = null, prevLine = -9;
  for (const u of units) {
    if (!u.table) { header = null; continue; }
    const cells = u.text.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim());
    if (!header || u.line > prevLine + 2) { header = cells; prevLine = u.line; continue; }
    prevLine = u.line;
    for (let c = 2; c < cells.length; c++) {
      const pm = cells[c].replace(/\*\*/g, "").match(/^([+\-−]?)(\d+(?:\.\d+)?)\s*%$/);
      if (!pm || !(pm[1] || /change|delta|diff|growth|increase|decrease|uplift|%/i.test(header[c] || ""))) continue;
      const a = cellNum(cells[c - 2]), b = cellNum(cells[c - 1]);
      if (!a || b == null) continue;
      const actual = ((b - a) / a) * 100, claimed = (pm[1] === "-" || pm[1] === "−" ? -1 : 1) * parseFloat(pm[2]);
      if (Math.abs(actual - claimed) > Math.max(0.6, Math.abs(actual) * 0.02)) {
        out.push(f("math-error", "error", u, cells[c], `${cells[c - 2]} to ${cells[c - 1]} is ${Math.abs(actual).toFixed(1)}%, not ${pm[2]}%.`));
      }
    }
  }
  // "the Enterprise plan will increase by approximately 15%" when its table row goes $1,499 -> $1,799 (20%)
  const rows = units.filter((u) => u.table).map((u) => u.text.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()))
    .filter((c) => c.length >= 3).map((c) => ({ label: c[0].replace(/\*\*/g, "").toLowerCase(), nums: c.slice(1).map(cellNum).filter((x) => x != null) }))
    .filter((r) => r.nums.length >= 2 && /[a-z]{4,}/.test(r.label));
  if (rows.length) for (const u of units) {
    if (u.table || u.heading) continue;
    for (const clause of u.text.split(/,\s*while\s+|;\s*|\s+while\s+|,\s*and\s+(?=the\s)/i)) {
      const m = clause.match(/\b(?:increase|rise|grow|raise|reduce|cut|lower|decrease|drop|fall|decline)\w*\s+(?:\w+\s+){0,3}?by\s+(?:approximately\s+|about\s+|around\s+|roughly\s+|~)?(\d+(?:\.\d+)?)\s?%/i);
      if (!m) continue;
      const cw = clause.toLowerCase();
      // the clause names the row: every label word, or all but one when the label has three or more
      const row = rows.find((r) => { const lw = (r.label.match(/[a-z]{4,}/g) || []).filter((w) => !/^(?:monthly|current|proposed|total)$/.test(w)); const hit = lw.filter((w) => cw.includes(w)).length; return lw.length && (hit === lw.length || (lw.length >= 3 && hit >= lw.length - 1)); });
      if (!row) continue;
      const [a, b] = row.nums, actual = (Math.abs(b - a) / a) * 100, claimed = parseFloat(m[1]);
      const loose = /approximately|about|around|roughly|~/i.test(m[0]);
      if (a && Math.abs(actual - claimed) > Math.max(loose ? 2 : 0.6, actual * (loose ? 0.1 : 0.02))) {
        out.push(f("math-error", "error", u, `${m[1]}%`, `${row.label[0].toUpperCase() + row.label.slice(1)} goes from ${a.toLocaleString("en-US")} to ${b.toLocaleString("en-US")}: that change is ${actual.toFixed(1)}%, not ${m[1]}%.`));
      }
    }
  }
  // "31 accounts (82.5%)" when the notes say "31 accounts (77.5%)"
  if (ctx.hasSource) {
    const PAIR = /([\d,]+)\s+([a-z]+?)s?\s*\((\d+(?:\.\d+)?)%\)/gi;
    const known = new Map();
    for (const m of (ctx.source ?? "").matchAll(PAIR)) known.set(`${m[1]}|${m[2].toLowerCase()}`, m[3]);
    for (const u of units) for (const m of u.text.matchAll(PAIR)) {
      const want = known.get(`${m[1]}|${m[2].toLowerCase()}`);
      if (want && Math.abs(parseFloat(want) - parseFloat(m[3])) > 0.05) out.push(f("math-error", "error", u, m[0], `In your notes, ${m[1]} ${m[2]}s is ${want}%, not ${m[3]}%.`));
    }
  }
  return out;
}

const STOP = new Set(("the a an of in on at to for and or our their its is was are be by with from this that per vs were has have had about around roughly nearly almost " +
  "says said say needed need costs cost paid pays pay only just also each every then than over under at least some all").split(" "));

/** 3. The same metric stated with two different values. */
export function contradictions(units) {
  const seen = new Map();
  const out = [];
  for (const u of units) {
    if (u.heading || u.table || isLabelled(u.text)) continue;
    for (const n of findNumbers(u.text)) {
      if (n.kind !== "percent" && n.kind !== "money" && n.kind !== "count") continue;
      let key;
      if (n.kind === "count") {
        // "4 customers asked" vs "6 customers asked": the two words after the number name the metric
        // only in prose, and only when the number is directly followed by the metric's words
        const m = !u.table && u.text.slice(n.end).match(/^\s+([a-z][a-z-]+)\s+([a-z][a-z-]+)\b/);
        key = m && !STOP.has(m[1]) && !STOP.has(m[2]) && !/^(?:hours?|days?|weeks?|months?|mins?|minutes?|people|times)$/.test(m[1]) ? `${m[1]} ${m[2]}` : "";
      } else {
        const words = u.text.slice(0, n.start).toLowerCase().match(/[a-z][a-z-]+/g) || [];
        key = words.filter((w) => !STOP.has(w) && w.length > 2).slice(-1).join(" ");
      }
      if (MONTH_OR_DAY.test(key)) continue; // "7 January: 10%", "11 January: 50%" are a schedule, not one metric
      if (!key || /\b(from|to|was|now|today|before|after|week|month|quarter|year|target|goal)\b/.test(u.text.slice(Math.max(0, n.start - 30), n.start).toLowerCase())) continue;
      const k = `${n.kind}:${key}`;
      const prev = seen.get(k);
      if (prev && Math.abs(prev.value - n.value) > 1e-9 && prev.unit !== u) {
        out.push(f("contradiction", "warning", u, n.raw, `"${key}" is ${n.raw} here but ${prev.raw} ${prev.line === u.line ? "earlier on this line" : `on line ${prev.line}`}.`));
      } else if (!prev) seen.set(k, { value: n.value, raw: n.raw, line: u.line, unit: u });
    }
  }
  // restatements: "Gross margin came in at 85% for the period.", "Recap: churn at 3%.", "Net revenue churn is 2.9%."
  const RESTATE = /^(?:recap:\s*|in summary,?\s*|overall,?\s*)?(?:the\s+|our\s+)?([A-Za-z][\w -]{2,50}?)\s+(?:is|was|were|are|came in at|stood at|ended at|landed at|finished at|totall?ed|at)\s+(?:about\s+|around\s+)?([$€£₹]?\d[\d,]*(?:\.\d+)?\s?(?:%|k|m|bn)?)/i;
  const stemW = (w) => w.toLowerCase().replace(/(?:ies|es|s)$/, "");
  for (const u of units) {
    if (u.heading || u.table || isLabelled(u.text)) continue;
    const m = u.text.match(RESTATE);
    if (!m) continue;
    const n = findNumbers(m[2])[0];
    if (!n) continue;
    const subj = (m[1].toLowerCase().match(/[a-z][a-z-]+/g) || []).filter((w) => !STOP.has(w) && w.length > 2).map(stemW);
    if (!subj.length) continue;
    const QUAL = /\b(?:net|gross|adjusted|organic|total|annual|monthly|weekly|daily|average|median|new|existing)\b/gi;
    const quals = (t) => new Set((t.toLowerCase().match(QUAL) || []));
    const TIME = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|q[1-4]|h[12]|20\d\d|last (?:week|month|quarter|year)|this (?:week|month|quarter|year)|next (?:week|month|quarter|year)|today|yesterday)\b/gi;
    const times = (t) => [...new Set((t.toLowerCase().match(TIME) || []))].sort().join(",");
    const subjQ = quals(m[1]);
    for (const v of units) {
      if (v === u || v.line >= u.line || v.heading) continue;
      const vw = (v.text.toLowerCase().match(/[a-z][a-z-]+/g) || []).map(stemW);
      if (!subj.every((w) => vw.includes(w))) continue;
      // "Churn was 3% in January" vs "Churn was 5% in February" are two periods, not a contradiction
      const tu = times(u.text), tv = times(v.text);
      if (tu && tv && tu !== tv) continue;
      // "Revenue was 9%" vs "Net revenue was 5%" are two measures
      const vq = quals(v.text.slice(0, Math.max(0, v.text.toLowerCase().indexOf(subj[0])) + 40));
      if ([...vq].some((q) => !subjQ.has(q)) || [...subjQ].some((q) => !vq.has(q))) continue;
      const nums = findNumbers(v.text).filter((x) => x.kind === n.kind);
      if (!nums.length || nums.some((x) => Math.abs(x.value - n.value) <= Math.abs(n.value) * 0.005)) continue;
      const at = v.text.toLowerCase().indexOf(subj[subj.length - 1]);
      const old = nums.sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at))[0];
      if (!out.some((x) => x.line === u.line && x.text === n.raw)) out.push(f("contradiction", "warning", u, n.raw, `"${m[1].trim()}" is ${n.raw} here but ${old.raw} on line ${v.line}.`));
      break;
    }
  }
  return out;
}

const MONTH_OR_DAY = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/;

const SOURCE_PHRASES =
  /\b(studies (?:show|suggest|find|found)|research (?:(?:from|by) (?!our |my |internal )(?:[\w&.']+ ){1,4})?(?:shows|suggests|finds|found|indicates|confirms|proves)|(?:industry|market|third-party|independent) (?:research|data|analysis|studies|reports|surveys) (?:shows?|suggests?|indicates?|finds?|found|confirms?)|(?<!\b(?:our|my|internal|customer|user|team) )(?<!\b(?:our|my) (?:customer|user|team) )(?:recent )?surveys (?:show|suggest|find|found)|an? (?:recent |(?:19|20)\d\d )?(?:(?:gartner|forrester|mckinsey|idc|deloitte|bcg|bain|pwc|accenture|harvard|stanford|mit) )?(?:study|survey|report) (?:by|from|shows|found)|according to (?:a |the |recent )?(?:study|survey|report|research|data|gartner|forrester|mckinsey|idc|statista|harvard|hbr|deloitte|bcg|bain|pwc|accenture)|(?:gartner|forrester|mckinsey|idc|statista|deloitte|bcg|bain) (?:says|reports|found|estimates|predicts)|industry (?:average|benchmark|standard|norm)s?|(?:experts|analysts) (?:say|agree|estimate|predict)|on average,? (?:companies|teams|users|customers)|best practices? (?:say|show|suggest)s?)\b/i;

const NORM = /\b(usually|typically|tend(?:s)? to|as a rule|on average|most (?:companies|teams|businesses|startups|customers|users|buyers)|most (?!of\b)\w+ (?:companies|businesses|startups)|(?:is|are) (?:the )?(?:standard|norm|common practice)|industry[- ]standard|commonly|generally speaking)\b/i;

// "11 seats each on average", "it took 54 days on average": when the figure that "on average" qualifies
// is in your notes as written, it is an average you gave, not an outside norm.
function describesSourcedFigures(norm, text, ctx) {
  if (!ctx.hasSource || !/^on average$/i.test(norm.match[0])) return false;
  const n = findNumbers(text.slice(0, norm.index)).pop();
  return !!n && ctx.values.includes(n.value);
}

/** 4. Claimed sources the input never gave, and links that are not in the input. */
export function fakeSources(units, ctx) {
  const out = [];
  for (const u of units) {
    const m = u.text.match(SOURCE_PHRASES);
    if (m && !ctx.sourceLower.includes(m[0].toLowerCase())) {
      out.push(f("fake-source", "error", u, m[0], ctx.hasSource ? `Cites "${m[0]}" but your input gives no such source. Name it and link it, or cut it.` : `Cites "${m[0]}" without naming the source. Name it and link it, or cut it.`));
    }
    const norm = u.text.match(NORM);
    if (norm && !isLabelled(u.text) && !ctx.sourceLower.includes(norm[0].toLowerCase()) && !describesSourcedFigures({ match: norm, index: norm.index }, u.text, ctx)) {
      out.push(f("fake-source", "warning", u, norm[0], `"${norm[0]}" states a general norm as fact. Give the source, or say it is your assumption.`));
    }
    for (const url of u.raw.match(URL_RE) || []) {
      if (ctx.hasSource && !ctx.sourceLower.includes(url.toLowerCase().replace(/[.,;]+$/, ""))) {
        out.push(f("fake-source", "warning", u, url, `Link is not in your input. Open it and confirm it says what the doc claims.`));
      }
    }
  }
  return dedupe(out);
}

const COMMON = new Set(
  ("I We You They He She It Our Their My Your This That These Those The A An If When While For And But Or So Then Also Next Now Today Tomorrow Yesterday " +
    "Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December " +
    "Jan Feb Mar Apr Jun Jul Aug Sep Sept Oct Nov Dec Q1 Q2 Q3 Q4 H1 H2 Yes No Not None All Each Every Some Any One Two Three Four Five Six Seven Eight Nine Ten " +
    "Assumption Assumptions Target Targets TBD Goal Goals Risk Risks Owner Owners Status Summary Context Background Problem Solution Scope Ask Why What How Who Where " +
    "Notes Note Option Options Recommendation Decision Decisions Metric Metrics Success Timeline Milestone Milestones Dependencies Dependency Appendix Overview Objective Objectives Key Results Result " +
    "Must Should Could Won't Will Can Need Needs Done Open Closed Blocked Ready Launch Product Engineering Design Marketing Sales Support Legal Finance Security Data Ops Customer Customers User Users Team Teams " +
    "Before After During Phase Week Month Quarter Year Day Days Weeks Months Given Then And Story Stories Acceptance Criteria Epic Feature Features Out In Non Functional Requirements Requirement Open Questions Question " +
    "Here There Please Thanks Hi Hello Dear Best Regards Management Leadership Board Investors Partners Everyone Nobody Someone Most Many Several Both Neither Revenue Growth Churn Usage Adoption Pricing Billing Onboarding Procurement Recruiting Hiring Nothing Everything Feedback Each Every General Availability Beta Alpha Head Director Manager Lead Chief Officer President Principal Senior Staff " +
    "Engineer Engineers Designer Designers Analyst Analysts Architect Researcher Scientist Specialist Coordinator Representative Representatives Rep Reps Consultant Developer Developers Administrator Associate Intern Founder").split(" "),
);

/** 5. Proper names (people, customers, tools, competitors) that the input never mentions. */
export function inventedNames(units, ctx) {
  if (!ctx.hasSource) return [];
  const out = [];
  const flagged = new Set();
  for (const u of units) {
    if (u.heading || u.header) continue;
    const text = u.text.replace(URL_RE, " ");
    for (const m of text.matchAll(/(?<![\w'])([A-Z][a-z]+[A-Za-z0-9]*|[A-Z][a-z]*[A-Z][A-Za-z0-9]+)(?:\s+([A-Z][a-z]+[A-Za-z0-9]*))?/g)) {
      const name = m[0];
      const first = m[1];
      const prefix = text.slice(0, m.index);
      const sentenceStart = /^[\s*_>#\-|"(\[]*(?:\d+[.)]\s*)?(?:\*\*)?$/.test(prefix) || /[:.!?](?:\*\*|__)?\s*(?:\*\*)?$/.test(prefix) || /\|\s*(?:\*\*)?$/.test(prefix);
      if (sentenceStart && !m[2] && !(m[1].length >= 4 && !/(?:ing|ion|ment|ness|ity)$/.test(m[1]) && /^\s+(?:has|have|had|is|was|asked|wants|signed|said|says|told|requested|reported|uses|used|will|plans|churned|renewed|joined|bought|chose|picked)\b/.test(text.slice(m.index + m[0].length)))) continue;
      const candidate = sentenceStart ? (m[2] || m[1]) : name;
      if (!candidate) continue;
      if (/^\s*(?:\*\*|__)?\s*:|^:/.test(text.slice(m.index + m[0].length))) continue; // a label: "**Product Designer:**"
      if (/^[A-Z0-9]+s?$/.test(candidate.replace(/\s+/g, ""))) continue; // acronyms: CSAT, API, ARR, and plurals: CFOs, APIs
      if (candidate.split(/\s+/).every((w) => COMMON.has(w))) continue;
      if (COMMON.has(sentenceStart ? candidate : first) && !m[2]) continue;
      const key = candidate.toLowerCase();
      if (flagged.has(key)) continue;
      if (candidate.split(/\s+/).some((w) => ctx.sourceLower.includes(w.toLowerCase()))) continue;
      if (ctx.allowNames.has(key)) continue;
      flagged.add(key);
      out.push(f("invented-name", "warning", u, candidate, `"${candidate}" does not appear in your input. If it is a person, customer, tool or competitor, check it is real and relevant.`));
    }
  }
  return out;
}

/** 6. Impossible dates, wrong weekdays, past dates used as future plans, and dates not in the input. */
export function dateErrors(units, ctx) {
  const out = [];
  const today = ctx.today;
  for (const u of units) {
    for (const d of findDates(u.text)) {
      if (d.day < 1 || d.day > daysInMonth(d.month, d.year)) {
        out.push(f("date-error", "error", u, d.raw, `${d.raw} does not exist.`));
        continue;
      }
      const year = d.year ?? (ctx.assumeYear || null);
      const lone = !d.weekday && findDates(u.text).length === 1 && /\((mon|tues|wednes|thurs|fri|satur|sun)day\)/i.exec(u.text);
      if (lone && year && weekdayOf(d.day, d.month, year) !== lone[1].slice(0, 3).toLowerCase()) {
        out.push(f("date-error", "error", u, lone[0].slice(1, -1), `${d.raw} is a ${fullDay(weekdayOf(d.day, d.month, year))}, not a ${lone[0].slice(1, -1)}.`));
      }
      if (d.weekday && year) {
        const actual = weekdayOf(d.day, d.month, year);
        if (actual !== d.weekday) out.push(f("date-error", "error", u, d.raw, `${d.raw}: that date is a ${fullDay(actual)}${d.year ? "" : ` in ${year}`}.`));
      }
      if (d.year && today) {
        const when = Date.UTC(d.year, d.month - 1, d.day);
        const future = /\b(will|launch\w*|ship\w*|go(?:es)? live|due|deadline|by|planned|scheduled|release\w*|start\w*)\b/i.test(u.text);
        if (when < today && future && !/\b(was|were|did|ran|ended|finished|completed|closed|held|took place|occurred|launched|shipped|released|happened|ago|last)\b/i.test(u.text)) {
          out.push(f("date-error", "warning", u, d.raw, `${d.raw} is in the past but reads as a future plan.`));
        }
      }
      if (ctx.hasSource && !isLabelled(u.text) && !ctx.sourceDates.has(dateKey(d)) && !(d.alt && ctx.sourceDates.has(`${d.alt.month}-${d.alt.day}`))) {
        out.push(f("date-error", "warning", u, d.raw, `${d.raw} is not in your input. Confirm it or mark it as a target.`));
      }
    }
  }
  return dedupe(out);
}

const LEFTOVER = /\[(?:tbd|tbc|todo|tk|(?:link|url)(?: to [^\]]*)?|date|name|owner|insert[^\]]*|placeholder|x{2,}|\.\.\.)\]|\b(?:TODO|FIXME|TKTK|XXX)\b|lorem ipsum|\{\{[^}]+\}\}|<(?:insert|your|add)[^>]*>|\binsert (?:\w+ ){0,3}here\b|\[(?:your|company|product) [^\]]+\]/gi;

// Case matters for these: "TBC" and "XX%" are placeholders, "Tbc Ltd" and "xx" may not be.
const LEFTOVER_CASED = /\bTBC\b|(?<![\w.])[$€£₹]?XX+(?:\.X+)?%?(?![\w])/g;

/** 7. Placeholders and template text left in the doc. */
export function leftovers(units) {
  const out = [];
  for (const u of units) {
    if (u.table) for (const c of u.text.split("|").map((x) => x.trim())) if (/^(?:tbd|tba|tbc|todo|\?+|-{1,2})$/i.test(c) && c !== "---") out.push(f("leftover", "note", u, c, `A table cell still says "${c}". Fill it in.`));
    for (const m of [...u.text.matchAll(LEFTOVER), ...u.text.matchAll(LEFTOVER_CASED)]) {
      out.push(f("leftover", "note", u, m[0], `Placeholder still to fill: ${m[0]}`));
    }
  }
  return out;
}

const VAGUE = /\b(overwhelming(?:ly)?|(?:big|huge|massive|major) (?:jump|boost|win|leap|spike|increase|improvement|uptick)|skyrocket\w*|soar\w*|explosive|incredibl[ey]|amazing|phenomenal|(?:very|extremely|hugely|incredibly) (?:positive|successful|popular|strong)|loved by|rave reviews|significant(?:ly)?|substantial(?:ly)?|dramatic(?:ally)?|drastic(?:ally)?|exponential(?:ly)?|massive(?:ly)?|huge|tremendous(?:ly)?|industry[- ]leading|best[- ]in[- ]class|world[- ]class|cutting[- ]edge|state[- ]of[- ]the[- ]art|game[- ]chang(?:ing|er)|revolutionary|unprecedented|seamless(?:ly)?|robust|next[- ]gen(?:eration)?|many (?:customers|users|teams)|most (?:customers|users|teams)|a lot of|tons of|countless)\b/gi;

/** 8. Vague or hype words with nothing measurable behind them. */
export function vagueClaims(units) {
  const out = [];
  for (const u of units) {
    if (u.heading) continue;
    if (findNumbers(u.text).length) continue; // backed by a figure in the same sentence
    for (const m of u.text.matchAll(VAGUE)) {
      out.push(f("vague-claim", "note", u, m[0], `"${m[0]}" with nothing measurable behind it. Say how much, or cut it.`));
    }
  }
  return out;
}

export const CHECKS = {
  "unsourced-number": unsourcedNumbers,
  "math-error": mathErrors,
  contradiction: contradictions,
  "fake-source": fakeSources,
  "invented-name": inventedNames,
  "date-error": dateErrors,
  leftover: leftovers,
  "vague-claim": vagueClaims,
  "invented-quote": inventedQuotes,
  "period-mismatch": periodMismatch,
  "table-total": tableTotals,
  overclaim: overclaims,
  "missing-owner": missingOwners,
  "missing-section": missingSections,
  "scale-mismatch": scaleMismatch,
  "rounding-drift": roundingDrift,
  "percent-points": percentPoints,
  "direction-flip": directionFlip,
  "relative-date": relativeDates,
  "broken-link": brokenLinks,
  "role-change": roleChanges,
  readability,
  "missing-fact": missingFacts,
  "notes-conflict": notesConflict,
  "count-mismatch": countMismatch,
};

function fullDay(abbr) {
  return { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" }[abbr];
}

function dedupe(findings) {
  const seen = new Set();
  return findings.filter((x) => {
    const k = `${x.check}|${x.line}|${x.text}|${x.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
