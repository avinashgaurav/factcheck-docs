// Checks 9 to 14: quotes, periods, table totals, certainty, owners, and missing sections.
// Same contract as checks.js: (units, ctx) -> [{ check, severity, line, text, message }].

import { findNumbers } from "./numbers.js";
import { findDates } from "./dates.js";

const f = (check, severity, unit, text, message) => ({ check, severity, line: unit.line, text, message });
const norm = (s) => s.toLowerCase().replace(/[“”"'‘’]/g, "").replace(/[^a-z0-9%$., ]+/g, " ").replace(/\s+/g, " ").trim();

/** 9. Quoted words that nobody in your notes said. */
const QUOTE = /(?<![\w\d])[“"]([^“”"\n]{12,280})[”"](?!\w)|(?<=^|[\s(:])[‘']([^‘’'\n]{12,280})[’'](?=[\s.,;:!?)]|$)/g;
export function inventedQuotes(units, ctx) {
  if (!ctx.hasSource) return [];
  const src = norm(ctx.sourceLower);
  const out = [];
  for (const u of units) {
    for (const m of u.text.matchAll(QUOTE)) {
      const q = (m[1] ?? m[2]).trim();
      if (q.split(/\s+/).length < 4) continue;
      if (src.includes(norm(q))) {
        // right words, wrong person: "As Jordan noted, '...'" when the notes have Hannah saying it
        const srcLine = (ctx.source ?? "").split("\n").find((l) => norm(l).includes(norm(q)));
        const speaker = srcLine && /^\s*[-*]?\s*([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?(?:\s*\([^)]*\))?\s*:/.exec(srcLine)?.[1];
        const said = /\b(?:as\s+)?([A-Z][a-z]+)(?:\s+[A-Z][a-z]+)?\s+(?:noted|said|says|added|explained|mentioned|put it|told)/.exec(u.text)?.[1];
        if (speaker && said && speaker !== said && ctx.sourceLower.includes(said.toLowerCase())) {
          out.push(f("invented-quote", "error", u, m[0], `In your notes ${speaker} said this, not ${said}.`));
        }
        continue;
      }
      out.push(f("invented-quote", "error", u, m[0], `This quote isn't in your notes. Quote what was actually said, or paraphrase without quote marks.`));
    }
  }
  return out;
}

/** 10. A figure given per month in your notes but per year here (or the other way round). */
const PERIOD = [
  ["day", /^\s*(?:\/(?:user|seat|member|account|workspace|org)s?)?(?:[\w-]+\s+){0,4}?(?:per day|a day|\/day|daily|each day)\b/i],
  ["week", /^\s*(?:\/(?:user|seat|member|account|workspace|org)s?)?(?:[\w-]+\s+){0,4}?(?:per week|a week|\/wk|\/week|weekly|each week)\b/i],
  ["month", /^\s*(?:\/(?:user|seat|member|account|workspace|org)s?)?(?:[\w-]+\s+){0,4}?(?:per month|a month|\/mo|\/month|monthly|each month|MRR)\b/i],
  ["quarter", /^\s*(?:\/(?:user|seat|member|account|workspace|org)s?)?(?:[\w-]+\s+){0,4}?(?:per quarter|a quarter|quarterly|each quarter)\b/i],
  ["year", /^\s*(?:\/(?:user|seat|member|account|workspace|org)s?)?(?:[\w-]+\s+){0,4}?(?:per year|a year|\/yr|\/year|annually|annual|yearly|each year|ARR)\b/i],
];
const STOP = new Set("the a an and or of for on in to is are was were be we our it its this that with per each about around roughly usd eur gbp inr dollars".split(" "));
const topic = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g)?.filter((w) => !STOP.has(w)) ?? []);
function periodsIn(text) {
  const out = [];
  for (const n of findNumbers(text)) {
    if (n.kind === "duration") continue;
    const after = text.slice(n.end, n.end + 40);
    const hit = PERIOD.find(([, re]) => re.test(after));
    if (hit) { out.push({ ...n, period: hit[0], words: topic(text) }); continue; }
    // or a period word earlier in the same clause, with no other figure in between
    const before = text.slice(Math.max(0, n.start - 80), n.start);
    const adj = [...before.matchAll(/\b(daily|weekly|monthly|quarterly|annual|annually|yearly)\b/gi)].pop();
    if (adj && !/\d/.test(before.slice(adj.index)) && !/[.;]/.test(before.slice(adj.index))) {
      const p = { daily: "day", weekly: "week", monthly: "month", quarterly: "quarter", annual: "year", annually: "year", yearly: "year" }[adj[1].toLowerCase()];
      out.push({ ...n, period: p, words: topic(text) });
    }
  }
  return out;
}
export function periodMismatch(units, ctx) {
  if (!ctx.hasSource) return [];
  const seen = []; // { value, period, words } from the source
  for (const line of ctx.sourceLower.split("\n")) seen.push(...periodsIn(line));
  const out = [];
  for (const u of units) {
    for (const n of periodsIn(u.text.toLowerCase())) {
      // same value, different period, and the sentences share a topic word ("infra", "licence", "hosting")
      const hit = seen.find((s) => s.value === n.value && s.period !== n.period && [...n.words].some((w) => s.words.has(w)));
      const p = hit?.period;
      if (p) {
        out.push(f("period-mismatch", "error", u, n.raw, `${n.raw} is per ${p} in your notes, but per ${n.period} here.`));
      }
    }
  }
  return out;
}

/** 11. Table totals that don't match the rows above them. */
const cellNum = (c) => {
  const m = c.replace(/[$€£₹,\s*_]/g, "").match(/^\(?(-?\d+(?:\.\d+)?)\)?(%|k|m)?$/i);
  if (!m) return null;
  let v = parseFloat(m[1]);
  if (/^k$/i.test(m[2] || "")) v *= 1e3;
  if (/^m$/i.test(m[2] || "")) v *= 1e6;
  return { v, d: (m[1].split(".")[1] || "").length };
};
export function tableTotals(units) {
  const out = [];
  const tables = [];
  let cur = null, lastLine = -2;
  for (const u of units) {
    if (!u.table) { cur = null; continue; }
    if (!cur || u.line !== lastLine + 1 && u.line !== lastLine + 2) { cur = []; tables.push(cur); }
    cur.push(u); lastLine = u.line;
  }
  for (const t of tables) {
    const rows = t.map((u) => ({ u, cells: u.text.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()) }));
    if (rows.length < 3) continue;
    const body = rows.slice(1);
    const ti = body.findIndex((r) => /^[*_]*\s*(?:(?:grand\s+)?total|sum|all \w+|overall|combined)\b/i.test(r.cells[0] || ""));
    if (ti < 1) continue;
    const above = body.slice(0, ti), total = body[ti];
    for (let c = 1; c < total.cells.length; c++) {
      const tv = cellNum(total.cells[c]);
      if (!tv) continue;
      const vals = above.map((r) => cellNum(r.cells[c] || ""));
      if (vals.some((x) => !x) || !vals.length) continue;
      const sum = vals.reduce((s, x) => s + x.v, 0);
      const dec = Math.max(tv.d, ...vals.map((x) => x.d));
      const tol = Math.max(0.5 * 10 ** -dec * vals.length, Math.abs(tv.v) * 0.001);
      if (Math.abs(sum - tv.v) > tol) {
        const header = rows[0].cells[c] || `column ${c + 1}`;
        const shown = sum.toLocaleString("en-US", { maximumFractionDigits: dec });
        out.push(f("table-total", "error", total.u, total.cells[c], `"${header}" rows add up to ${shown}, but the total says ${total.cells[c]}.`));
      }
    }
  }
  return out;
}

