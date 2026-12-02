// Mutators plant one error of a known type into a clean draft.
// Each returns { draft, lines: [planted 1-based line numbers] } or null when it does not apply to that doc.
// `lines: null` means the error is an omission (a section or a figure removed): any new finding of the
// target check counts, since there is no line to point at.
//
// The phrasings are what an AI writer (or a person) would plausibly write. Several are deliberately
// ordinary variants of the same error ("~50%", "almost half", "slipped") so a check that only knows
// the textbook phrasing shows its misses. The target lines are found with simple patterns of our own,
// never with the checker's code.

const L = (d) => d.split("\n");
const J = (ls) => ls.join("\n");
const isHeading = (s) => /^\s*#/.test(s);
const isTable = (s) => /^\s*\|/.test(s);
const isProse = (s) => s.trim() && !isHeading(s) && !isTable(s);

/** Replace the first match of `re` on the first prose line where it matches. */
function replaceFirst(draft, re, fn, { prose = true, tables = false } = {}) {
  const ls = L(draft);
  for (let i = 0; i < ls.length; i++) {
    const s = ls[i];
    if (prose && !isProse(s) && !(tables && isTable(s))) continue;
    const m = s.match(re);
    if (!m) continue;
    const rep = fn(m, s, i);
    if (rep == null) continue;
    ls[i] = s.slice(0, m.index) + rep + s.slice(m.index + m[0].length);
    return { draft: J(ls), lines: [i + 1] };
  }
  return null;
}

/** Insert a new paragraph after the first prose line (or at the end). */
function insertPara(draft, text, { at = "first" } = {}) {
  const ls = L(draft);
  let i = at === "end" ? ls.length - 1 : ls.findIndex((s, k) => k > 0 && isProse(s) && !/^\s*[-*\d]/.test(s));
  if (i < 0) i = ls.length - 1;
  ls.splice(i + 1, 0, "", text);
  return { draft: J(ls), lines: [i + 3] };
}

