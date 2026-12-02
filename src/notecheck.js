// Checks 24 and 25: claims that say the opposite of a status line in your notes, and counts that differ from them.
// Same contract as checks.js: (units, ctx) -> [{ check, severity, line, text, message }].

import { findNumbers } from "./numbers.js";

const f = (check, severity, unit, text, message) => ({ check, severity, line: unit.line, text, message });
const STOP = new Set(("the a an and or of for on in to is are was were be been being has have had this that with from into our their its it " +
  "yet still any other new initial first release mvp only will would can could should explicitly currently").split(" "));
const stem = (w) => w.toLowerCase().replace(/(?:ically|ally|ing|ed|ies|es|s|ly)$/, "");
const words = (s) => (s.toLowerCase().match(/[a-z][a-z0-9-]+/g) ?? []).filter((w) => !STOP.has(w) && w.length >= 3);
const has = (sentenceStems, key) => sentenceStems.some((w) => w === key || (key.length >= 4 && w.startsWith(key)) || (w.length >= 4 && key.startsWith(w)));
const GA = (s) => s.replace(/\bGA\b/g, "general availability");

// What the notes say is excluded, not done, or still working.
const RULES = [
  // "Azure and GCP are explicitly out of scope", "Push notifications are excluded from the MVP"
  { kind: "excluded", re: /^(?:[-*]\s*)?(?:but\s+)?(.{3,60}?)\s+(?:is|are)\s+(?:explicitly\s+|currently\s+)?(?:out of scope|excluded|not (?:in scope|included|supported))/i },
  // "No support for GitHub Copilot", "No paid advertising campaign has been approved", "No revenue impact has been quantified"
  { kind: "none", re: /\bno\s+(?:support for\s+)?(.{3,60}?)\s*(?:(?:has|have|was|were|is|are)\s+(?:been\s+)?(?:approved|agreed|calculated|quantified|conducted|forecast|confirmed|finali[sz]ed|planned|set|made|priced)|in this release|yet\b|\.|$)/i },
  // "Expansion into European markets is being evaluated, not approved", "Snowflake integration is still pending", "not yet priced", "awaiting approval"
  { kind: "open", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:is|are|has|have)\s+(?:still\s+|not\s+yet\s+|yet to be\s+)?(?:being evaluated|pending|awaiting|not (?:yet )?(?:approved|priced|finali[sz]ed|confirmed|agreed|decided))/i },
  // "Cloud resource monitoring and automated remediation continued functioning normally"
  { kind: "working", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:continued (?:functioning|working|operating)|remained (?:operational|available|up)|(?:was|were) not affected|unaffected)/i },
];
const NEGATION = /\b(?:no|not|never|without|excluded?|out of scope|outside|later|pending|awaiting|evaluat\w*|until|future|tbd|tbc|n't|instead)\b/i;
const DONE = /\b(?:approved|completed?|confirmed|agreed|live|launched|included|includ\w+|finali[sz]ed|signed|support(?:s|ed)?|will be charged|charged|priced|estimated|projected|expected|forecast)\b/i;
const DOWN = /\b(?:unavailable|down|failed|offline|outage|affected|disrupted|stopped)\b/i;

function statements(source) {
  const out = [];
  for (const raw of source.split("\n")) {
    const line = GA(raw.replace(/^\s*[-*]\s*/, ""));
    for (const clause of line.split(/(?<=[.;])\s+|;\s*/)) {
      for (const r of RULES) {
        const m = clause.match(r.re);
        if (!m) continue;
        const thing = m[1].replace(/^(?:the|our|any|all)\s+/i, "").replace(/[:,]$/, "");
        // "No additional hiring beyond these three positions" is a limit, not a ban
        if (/\b(?:beyond|other than|except|more than|outside of|apart from)\b/i.test(thing)) break;
        // "No discounts or reseller margins" is two things
        for (const part of thing.split(/\s+(?:or|and|nor)\s+|,\s*/)) {
          const keys = [...new Set(words(part).map(stem))].filter((k) => k.length >= 3);
          if (keys.length) out.push({ kind: r.kind, keys, note: raw.trim().replace(/^[-*]\s*/, ""), all: thing.includes(" and ") && r.kind === "excluded" });
        }
        break;
      }
    }
  }
  // "Azure and GCP are out of scope": both must appear, so treat them as one group as well
  return out;
}

/** 24. The draft says the opposite of what your notes say about a decision, a scope or a status. */
export function notesConflict(units, ctx) {
  if (!ctx.hasSource) return [];
  const facts = statements(ctx.source ?? "");
  if (!facts.length) return [];
  const srcNums = new Set(findNumbers(ctx.source ?? "").map((n) => n.value));
  const out = [];
  const seen = new Set();
  for (const u of units) {
    if (u.heading) continue;
    const text = GA(u.text);
    const st = words(text).map(stem);
    for (const fa of facts) {
      const hits = fa.keys.filter((k) => has(st, k)).length;
      const need = fa.keys.length >= 2 ? 2 : 1;
      if (hits < need) continue;
      let bad = false;
      if (fa.kind === "excluded") bad = !NEGATION.test(text);
      else if (fa.kind === "working") bad = DOWN.test(text) && !/\bnot\b/i.test(text);
      else {
        // "none" and "open": the draft must assert something: a done-word, or a figure the notes never give
        const newFigure = findNumbers(text).some((n) => !srcNums.has(n.value));
        bad = !NEGATION.test(text) && (DONE.test(text) || newFigure) && (need === 2 || newFigure || DONE.test(text));
        if (need === 1 && !newFigure && !/\b(?:approved|completed?|confirmed|agreed|finali[sz]ed|included)\b/i.test(text)) bad = false;
      }
      if (!bad) continue;
      const key = `${u.line}|${fa.note}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f("notes-conflict", "warning", u, u.text.slice(0, 60), `Your notes say "${fa.note.length > 110 ? fa.note.slice(0, 107) + "..." : fa.note}" This line says otherwise.`));
    }
  }
  return out;
}

/** 25. A count that differs from the notes for the same thing: "10 existing customers" when the notes say 5. */
const WORDNUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100 };
const GENERIC = new Set("day week month year hour minute min sec second time per percent point item thing one more".split(" "));
const DESCRIBERS = new Set("existing new current total active additional paying pilot beta enterprise".split(" "));
function counts(text) {
  const out = [];
  const re = /\b(\d[\d,]*(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|fifty|hundred)\s+([a-z][a-z-]+)(?:\s+([a-z][a-z-]+))?/gi;
  for (const m of text.matchAll(re)) {
    const v = /\d/.test(m[1]) ? parseFloat(m[1].replace(/,/g, "")) : WORDNUM[m[1].toLowerCase()];
    if (v == null || (v >= 1900 && v <= 2100)) continue;
    const before = text.slice(Math.max(0, m.index - 1), m.index);
    if (/[$€£₹.%:\/-]/.test(before)) continue;
    const w1 = stem(m[2]), w2 = m[3] ? stem(m[3]) : "";
    // the counted thing: skip describers ("10 existing customers" -> customer)
    const noun = DESCRIBERS.has(m[2].toLowerCase()) && w2 ? w2 : w1;
    if (!noun || STOP.has(m[2].toLowerCase()) || ["time", "per", "percent", "point", "item", "thing", "one", "more"].includes(noun)) continue;
    out.push({ v, raw: m[0], noun, desc: DESCRIBERS.has(m[2].toLowerCase()) ? m[2].toLowerCase() : "", generic: GENERIC.has(noun) });
  }
  return out;
}
export function countMismatch(units, ctx) {
  if (!ctx.hasSource) return [];
  const notes = [];
  // "11 seats each" is a per-item figure, not a total
  for (const line of (ctx.source ?? "").split("\n")) for (const c of counts(line)) if (!/\b(?:each|apiece)\b/i.test(c.raw + " " + line.slice(line.indexOf(c.raw) + c.raw.length, line.indexOf(c.raw) + c.raw.length + 8))) notes.push({ ...c, words: new Set(words(line).map(stem)), line: line.trim().replace(/^[-*]\s*/, "") });
  const out = [];
  for (const u of units) {
    if (u.heading || u.table) continue;
    const st = new Set(words(u.text).map(stem));
    for (const c of counts(u.text)) {
      const same = notes.filter((n) => n.noun === c.noun && (!c.desc || !n.desc || c.desc === n.desc));
      if (!same.length || same.some((n) => n.v === c.v)) continue;
      // exactly 10x, 100x or 1000x off is the scale check's finding, not a second one
      if (same.some((n) => [10, 100, 1000].some((k) => Math.abs(n.v * k - c.v) < 1e-9 || Math.abs(c.v * k - n.v) < 1e-9))) continue;
      // the sentences must be about the same thing: share at least one more word than the noun
      // durations ("12 months" vs "6 months") are everywhere, so they need two shared topic words
      const hit = same.find((n) => [...n.words].filter((w) => w !== c.noun && st.has(w)).length >= (c.generic ? 2 : 1));
      if (!hit) continue;
      out.push(f("count-mismatch", "warning", u, c.raw, `Your notes say "${hit.raw}" ("${hit.line.length > 90 ? hit.line.slice(0, 87) + "..." : hit.line}"), not ${c.raw}.`));
    }
  }
  return out;
}