/** 12. Things stated as certain that no plan can promise. */
const CERTAIN = /\b(guarantee[sd]?|guaranteeing|will not change|won't change|cannot change|will never (?:change|fail|happen)|eliminat(?:e|es|ing) (?:the )?(?:possibility|chance) of|definitely|undoubtedly|will certainly|certainly will|cannot fail|can't fail|can not fail|proven to|zero risk|zero (?:\w+ ){0,2}(?:risk|downtime|outages?|errors?|defects?|bugs?|churn)|ensur(?:e|es|ing) (?:zero|no) (?:downtime|outages?|errors?|risk)|eliminat(?:e|es|ing) (?:the |all )?risks?|risk[- ]free|no risk|will (?:double|triple|eliminate|fix all)|100% (?:sure|certain|guaranteed|accurate|of (?:customers|users|teams)))\b/gi;
export function overclaims(units) {
  const out = [];
  for (const u of units) {
    if (u.heading) continue;
    for (const m of u.text.matchAll(CERTAIN)) {
      // "ship to 100% of users", "Phase 3 | 100% of users" are rollouts, not promises
      if (/^100%/.test(m[0]) && (/\bto\s*$/i.test(u.text.slice(0, m.index)) || u.table || /\b(?:phase|roll(?:ing)?[- ]?out|ramp|traffic|release|launch|availability|GA)\b/i.test(u.text))) continue;
      out.push(f("overclaim", "warning", u, m[0], `"${m[0]}" states a forecast as a certainty. Soften it, or show the evidence.`));
    }
  }
  return out;
}