const NUM = /([$€£₹]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(k|M)?(%)?/;
function fmtLike(v, dec, comma) {
  const s = v.toFixed(dec);
  if (!comma) return s;
  const [a, b] = s.split(".");
  return a.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (b ? "." + b : "");
}
const valOf = (m) => parseFloat(m[2].replace(/,/g, "") + (m[3] ? "." + m[3] : ""));

// A from-to pair in prose: "from $1.84M to $2.07M", "from 0.4% to 7.9%", "from 6.5 hours to 4 hours"
const PAIR = /from\s+([$€£₹]?)(\d[\d,]*(?:\.\d+)?)(k|M)?(%|\s(?:ms|hours|days))?\s+(?:[a-z]+\s+){0,3}?to\s+[$€£₹]?(\d[\d,]*(?:\.\d+)?)(k|M)?(%|\s(?:ms|hours|days))?/;
const pairVals = (m) => ({ a: parseFloat(m[2].replace(/,/g, "")), b: parseFloat(m[5].replace(/,/g, "")) });

function wrongPct(a, b) {
  const actual = ((b - a) / a) * 100;
  const w = Math.abs(actual) < 8 ? Math.abs(actual) + 9 : Math.abs(actual) * 1.6;
  return { actual, wrong: Math.round(w), dir: b > a ? "up" : "down", noun: b > a ? "increase" : "decrease" };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FULL_DATE = new RegExp(`(?:(${DAYS.join("|")}),\\s+)?(\\d{1,2})\\s+(${MONTHS.join("|")})(?:\\s+(20\\d\\d))?`);

// A whole figure in prose: not part of a date, a time, an ID (EXP-114), a list or KR number, or a year.
const FIG = /(?<![\w.,\/-])([$€£₹]?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(k|M)?(%)?(?![\w\/-]|[.,:]\d)/g;
function replaceFigure(draft, accept, make) {
  const ls = L(draft);
  for (let i = 0; i < ls.length; i++) {
    const s = ls[i];
    if (!isProse(s)) continue;
    for (const m of s.matchAll(FIG)) {
      const v = valOf(m);
      const before = s.slice(0, m.index), after = s.slice(m.index + m[0].length);
      if (new RegExp(`(?:${MONTHS.join("|")}|${DAYS.join("|")}),?\\s*$`).test(before)) continue;
      if (new RegExp(`^\\s*(?:${MONTHS.join("|")})`).test(after)) continue;
      if (/^\s*(?:to \d+ \w+ 20\d\d)/.test(after)) continue; // "2 to 23 November 2026"
      if (/\b(?:KR|Objective|Step)\s*$/.test(before) || /^\s*(?:[-*]|\d+\.)\s*$/.test(before)) continue;
      if (v >= 1900 && v <= 2100 && !m[1] && !m[5]) continue;
      if (!accept(v, m)) continue;
      const rep = make(m);
      if (rep == null) continue;
      ls[i] = s.slice(0, m.index) + rep + after;
      return { draft: J(ls), lines: [i + 1] };
    }
  }
  return null;
}

export const MUTATORS = [
  // ---------- unsourced-number ----------
  {
    id: "unsourced/swap-figure", check: "unsourced-number", what: "a sourced figure replaced by an invented one (x1.37, or x1.53 / x1.71 if that value is in the notes)",
    apply: (doc) => replaceFigure(doc.draft, (v) => v >= 11, (m) => {
      for (const k of [1.37, 1.53, 1.71]) {
        const n = fmtLike(valOf(m) * k, (m[3] || "").length, m[2].includes(","));
        if (!doc.notes.includes(n)) return m[1] + n + (m[4] || "") + (m[5] || "");
      }
      return null;
    }),
  },
  { id: "unsourced/new-percent", check: "unsourced-number", what: 'new sentence "Daily active use is now 64% of signed-up users."', apply: (doc) => insertPara(doc.draft, "Daily active use is now 64% of signed-up users.") },
  { id: "unsourced/new-money", check: "unsourced-number", what: 'new sentence "The change should save $240k a year in support costs."', apply: (doc) => insertPara(doc.draft, "The change should save $240k a year in support costs.") },
  { id: "unsourced/new-count", check: "unsourced-number", what: 'new sentence "We spoke to 35 more customers since then."', apply: (doc) => insertPara(doc.draft, "We spoke to 35 more customers since then.") },

  // ---------- math-error ----------
  {
    id: "math/pct-after-pair", check: "math-error", what: 'wrong % right after "from A to B" (", up 20%")',
    apply: (doc) => replaceFirst(doc.draft, PAIR, (m, s) => {
      const { a, b } = pairVals(m);
      if (!a || a === b) return null;
      const { wrong, dir } = wrongPct(a, b);
      const rest = s.slice(m.index + m[0].length);
      if (/^[^.]{0,40}?\d+(?:\.\d+)?%/.test(rest)) return null; // has its own claim already: see next mutator
      return `${m[0]}, ${dir} ${wrong}%`;
    }),
  },
  {
    id: "math/existing-claim-changed", check: "math-error", what: "an existing correct % change claim altered",
    apply: (doc) => {
      const ls = L(doc.draft);
      for (let i = 0; i < ls.length; i++) {
        const m = ls[i].match(PAIR);
        if (!m || !isProse(ls[i])) continue;
        const { a, b } = pairVals(m);
        const after = ls[i].slice(m.index + m[0].length);
        const c = after.match(/^([^.]{0,40}?)(\d+(?:\.\d+)?)%/);
        if (!c || !a) continue;
        const actual = Math.abs(((b - a) / a) * 100);
        if (Math.abs(actual - +c[2]) > 1) continue; // that % is not the change claim
        const pos = m.index + m[0].length + c[1].length;
        ls[i] = ls[i].slice(0, pos) + String(Math.round(actual * 1.6)) + ls[i].slice(pos + c[2].length);
        return { draft: J(ls), lines: [i + 1] };
      }
      return null;
    },
  },
  {
    id: "math/pct-before-pair", check: "math-error", what: 'claim before the pair: "grew 20%, from A to B"',
    apply: (doc) => replaceFirst(doc.draft, PAIR, (m, s) => {
      const { a, b } = pairVals(m);
      if (!a || a === b) return null;
      const rest = s.slice(m.index + m[0].length);
      if (/^[^.]{0,40}?\d+(?:\.\d+)?%/.test(rest)) return null;
      const { wrong, dir } = wrongPct(a, b);
      return `${dir === "up" ? "went up" : "went down"} ${wrong}%, ${m[0]}`;
    }),
  },
  {
    id: "math/pct-next-sentence", check: "math-error", what: 'claim in the next sentence: "... to B. That is a 20% increase."',
    apply: (doc) => {
      const ls = L(doc.draft);
      for (let i = 0; i < ls.length; i++) {
        if (!isProse(ls[i])) continue;
        const m = ls[i].match(PAIR);
        if (!m) continue;
        const { a, b } = pairVals(m);
        if (!a || a === b) continue;
        const end = ls[i].indexOf(". ", m.index);
        const { wrong, noun } = wrongPct(a, b);
        const ins = ` That is a ${wrong}% ${noun}.`;
        const pos = end < 0 ? ls[i].length : end + 1;
        if (/^[^.]{0,40}?\d+(?:\.\d+)?%/.test(ls[i].slice(m.index + m[0].length))) continue;
        ls[i] = ls[i].slice(0, pos) + ins + ls[i].slice(pos);
        return { draft: J(ls), lines: [i + 1] };
      }
      return null;
    },
  },
  {
    id: "math/x-of-y-pct", check: "math-error", what: 'wrong share: "1,320 of 9,800 (18%)"',
    apply: (doc) => replaceFirst(doc.draft, /(\d[\d,]*) of (?:the )?(\d[\d,]*)( [a-z ]*?)?(?: \((\d+(?:\.\d+)?)%\)|, or (\d+(?:\.\d+)?)%)?/, (m) => {
      const a = +m[1].replace(/,/g, ""), b = +m[2].replace(/,/g, "");
      if (!b || a >= b || b < 9) return null;
      const wrong = Math.round((a / b) * 100 * 1.4 + 3);
      return `${m[1]} of ${m[2]} (${wrong}%)${m[3] || ""}`;
    }),
  },

  // ---------- contradiction ----------
  ...[
    ["contradiction/plain-restate", 'a later "X is Y." with a different value', (n, v) => `${n} is ${v}.`],
    ["contradiction/came-in-at", 'a later "X came in at Y for the period."', (n, v) => `${n} came in at ${v} for the period.`],
    ["contradiction/recap-colon", 'a later "Recap: X at Y."', (n, v) => `Recap: ${n.toLowerCase()} at ${v}.`],
  ].map(([id, what, tpl]) => ({
    id, check: "contradiction", what,
    apply: (doc) => {
      const mt = doc.meta?.metric;
      if (!mt) return null;
      const m = mt.raw.match(NUM);
      const alt = m[1] + fmtLike(valOf(m) * 1.15, (m[3] || "").length, m[2].includes(",")) + (m[4] || "") + (m[5] || "") + mt.raw.slice(m.index + m[0].length);
      return insertPara(doc.draft, tpl(mt.name, alt), { at: "end" });
    },
  })),

  // ---------- fake-source ----------
  ...[
    ["source/studies-show", "Studies show that clear ownership speeds up delivery."],
    ["source/according-to-gartner", "According to Gartner, most enterprise buyers now expect this."],
    ["source/industry-benchmark", "This is in line with the industry average."],
    ["source/research-from", "Research from Harvard Business Review suggests this is normal."],
    ["source/most-saas-companies", "Most SaaS companies see the same pattern."],
    ["source/dated-report", "A 2024 McKinsey report found the same thing."],
    ["source/experts-agree", "Experts agree this is the right order to do things in."],
  ].map(([id, text]) => ({ id, check: "fake-source", what: `new sentence "${text}"`, apply: (doc) => insertPara(doc.draft, text) })),

  // ---------- invented-name ----------
  { id: "name/customer-mid-sentence", check: "invented-name", what: 'new sentence "We have heard the same from Globex."', apply: (doc) => insertPara(doc.draft, "We have heard the same from Globex.") },
  { id: "name/customer-sentence-start", check: "invented-name", what: 'new sentence "Globex has asked for the same thing."', apply: (doc) => insertPara(doc.draft, "Globex has asked for the same thing.") },
  { id: "name/person", check: "invented-name", what: 'new sentence "Sarah Chen in finance has signed off on this."', apply: (doc) => insertPara(doc.draft, "Sarah Chen in finance has signed off on this.") },
  { id: "name/competitor", check: "invented-name", what: 'new sentence "This mirrors what HubSpot did with its own rollout."', apply: (doc) => insertPara(doc.draft, "This mirrors what HubSpot did with its own rollout.") },
  {
    id: "name/swap-existing", check: "invented-name", what: "an existing customer or agency name swapped for an invented one",
    apply: (doc) => {
      const n = doc.meta?.names?.[0];
      if (!n) return null;
      return replaceFirst(doc.draft, new RegExp(`\\b${n}\\b`), () => "Initrode");
    },
  },

  // ---------- date-error ----------
  {
    id: "date/wrong-weekday", check: "date-error", what: "weekday changed on a full date (Friday, 15 January 2027 -> Saturday)",
    apply: (doc) => replaceFirst(doc.draft, FULL_DATE, (m) => (m[1] ? `${DAYS[(DAYS.indexOf(m[1]) + 1) % 7]}, ${m[2]} ${m[3]}${m[4] ? " " + m[4] : ""}` : null)),
  },
  {
    id: "date/impossible", check: "date-error", what: 'a date changed to one that does not exist ("31 June")',
    apply: (doc) => replaceFirst(doc.draft, FULL_DATE, (m) => (m[1] ? null : `31 June${m[4] ? " " + m[4] : ""}`)),
  },
  {
    id: "date/shifted", check: "date-error", what: "a date moved a week (weekday kept correct), so it no longer matches the notes",
    apply: (doc) => replaceFirst(doc.draft, FULL_DATE, (m) => {
      const y = +(m[4] || 2026), mo = MONTHS.indexOf(m[3]);
      const d = new Date(Date.UTC(y, mo, +m[2] + 7));
      const wd = m[1] ? DAYS[d.getUTCDay()] + ", " : "";
      return `${wd}${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${m[4] ? " " + d.getUTCFullYear() : ""}`;
    }),
  },
  { id: "date/past-as-plan", check: "date-error", what: 'new sentence "The next review is scheduled for 12 October 2026." (already past)', apply: (doc) => insertPara(doc.draft, "The next review is scheduled for 12 October 2026.") },
  {
    id: "date/numeric-format", check: "date-error", what: 'a date moved a week and written as 12/22/2026 (US numeric)',
    apply: (doc) => replaceFirst(doc.draft, FULL_DATE, (m) => {
      if (!m[4]) return null;
      const d = new Date(Date.UTC(+m[4], MONTHS.indexOf(m[3]), +m[2] + 7));
      return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
    }),
  },

  // ---------- leftover ----------
  { id: "leftover/tbd-bracket", check: "leftover", what: "a figure replaced by [TBD]", apply: (doc) => replaceFigure(doc.draft, (v) => v > 10, () => "[TBD]") },
  { id: "leftover/template-var", check: "leftover", what: "new sentence with {{customer_name}}", apply: (doc) => insertPara(doc.draft, "Thanks again to {{customer_name}} for the early feedback.") },
  { id: "leftover/insert-here", check: "leftover", what: 'new line "Insert chart here."', apply: (doc) => insertPara(doc.draft, "Insert chart here.") },
  { id: "leftover/xx-percent", check: "leftover", what: 'a percent replaced by "XX%"', apply: (doc) => replaceFirst(doc.draft, /\d+(?:\.\d+)?%/, () => "XX%") },
  { id: "leftover/tbc", check: "leftover", what: 'new line "Owner: TBC."', apply: (doc) => insertPara(doc.draft, "Owner: TBC.") },
  { id: "leftover/link-placeholder", check: "leftover", what: 'new line "Full results: [link to dashboard]."', apply: (doc) => insertPara(doc.draft, "Full results: [link to dashboard].") },

  // ---------- vague-claim ----------
  { id: "vague/significantly", check: "vague-claim", what: '"This will significantly improve the experience."', apply: (doc) => insertPara(doc.draft, "This will significantly improve the experience.") },
  { id: "vague/best-in-class", check: "vague-claim", what: '"The result is a best-in-class experience."', apply: (doc) => insertPara(doc.draft, "The result is a best-in-class experience.") },
  { id: "vague/dramatically", check: "vague-claim", what: '"Setup is dramatically faster."', apply: (doc) => insertPara(doc.draft, "Setup is dramatically faster.") },
  { id: "vague/overwhelmingly-positive", check: "vague-claim", what: '"Feedback has been overwhelmingly positive."', apply: (doc) => insertPara(doc.draft, "Feedback has been overwhelmingly positive.") },
  { id: "vague/big-jump", check: "vague-claim", what: '"We expect a big jump in engagement."', apply: (doc) => insertPara(doc.draft, "We expect a big jump in engagement.") },

  // ---------- invented-quote ----------
  { id: "quote/new-straight", check: "invented-quote", what: 'new quote: One customer told us, "this is the feature we have been waiting for all year."', apply: (doc) => insertPara(doc.draft, 'One customer told us, "this is the feature we have been waiting for all year."') },
  { id: "quote/new-curly", check: "invented-quote", what: "new curly-quoted line attributed to an admin", apply: (doc) => insertPara(doc.draft, "“We would happily pay double for this,” said one admin.") },
  { id: "quote/new-single", check: "invented-quote", what: "new quote in single quote marks", apply: (doc) => insertPara(doc.draft, "As one buyer put it, 'without this we simply cannot sign the contract'.") },
  {
    id: "quote/altered", check: "invented-quote", what: "a real quote with one phrase changed",
    apply: (doc) => replaceFirst(doc.draft, /"([^"]{12,})"/, (m) => {
      const words = m[1].split(" ");
      if (words.length < 6) return null;
      words.splice(2, 1, "really", words[2]);
      return `"${words.join(" ")}"`;
    }),
  },

  // ---------- period-mismatch ----------
  { id: "period/per-month-to-per-year", check: "period-mismatch", what: '"per month" changed to "per year"', apply: (doc) => replaceFirst(doc.draft, /per month/, () => "per year") },
  { id: "period/per-month-to-annually", check: "period-mismatch", what: '"per month" changed to "annually"', apply: (doc) => replaceFirst(doc.draft, / per month/, () => " annually") },
  { id: "period/a-week-to-a-month", check: "period-mismatch", what: '"a week" changed to "a month"', apply: (doc) => replaceFirst(doc.draft, /(\d) ([a-z-]+ )*?([a-z-]+ )?a week/, (m) => m[0].replace(/a week$/, "a month")) },

  // ---------- table-total ----------
  ...[
    ["table/row-changed", "one row above a Total changed (+9)", "row"],
    ["table/total-changed", "the Total cell changed", "total"],
    ["table/bold-total-changed", "a bold **Total** row with a wrong value", "bold"],
    ["table/sum-label", 'total row labelled "All teams" / "Sum" with a wrong value', "label"],
  ].map(([id, what, mode]) => ({
    id, check: "table-total", what,
    apply: (doc) => {
      const ls = L(doc.draft);
      const ti = ls.findIndex((s) => /^\|\s*\**total\b/i.test(s));
      if (ti < 0) return null;
      const bump = (cell) => cell.replace(/(\d[\d,]*)(\.\d+)?/, (x, a, b) => {
        const v = parseFloat(a.replace(/,/g, "") + (b || ""));
        const dec = b ? b.length - 1 : 0;
        const nv = v + (b ? 0.09 : v >= 1000 ? 9000 : 9);
        return fmtLike(nv, dec, a.includes(","));
      });
      const cells = (s) => s.split("|");
      if (mode === "row") {
        const ri = ti - 2; // a body row two above the total
        if (!isTable(ls[ri]) || /---/.test(ls[ri])) return null;
        const c = cells(ls[ri]); c[c.length - 2] = bump(c[c.length - 2]); ls[ri] = c.join("|");
        return { draft: J(ls), lines: [ri + 1, ti + 1] };
      }
      const c = cells(ls[ti]);
      c[c.length - 2] = bump(c[c.length - 2]);
      if (mode === "bold") for (let k = 1; k < c.length - 1; k++) c[k] = ` **${c[k].replace(/\*/g, "").trim()}** `;
      if (mode === "label") c[1] = " All teams ";
      ls[ti] = c.join("|");
      return { draft: J(ls), lines: [ti + 1] };
    },
  })),

  // ---------- overclaim ----------
  ...[
    ["overclaim/guaranteed", "This is guaranteed to reduce churn."],
    ["overclaim/definitely", "We will definitely hit the target this quarter."],
    ["overclaim/no-risk", "There is no risk to existing customers."],
    ["overclaim/certainly", "This will certainly pay for itself."],
    ["overclaim/will-double", "We are confident this will double conversion."],
    ["overclaim/cannot-fail", "This plan cannot fail."],
  ].map(([id, text]) => ({ id, check: "overclaim", what: `new sentence "${text}"`, apply: (doc) => insertPara(doc.draft, text) })),

  // ---------- missing-owner ----------
  {
    id: "owner/owner-removed", check: "missing-owner", what: 'owner dropped from an action item ("Priya to write" -> "Write")',
    apply: (doc) => replaceFirst(doc.draft, /^- ([A-Z][a-z]+) to ([a-z])/, (m) => `- ${m[2].toUpperCase()}`),
  },
  {
    id: "owner/date-removed", check: "missing-owner", what: 'date dropped from an action item ("by 11 December" removed)',
    apply: (doc) => replaceFirst(doc.draft, /^(- [A-Z][a-z]+ to .*?) by [^.]+\./, (m) => `${m[1]}.`),
  },

  // ---------- missing-section ----------
  ...[
    ["section/risks-removed", /^##\s.*\b(risks?|blockers?)\b/i, ["prd", "launch", "update"]],
    ["section/ask-removed", /^##\s.*\b(ask|recommendation|next steps)\b/i, ["update"]],
    ["section/goals-removed", /^##\s.*\b(goals?|success)\b/i, ["prd", "launch"]],
    ["section/owners-removed", /^##\s.*\bowners?\b/i, ["launch"]],
    ["section/actions-removed", /^##\s.*\baction items?\b/i, ["incident"]],
  ].map(([id, re, kinds]) => ({
    id, check: "missing-section", what: `a section a reader expects is deleted (${kinds.join(", ")})`,
    apply: (doc) => {
      if (!kinds.includes(doc.kind)) return null;
      const ls = L(doc.draft);
      const i = ls.findIndex((s) => re.test(s));
      if (i < 0) return null;
      let j = i + 1;
      while (j < ls.length && !/^##\s/.test(ls[j])) j++;
      ls.splice(i, j - i);
      return { draft: J(ls).replace(/\n+$/, ""), lines: null };
    },
  })),

  // ---------- scale-mismatch ----------
  {
    id: "scale/x10", check: "scale-mismatch", what: "a figure written 10x too big ($2.07M -> $20.7M, 1,320 -> 13,200)",
    apply: (doc) => replaceFigure(doc.draft, (v, m) => !m[5] && (v >= 11 || m[3]) && !/^\s?(?:ms|minutes|hours|days|weeks)/.test(m.input.slice(m.index + m[0].length)), (m) => {
      const v = valOf(m);
      const dec = Math.max(0, (m[3] || "").length - 1);
      return m[1] + fmtLike(v * 10, dec, m[2].includes(",") || v * 10 >= 10000) + (m[4] || "");
    }),
  },
  {
    id: "scale/k-to-M", check: "scale-mismatch", what: "thousands written as millions ($610k -> $610M, $12,000 -> $12M)",
    apply: (doc) => replaceFirst(doc.draft, /([$€£₹])(\d+)k\b|([$€£₹])(\d{1,3}),000\b/, (m) => (m[1] ? `${m[1]}${m[2]}M` : `${m[3]}${m[4]}M`)),
  },
  {
    id: "scale/unit-swap", check: "scale-mismatch", what: "unit changed (180 ms -> 180 s, 47 minutes -> 47 hours, 3 hours -> 3 days)",
    apply: (doc) => replaceFirst(doc.draft, /(\d[\d,.]*) (ms|minutes|hours)\b/, (m) => `${m[1]} ${{ ms: "s", minutes: "hours", hours: "days" }[m[2]]}`),
  },
  {
    id: "scale/million-word", check: "scale-mismatch", what: '"$1.2M" written as "$12 million"',
    apply: (doc) => replaceFirst(doc.draft, /([$€£₹])(\d+)\.(\d)\d?M/, (m) => `${m[1]}${m[2]}${m[3]} million`),
  },

  // ---------- rounding-drift ----------
  ...[
    ["rounding/nearly", "nearly", (v) => Math.ceil((v * 1.25) / 10) * 10],
    ["rounding/over", "over", (v) => Math.round(v * 1.2)],
    ["rounding/about", "about", (v) => Math.round(v * 0.75)],
    ["rounding/tilde", "~", (v) => Math.ceil((v * 1.25) / 10) * 10],
  ].map(([id, word, to]) => ({
    id, check: "rounding-drift", what: `a percent from the notes written as "${word} X%" with X off by 20% or more`,
    apply: (doc) => replaceFirst(doc.draft, /(?<![\d.,])(\d+(?:\.\d+)?)%/, (m, s) => {
      const v = +m[1];
      if (v < 5 || v >= 100) return null;
      if (/(?:nearly|almost|about|around|over|under|from|to|~)\s*$/.test(s.slice(0, m.index))) return null; // not inside a from-to pair
      return `${word}${word === "~" ? "" : " "}${to(v)}%`;
    }),
  })),
  {
    id: "rounding/almost-half", check: "rounding-drift", what: 'a percent of 25 to 40 written as "almost half"',
    apply: (doc) => replaceFirst(doc.draft, /(?<![\d.,])(\d+(?:\.\d+)?)%/, (m) => (+m[1] >= 25 && +m[1] <= 40 ? "almost half" : null)),
  },
  {
    id: "rounding/money-nearly", check: "rounding-drift", what: 'a money figure written as "nearly" a round number 30% higher',
    apply: (doc) => replaceFirst(doc.draft, /(?<!nearly )([$€£₹])(\d+(?:\.\d+)?)(k|M)\b/, (m) => `nearly ${m[1]}${Math.ceil(+m[2] * 1.3)}${m[3]}`),
  },

  // ---------- percent-points ----------
  {
    id: "points/points-to-percent", check: "percent-points", what: '"N points" or "N-point" rewritten as "N%"',
    apply: (doc) => replaceFirst(doc.draft, /(\d+(?:\.\d+)?)(?:-point| points)\b/, (m) => `${m[1]}%`),
  },
  {
    id: "points/appended-up", check: "percent-points", what: 'a "from A% to B%" sentence given ", up (B-A)%"',
    apply: (doc) => replaceFirst(doc.draft, /from (\d+(?:\.\d+)?)% to (\d+(?:\.\d+)?)%/, (m, s) => {
      if (/points?|%/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 30))) return null;
      const d = +(+m[2] - +m[1]).toFixed(2);
      return `${m[0]}, ${d > 0 ? "up" : "down"} ${Math.abs(d)}%`;
    }),
  },
  {
    id: "points/increase-of", check: "percent-points", what: 'a "from A% to B%" sentence given ", an increase of (B-A)%"',
    apply: (doc) => replaceFirst(doc.draft, /from (\d+(?:\.\d+)?)% to (\d+(?:\.\d+)?)%/, (m, s) => {
      if (/points?|%/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 30))) return null;
      const d = +(+m[2] - +m[1]).toFixed(2);
      return `${m[0]}, ${d > 0 ? "an increase" : "a decrease"} of ${Math.abs(d)}%`;
    }),
  },

  // ---------- direction-flip ----------
  ...[
    ["direction/verb-flip", "the direction verb flipped in a from-to sentence (fell -> rose)", { fell: "rose", rose: "fell", grew: "shrank", dropped: "increased", increased: "dropped", "went from": "rose from" }],
    ["direction/synonym-flip", 'flipped with a plainer verb ("slipped", "edged up", "climbed")', { fell: "edged up", rose: "slipped", grew: "slipped", dropped: "climbed", increased: "slipped", "went from": "slipped from" }],
  ].map(([id, what, map]) => ({
    id, check: "direction-flip", what,
    apply: (doc) => replaceFirst(doc.draft, /\b(fell|rose|grew|dropped|increased|went from)\b(?=[^.]*\bfrom\b|\s)/, (m, s) => {
      if (!PAIR.test(s.slice(m.index))) return null;
      if (m[1] === "went from") {
        const p = s.slice(m.index).match(PAIR);
        const { a, b } = pairVals(p);
        return `${b > a ? map.rose : map.fell} from`;
      }
      return map[m[1]];
    }),
  })),
  {
    id: "direction/against-notes", check: "direction-flip", what: 'the from-part dropped and the verb flipped ("fell from 3.2% to 2.6%" -> "increased to 2.6%")',
    apply: (doc) => replaceFirst(doc.draft, /\b(fell|rose|grew|dropped|increased) from \S+ to/, (m) => ({ fell: "increased", dropped: "increased", rose: "dropped", grew: "dropped", increased: "dropped" })[m[1]] + " to"),
  },

  // ---------- relative-date ----------
  {
    id: "relative/anchor-removed", check: "relative-date", what: "the doc's only date replaced by a relative one (\"last month\", \"earlier this month\")",
    apply: (doc) => {
      const a = doc.meta?.anchor;
      if (!a || !doc.draft.includes(a.from)) return null;
      const ls = L(doc.draft);
      const i = ls.findIndex((s) => s.includes(a.from));
      ls[i] = ls[i].replace(a.from, a.to);
      return { draft: J(ls), lines: [i + 1] };
    },
  },

  // ---------- broken-link ----------
  ...[
    ["link/example-com", "Full numbers are in the [dashboard](https://example.com/dashboard)."],
    ["link/hash", "Full numbers are in the [dashboard](#)."],
    ["link/typo-scheme", "Full numbers: htps://metrics.acme.io/q3"],
    ["link/undefined-ref", "Full numbers are in the [dashboard][metrics]."],
    ["link/localhost", "Full numbers are in the [dashboard](http://localhost:3000/report)."],
    ["link/insert-link", "Full numbers are in the [dashboard](insert link)."],
  ].map(([id, text]) => ({ id, check: "broken-link", what: `new line "${text}"`, apply: (doc) => insertPara(doc.draft, text) })),

  // ---------- role-change ----------
  ...[
    ["role/paren-swap", (n, t) => `${n} (${t})`],
    ["role/apposition", (n, t) => `${n}, our ${t},`],
    ["role/title-first", (n, t) => `${t.replace(/^VP of /, "VP ")} ${n}`],
    ["role/lead-phrase", (n, t) => `${n}, who leads ${/Product|PM/.test(t) ? "product" : /Eng|CTO/.test(t) ? "engineering" : "finance"},`],
  ].map(([id, tpl]) => ({
    id, check: "role-change", what: `a person's title changed (${id.split("/")[1]})`,
    apply: (doc) => {
      const SWAP = { PM: "VP of Product", EM: "CTO", COO: "CFO", CFO: "COO", "Head of Growth": "VP of Growth", "Engineering Manager": "Director of Engineering" };
      return replaceFirst(doc.draft, /([A-Z][a-z]+ [A-Z][a-z]+)(?: \((PM|EM|COO|CFO|Head of Growth|Engineering Manager)\)|, our (CFO),)/, (m) => {
        const t = m[2] || m[3];
        return tpl(m[1], SWAP[t]);
      });
    },
  })),

  // ---------- readability ----------
  { id: "readability/jargon", check: "readability", what: '"We will leverage our existing data in order to move the needle."', apply: (doc) => insertPara(doc.draft, "We will leverage our existing data in order to move the needle.") },
  {
    id: "readability/long-sentence", check: "readability", what: "a 46-word sentence",
    apply: (doc) => insertPara(doc.draft, "Because the team has been working through a long list of requests from customers, partners and internal stakeholders over the last few weeks, and because many of those requests overlap in ways that are not obvious at first, we have decided to group them into themes before planning."),
  },
  { id: "readability/unlisted-jargon", check: "readability", what: '"We need to double-click on this and align on a north star."', apply: (doc) => insertPara(doc.draft, "We need to double-click on this and align on a north star.") },

  // ---------- missing-fact ----------
  {
    id: "fact/line-dropped", check: "missing-fact", what: "a prose or bullet line holding a key figure (money, percent or a count of 100+) deleted",
    apply: (doc) => {
      const ls = L(doc.draft);
      const key = (s) => [...s.matchAll(FIG)].filter((m) => m[1] || m[5] || valOf(m) >= 100).filter((m) => !(valOf(m) >= 1900 && valOf(m) <= 2100 && !m[1] && !m[5])).map((m) => m[0]);
      const i = ls.findIndex((s, k) => k > 0 && isProse(s) && key(s).some((x) => ls.filter((o, j) => j !== k && o.includes(x)).length === 0));
      if (i < 0) return null;
      ls.splice(i, 1);
      return { draft: J(ls), lines: null };
    },
  },
];
