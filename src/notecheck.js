// Checks 24 and 25: claims that say the opposite of a status line in your notes, and counts that differ from them.
// Same contract as checks.js: (units, ctx) -> [{ check, severity, line, text, message }].

import { findNumbers } from "./numbers.js";

const f = (check, severity, unit, text, message) => ({ check, severity, line: unit.line, text, message });
const STOP = new Set(("the a an and or of for on in to is are was were be been being has have had this that with from into our their its it " +
  "yet still any other new initial first release mvp only will would can could should explicitly currently").split(" "));
const stem = (w) => w.toLowerCase().replace(/(?:ically|ally|ing|ed|ies|es|s|ly)$/, "");
const words = (s) => (s.toLowerCase().match(/[a-z][a-z0-9-]+/g) ?? []).filter((w) => !STOP.has(w) && w.length >= 3);
const has = (sentenceStems, key) => sentenceStems.some((w) => w === key || (key.length >= 4 && w.startsWith(key)) || (w.length >= 4 && key.startsWith(w)) || (w.length >= 6 && key.length >= 6 && w.slice(0, 5) === key.slice(0, 5) && Math.min(w.length, key.length) <= 7));
const GA = (s) => s.replace(/\bGA\b/g, "general availability");

// What the notes say is excluded, not done, or still working.
const RULES = [
  // "Azure and GCP are explicitly out of scope", "Push notifications are excluded from the MVP"
  { kind: "excluded", re: /^(?:[-*]\s*)?(?:but\s+)?(.{3,60}?)\s+(?:is|are)\s+(?:explicitly\s+|currently\s+)?(?:out of scope|excluded|not (?:in scope|included|supported))/i },
  // "Nobody has connected a cloud account yet", "No customers have upgraded": nobody did it, so "every" or "all" is wrong
  // additive: the "none" rule below still reads the same clause
  { kind: "nobody", additive: true, re: /\b(?:nobody|no one|no (?:customers?|users?|teams?|accounts?|sign-?ups?|one)|none of (?:the |our )?[a-z-]+)\s+(?:has|have|had)\s+(?:yet\s+|so far\s+)?([a-z]+ed(?:\s+(?!(?:yet|so far)\b).{3,40}?)?)(?:\s+(?:yet|so far))?\s*(?:[.,;]|$)/i },
  // "Cloud accounts connected: 0": only a label that names something done, so "Blockers: 0" stays a clean status
  { kind: "nobody", additive: true, re: /^(?:[-*]\s*)?([A-Za-z][A-Za-z -]{0,40}?\b[a-z]{3,}ed\b[A-Za-z -]{0,20}?):\s*(?:0|zero|none)(?![\d.,:])/i },
  // "Reddit ads stopped on 3 Dec", "The pilot was paused": the draft must not say it is still going
  { kind: "stopped", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:(?:was|were|is|are|has been|have been)\s+)?(?:stopped|paused|ended|cancell?ed|discontinued|shut down|turned off|switched off|halted|wound down)\b(?!\s+[a-z]+ing\b)/i },
  // "No support for GitHub Copilot", "No paid advertising campaign has been approved", "No revenue impact has been quantified"
  { kind: "none", re: /\bno\s+(?:support for\s+)?(.{3,60}?)\s*(?:(?:has|have|was|were|is|are)\s+(?:been\s+)?(?:approved|agreed|calculated|quantified|conducted|forecast|confirmed|finali[sz]ed|planned|set|made|priced|announced|committed|decided|selected|chosen|scheduled|provided|established|specified|recorded|given|deployed|signed)|in this release|yet\b|\.|$)/i },
  // "Expansion into European markets is being evaluated, not approved", "Snowflake integration is still pending", "not yet priced", "awaiting approval"
  { kind: "open", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:is|are|has|have)\s+(?:still\s+|not\s+yet\s+|yet to be\s+)?(?:being evaluated|pending|awaiting|not (?:yet )?(?:approved|priced|finali[sz]ed|confirmed|agreed|decided|selected|committed|deployed|announced|signed off))/i },
  // "The team discussed, but did not approve, a 14-day trial"
  { kind: "open", re: /\b(?:did not|didn't|was not|were not|has not|have not)\s+(?:been\s+)?(?:approve[ds]?|agree(?:d)? to|adopt(?:ed)?|commit(?:ted)? to|sign(?:ed)? off on)\s*,?\s*(?:an?\s+|the\s+)?(.{3,40}?)\s*(?:[.,;]|$)/i },
  // "review pilot results before approving expansion", "pilot is subject to compliance sign-off"
  { kind: "precondition", re: /\b(?:before|prior to)\s+(?:approving|approval of|signing off(?: on)?|committing to|final)\s+(.{3,40}?)\s*(?:approval\s*)?(?:[.,;]|$)/i },
  { kind: "precondition", re: /\bsubject to\s+(.{3,40}?)\s*(?:[.,;]|$)/i },
  // "Kubernetes experience is preferred but not mandatory"
  { kind: "optional", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:is|are)\s+(?:preferred|optional|nice[- ]to[- ]have|a plus|desirable|not (?:mandatory|required|a requirement))\b/i },
  // "Cloud resource monitoring and automated remediation continued functioning normally"
  { kind: "working", re: /^(?:[-*]\s*)?(.{3,60}?)\s+(?:continued (?:functioning|working|operating)|remained (?:operational|available|up)|(?:was|were) not affected|unaffected)/i },
];
const NEGATION = /\b(?:no|none|neither|nor|not|never|without|still being|being (?:confirmed|evaluated|reviewed|investigated|decided)|excluded?|out of scope|outside|later|pending|awaiting|evaluat\w*|until|future|tbd|tbc|n't|instead)\b/i;
const DONE = /\b(?:approved|completed|(?:is|are|be) complete|confirmed|agreed|live|launched|included|includ\w+|finali[sz]ed|signed|support(?:s|ed)?|will be charged|charged|priced|estimated|projected|expected|forecast|selected|committed|planned for|scheduled for|announced|will (?:receive|get|be (?:offered|given|available))|immediately)\b/i;
const STRONG = /\b(?:approved?|completed|(?:is|are|be) complete|confirmed|agreed|finali[sz]ed|included|selected|committed|immediately|planned for|scheduled for|announced|will (?:receive|get|be (?:offered|given|available)))\b/i;
// a precondition holds until the draft says it is met: only real negation or a still-waiting word clears the line
const WAITING = /\b(?:no|not|never|without|pending|awaiting|until|subject to|once|after|requires?|needs?|wants?|before approv\w*)\b/i;
const MUST = /\b(?:must|mandatory|required|requires?|essential|need(?:s)? to have)\b/i;
const OPTIONAL = /\b(?:preferred|optional|nice[- ]to[- ]have|a plus|desirable|bonus|not (?:mandatory|required))\b/i;
const GENERIC_SKILL = new Set(["experience", "experienc", "skill", "knowledge", "familiarity", "background", "exposure"]);
// a running cost, total or rate is not the thing still running
const RUNNING = /\b(?:still (?:running|live|active|on|going|open)|(?:is|are) still (?:running|live|active)|(?:is|are) (?:live|active)|(?:is|are) running(?!\s+(?:at|costs?|totals?|rates?|over|under|behind|ahead|late|low|high)\b)|continu(?:e|es|ing) to run|remains? (?:live|active|on))\b/i;
const ALL = /\b(?:every|all|each|everyone|everybody)\b(?!-)|\b100%/i;
// "We resolved all blockers" agrees with "Blockers: 0"
const RESOLVED = /\b(?:resolved|fixed|cleared|closed|answered|mitigated|addressed|removed|handled|cancell?ed|dropped)\b/i;
const DOWN = /\b(?:unavailable|down|failed|offline|outage|affected|disrupted|stopped)\b/i;

// bare small whole numbers ("5 additional", "2 days"), which findNumbers treats as structure; dates and list markers excluded
function smallNums(text) {
  const out = [];
  for (const m of text.matchAll(/(?<![\w.,:/-])(\d{1,2})(?![\w.,:%/]|\.\d)(?!\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/gi)) {
    if (/(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*$/i.test(text.slice(Math.max(0, m.index - 10), m.index))) continue;
    if (/^\s*$/.test(text.slice(0, m.index)) && /^[.)]/.test(text.slice(m.index + m[0].length))) continue;
    out.push(+m[1]);
  }
  return out;
}

function statements(source) {
  const out = [];
  for (const raw of source.split("\n")) {
    const line = GA(raw.replace(/^\s*[-*]\s*/, ""));
    for (const clause of line.split(/(?<=[.;])\s+|;\s*|,?\s+but\s+(?!not\b)|,\s*while\s+/)) {
      for (const r of RULES) {
        const m = clause.match(r.re);
        if (!m) continue;
        const thing = m[1].replace(/^(?:the|our|any|all)\s+/i, "").replace(/[:,]$/, "");
        // "No additional hiring beyond these three positions" is a limit, not a ban
        if (/\b(?:beyond|other than|except|more than|outside of|apart from)\b/i.test(thing)) break;
        // "No discounts or reseller margins" is two things
        for (const part of thing.split(/\s+(?:or|and|nor)\s+|,\s*/)) {
          const keys = [...new Set(words(part).map(stem))].filter((k) => k.length >= 3 && !(r.kind === "optional" && GENERIC_SKILL.has(k)) && !(r.kind === "precondition" && /^(?:approv|final|sign-off|chang|availab|term|condition)/.test(k)));
          if (keys.length) out.push({ kind: r.kind, keys, note: raw.trim().replace(/^[-*]\s*/, ""), all: thing.includes(" and ") && r.kind === "excluded" });
        }
        if (!r.additive) break;
      }
    }
  }
  // "Azure and GCP are out of scope": both must appear, so treat them as one group as well
  return out;
}

// "Phase 1 ended" says nothing about Phase 2, nor "Q3 campaign paused" about Q4: a number, version or period tag
// on the subject in the notes must also be in the draft
const STOP_VERB = /\s+(?:(?:was|were|is|are|has been|have been)\s+)?(?:stopped|paused|ended|cancell?ed|discontinued|shut down|turned off|switched off|halted|wound down)\b/i;
const TAG = /\b(?:[A-Z]{1,2}\d{1,4}|v?\d+(?:\.\d+)*|(?:phase|stage|sprint|wave|round|step|cohort)\s+(?:one|two|three|four|five|six|[ivx]{1,4}))\b/gi;
function sameQualifier(note, text) {
  const m = note.replace(/^[-*]\s*/, "").match(STOP_VERB);
  if (!m) return true;
  const tags = note.replace(/^[-*]\s*/, "").slice(0, m.index).match(TAG) ?? [];
  return tags.every((t) => new RegExp(`\\b${t.replace(/\./g, "\\.").replace(/\s+/g, "\\s+")}\\b`, "i").test(text));
}

/** 24. The draft says the opposite of what your notes say about a decision, a scope or a status. */
export function notesConflict(units, ctx) {
  if (!ctx.hasSource) return [];
  const extra = [...workMode(units, ctx.source ?? ""), ...moneyRole(units, ctx.source ?? "")];
  const facts = statements(ctx.source ?? "");
  if (!facts.length) return extra;
  const srcNums = new Set([...findNumbers(ctx.source ?? "").map((n) => n.value), ...smallNums(ctx.source ?? "")]);
  const out = [];
  const seen = new Set();
  let lead = ""; // the line a list hangs from: "Mandatory skills:" above its bullets
  for (const u of units) {
    const bullet = /^\s*(?:[-*+]|\d+[.)])\s/.test(u.raw ?? "");
    if (u.heading) { lead = u.text; continue; }
    if (!bullet && !u.table) lead = u.text;
    const text = GA(u.text);
    const st = words(text).map(stem);
    for (const fa of facts) {
      const hits = fa.keys.filter((k) => has(st, k)).length;
      const need = fa.keys.length >= 2 ? 2 : 1;
      if (hits < need) continue;
      let bad = false;
      if (fa.kind === "excluded") bad = !NEGATION.test(text);
      else if (fa.kind === "working") bad = DOWN.test(text) && !/\bnot\b/i.test(text);
      else if (fa.kind === "stopped") bad = RUNNING.test(text) && !/\b(?:not|no longer|n't|stopped|paused|ended)\b/i.test(text) && sameQualifier(fa.note, text);
      else if (fa.kind === "nobody") bad = ALL.test(text) && !NEGATION.test(text) && !RESOLVED.test(text);
      else if (fa.kind === "precondition") bad = !WAITING.test(text) && STRONG.test(text);
      else if (fa.kind === "optional") bad = !OPTIONAL.test(text) && (MUST.test(text) || (bullet && MUST.test(lead)));
      else {
        // "none" and "open": the draft must assert something: a done-word, or a figure the notes never give
        // small counts too: "acquire 5 additional customers" asserts a target the notes never set
        const newFigure = [...findNumbers(text).map((n) => n.value), ...smallNums(text)].some((v) => !srcNums.has(v));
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
  return [...out, ...extra.filter((x) => !out.some((y) => y.line === x.line))];
}

// Where people work: the notes say hybrid, the draft says fully remote.
const MODES = [
  // only whole-company phrases: hybrid teams still say "engineers may work remotely on Fridays"
  ["remote", /\b(?:fully remote|remote[- ]first|100% remote|all remote|remote (?:roles?|positions?) across|(?:roles?|positions?) (?:are|will be) remote)\b/i],
  ["hybrid", /\bhybrid\b/i],
  ["on-site", /\b(?:on-?site|in[- ]office|in the office|office[- ]based|fully in[- ]person)\b/i],
];
const noteLine = (source, re) => source.split("\n").find((l) => re.test(l))?.trim().replace(/^[-*]\s*/, "") ?? "";
function workMode(units, source) {
  const inNotes = MODES.filter(([, re]) => re.test(source));
  if (inNotes.length !== 1) return [];
  const [mode, re] = inNotes[0];
  const out = [];
  for (const u of units) {
    if (u.heading || re.test(u.text)) continue;
    const other = MODES.find(([m, r]) => m !== mode && r.test(u.text));
    if (other) out.push(f("notes-conflict", "warning", u, u.text.match(other[1])[0], `Your notes say ${mode} ("${noteLine(source, re).slice(0, 100)}"), not ${other[0]}.`));
  }
  return out;
}

// The same sum called a cost in the notes and a saving or revenue in the draft, or the other way round.
const COST = /\b(?:costs?|spend(?:ing)?|spent|expenses?|burn|fees?|bill)\b/i;
const GAIN = /\b(?:savings?|saved|saves|revenue|income|profit|gains?|earn\w*|upside)\b/i;
function moneyRole(units, source) {
  const notes = source.split("\n").flatMap((line) => findNumbers(line).filter((n) => n.kind === "money").map((n) => ({ n, line })));
  if (!notes.length) return [];
  const out = [];
  for (const u of units) {
    if (u.heading) continue;
    for (const n of findNumbers(u.text)) {
      if (n.kind !== "money") continue;
      const win = u.text.slice(Math.max(0, n.start - 50), n.end + 50);
      const dc = COST.test(win), dg = GAIN.test(win);
      if (dc === dg) continue;
      const same = notes.filter((m) => Math.abs(m.n.value - n.value) <= Math.abs(n.value) * 0.005);
      if (!same.length) continue;
      const nc = same.some((m) => COST.test(m.line)), ng = same.some((m) => GAIN.test(m.line));
      if (nc === ng || nc === dc) continue;
      out.push(f("notes-conflict", "warning", u, n.raw, `Your notes give ${n.raw} as ${nc ? "a cost" : "a saving or revenue"} ("${same[0].line.trim().replace(/^[-*]\s*/, "").slice(0, 100)}"), not ${nc ? "a saving or revenue" : "a cost"}.`));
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
    // the counted thing ends at the noun: "15 sign-ups this week" is shown as "15 sign-ups"
    const raw = DESCRIBERS.has(m[2].toLowerCase()) && m[3] ? m[0] : m[0].match(/^\S+\s+[a-z][a-z-]+/i)[0]; // a slice of the line, spacing kept, so highlight and Fix still find it
    out.push({ v, raw, noun, desc: DESCRIBERS.has(m[2].toLowerCase()) ? m[2].toLowerCase() : "", generic: GENERIC.has(noun) });
  }
  return out;
}
const LIMITED = /\b(?:only|initial|first|pilot|limited to|not (?:the )?(?:entire|whole|all|full))\b/i;
// "Sign-ups this week: 12": a label then its count; every word of the label can be the counted thing
function labelCounts(line) {
  const m = line.match(/^\s*(?:[-*]\s*)?([A-Za-z][A-Za-z -]{2,40}?):\s*(\d[\d,]*)(?![\d,:%\/-]|\.\d|\s*(?:%|percent|am\b|pm\b|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|min|sec|hour|hr|day|week|month|year|yr|[$€£₹kmb]\b))/i);
  if (!m) return [];
  const v = parseFloat(m[2].replace(/,/g, ""));
  if (v >= 1900 && v <= 2100) return [];
  return words(m[1]).filter((w) => !GENERIC.has(stem(w))).map((w) => ({ v, raw: `${m[1].trim()}: ${m[2]}`, noun: stem(w), desc: "", generic: false, fromLabel: true }));
}
export function countMismatch(units, ctx) {
  if (!ctx.hasSource) return [];
  const notes = [];
  // "11 seats each" is a per-item figure, not a total
  for (const line of (ctx.source ?? "").split("\n")) for (const c of counts(line)) if (!/\b(?:each|apiece)\b/i.test(c.raw + " " + line.slice(line.indexOf(c.raw) + c.raw.length, line.indexOf(c.raw) + c.raw.length + 8))) notes.push({ ...c, words: new Set(words(line).map(stem)), line: line.trim().replace(/^[-*]\s*/, "") });
  // labelled counts fill in only for things the notes never count in a sentence, so they can't mask a real mismatch
  const counted = new Set(notes.map((n) => n.noun));
  for (const line of (ctx.source ?? "").split("\n")) for (const c of labelCounts(line)) if (!counted.has(c.noun)) notes.push({ ...c, words: new Set(words(line).map(stem)), line: line.trim().replace(/^[-*]\s*/, "") });
  const out = [];
  for (const u of units) {
    if (u.heading || u.table) continue;
    const st = new Set(words(u.text).map(stem));
    // "Initial rollout: all supplier categories" when the notes say the rollout covers 2 of them
    for (const m of u.text.matchAll(/\b(?:all|every|the entire|the whole|the full)\s+(?:the\s+|of the\s+)?([a-z][a-z-]+)(?:\s+([a-z][a-z-]+))?/gi)) {
      const nouns = [stem(m[1]), m[2] ? stem(m[2]) : ""].filter(Boolean);
      const hit = notes.find((n) => nouns.includes(n.noun) && LIMITED.test(n.line) && [...n.words].filter((w) => !nouns.includes(w) && w !== n.noun && st.has(w)).length >= 1);
      if (!hit || findNumbers(u.text).some((x) => x.value === hit.v) || new RegExp(`\\b${hit.v}\\b`).test(u.text)) continue;
      out.push(f("count-mismatch", "warning", u, m[0], `Your notes limit this to ${hit.raw} ("${hit.line.length > 90 ? hit.line.slice(0, 87) + "..." : hit.line}"), not ${m[0]}.`));
    }
    for (const c of counts(u.text)) {
      const same = notes.filter((n) => n.noun === c.noun && (!c.desc || !n.desc || c.desc === n.desc));
      if (!same.length || same.some((n) => n.v === c.v)) continue;
      // exactly 10x, 100x or 1000x off is the scale check's finding, not a second one
      if (same.some((n) => [10, 100, 1000].some((k) => Math.abs(n.v * k - c.v) < 1e-9 || Math.abs(c.v * k - n.v) < 1e-9))) continue;
      // the sentences must be about the same thing: share at least one more word than the noun
      // durations ("12 months" vs "6 months") are everywhere, so they need two shared topic words
      const hit = same.find((n) => [...n.words].filter((w) => w !== c.noun && st.has(w)).length >= (c.generic ? 2 : 1));
      if (!hit) continue;
      // quote the whole note line only when it adds something beyond the count itself
      const ctxLine = hit.line.replace(/[.\s]+$/, "") === hit.raw ? "" : ` ("${hit.line.length > 90 ? hit.line.slice(0, 87) + "..." : hit.line}")`;
      out.push(f("count-mismatch", hit.fromLabel ? "warning" : "error", u, c.raw, `Your notes say "${hit.raw}"${ctxLine}, not ${c.raw}.`));
    }
  }
  return out;
}