/** 13. Action items with no owner and no date. */
const ACTION_HEAD = /^\s*#{1,6}\s*(?:\d+[.)]\s*)?(?:[^#\n]*?(?:&|\band\b|\/|,)\s*)?(next steps?|action items?|actions|(?:corrective|preventive|preventative|remediation|follow-up) actions?|to-?dos?|follow[- ]?ups?|owners?)\b/i;
const HAS_OWNER = /@\w+|\bowner\s*:|\b(?:dri|assignee)\b|\((?:[A-Z][a-z]+)\)|(?:^|[-*]\s+|:\s*)(?!(?:We|They|It|This|That|The|Our|Team|Everyone)\b)[A-Z][a-z]+(?:\s[A-Z][a-z]+)?(?:\s*\([^)]{1,40}\))?\s*(?:to|will|owns|:|-|–)\s|^[A-Z][a-z]+\s+(?:[a-z]+s|is|has)\s/;
const HAS_WHEN = /\bby\s+\w+|\b(?:eod|eow|eom|eoq|today|tomorrow|this week|next week|asap)\b|\bQ[1-4]\b|\b(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b/i;
export function missingOwners(units) {
  const out = [];
  let inActions = false;
  let ownersOnly = false; // an "Owners" section says who owns what; it is not a list of dated tasks
  let lastLine = 0;
  for (const u of units) {
    if (u.line === lastLine) continue; // one finding per line
    if (/^\s*#{1,6}\s/.test(u.raw)) { inActions = ACTION_HEAD.test(u.raw); ownersOnly = /^\s*#{1,6}\s*owners?\s*$/i.test(u.raw); continue; }
    if (!inActions) continue;
    if (!/^\s*(?:[-*+]|\d+[.)])\s+/.test(u.raw)) continue;
    lastLine = u.line;
    const item = u.raw.replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s*)?/i, "");
    const owner = HAS_OWNER.test(item) || HAS_OWNER.test(u.raw);
    const when = HAS_WHEN.test(item) || findDates(item).length > 0;
    if (!owner || (!when && !ownersOnly)) {
      const what = !owner && !when ? "owner or date" : !owner ? "owner" : "date";
      out.push(f("missing-owner", "note", u, item.slice(0, 60), `This action item has no ${what}. Say who does it and by when.`));
    }
  }
  return out;
}

/** 14. Sections a reader expects for this kind of document. */
const DOC_TYPES = [
  { type: "PRD", match: /\b(prd|product requirements?|requirements doc)\b/i, need: [["the problem", /problem|why|background|context/i], ["goals or success metrics", /goal|objective|success|metric|kpi/i], ["scope or non-goals", /scope|non-?goals?|requirement|out of scope/i], ["risks", /risk|open question|concern|dependenc/i]] },
  { type: "launch plan", match: /\blaunch\b/i, need: [["the launch date or timeline", /date|timeline|schedule|when|milestone/i], ["owners", /owner|team|dri|who|raci/i], ["risks or rollback", /risk|rollback|roll back|contingenc/i], ["how you'll measure it", /metric|success|kpi|measure/i]] },
  { type: "update", match: /\b(update|status|weekly|monthly|report)\b/i, need: [["a summary", /summary|tl;?dr|highlights?|overview/i], ["risks or blockers", /risk|blocker|issue|concern/i], ["asks or next steps", /ask|decision|next|need/i]] },
];
export function missingSections(units) {
  const headings = units.filter((u) => u.heading);
  if (!headings.length) return [];
  const title = headings.find((h) => /^\s*#\s/.test(h.raw)) ?? headings[0];
  const dt = DOC_TYPES.find((d) => d.match.test(title.text));
  if (!dt) return [];
  const rest = headings.filter((h) => h !== title).map((h) => h.text).join(" \n ");
  const out = [];
  for (const [label, re] of dt.need) {
    if (!re.test(rest)) out.push(f("missing-section", "note", title, title.text.replace(/^#+\s*/, ""), `This looks like ${/^[aeiou]/i.test(dt.type) ? "an" : "a"} ${dt.type} but has no section on ${label}.`));
  }
  return out;
}
