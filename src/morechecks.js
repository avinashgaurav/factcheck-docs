// Checks 15 to 23: scale and units, rounding drift, percent vs points, direction flips, relative dates,
// broken links, changed job titles, readability, and facts from the notes that never made it in.
// Same contract as checks.js: (units, ctx) -> [{ check, severity, line, text, message, suggest? }].
// `suggest` is { from, to }: an exact replacement the fixer can apply on that line.

import { findNumbers, isLabelled, isSupported } from "./numbers.js";
import { findDates } from "./dates.js";
import { URL_RE } from "./text.js";

const f = (check, severity, unit, text, message, suggest) => ({ check, severity, line: unit.line, text, message, ...(suggest ? { suggest } : {}) });
const STOP = new Set(("the a an and or of for on in to is are was were be we our it its this that with per each about around roughly nearly almost over under " +
  "more than less from into have has had will would could should been being they them their there these those usd eur gbp inr dollars total").split(" "));
export const topicWords = (s) => new Set((s.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => !STOP.has(w)));
const overlap = (a, b) => [...a].filter((w) => b.has(w)).length;
const close = (a, b, rel = 0.005) => Math.abs(a - b) <= Math.max(Math.abs(b) * rel, 1e-9);
const fmt = (v) => (+v.toFixed(2)).toLocaleString("en-US");

/** Numbers in the notes, each with the words around it. Cached on ctx. */
function facts(ctx) {
  if (ctx._facts) return ctx._facts;
  const out = [];
  for (const line of (ctx.source ?? ctx.sourceLower).split("\n")) {
    if (!line.trim()) continue;
    for (const n of findNumbers(line)) out.push({ ...n, line: line.trim(), words: topicWords(line) });
  }
  return (ctx._facts = out);
}

/** 15. Right digits, wrong size: 1.2M in the notes, 12M here; 200 ms in the notes, 200 s here. */
const FACTORS = [10, 100, 1000, 1e6, 1e9];
const UNIT_RE = /(\d[\d,]*(?:\.\d+)?)[\s-]?(ms|milliseconds?|secs?|seconds?|s|mins?|minutes?|hrs?|hours?|days?|weeks?|kb|mb|gb|tb)\b/gi;
const UNIT_GROUP = { ms: "ms", millisecond: "ms", milliseconds: "ms", s: "s", sec: "s", secs: "s", second: "s", seconds: "s", min: "min", mins: "min", minute: "min", minutes: "min", hr: "h", hrs: "h", hour: "h", hours: "h", day: "d", days: "d", week: "w", weeks: "w", kb: "KB", mb: "MB", gb: "GB", tb: "TB" };
const unitsIn = (t) => [...t.matchAll(UNIT_RE)].map((m) => ({ raw: m[0], value: parseFloat(m[1].replace(/,/g, "")), unit: UNIT_GROUP[m[2].toLowerCase()] }));
export function scaleMismatch(units, ctx) {
  if (!ctx.hasSource) return [];
  const out = [];
  const src = facts(ctx);
  const srcUnits = (ctx.source ?? ctx.sourceLower).split("\n").flatMap((line) => unitsIn(line).map((u) => ({ ...u, words: topicWords(line) })));
  for (const u of units) {
    if (u.heading) continue;
    const words = topicWords(u.text);
    for (const n of findNumbers(u.text)) {
      // computable figures are fine unless they are exactly 10x, 100x or 1000x a figure the notes give for the same thing
      const derivable = isSupported(n, ctx.derived);
      if (derivable && ctx.values.some((v) => close(v, n.value))) continue;
      // durations only compare with durations ("2.5 minutes" vs "25 minutes")
      const hit = src.find((s) => (n.kind === "duration" ? s.kind === "duration" : s.kind === n.kind || (!derivable && (s.kind === "count" || n.kind === "count"))) && overlap(words, s.words) > 0 &&
        (derivable ? [10, 100, 1000] : FACTORS).some((k) => close(n.value, s.value * k) || close(n.value * k, s.value)));
      if (!hit) continue;
      const k = Math.round(Math.max(n.value / hit.value, hit.value / n.value));
      out.push(f("scale-mismatch", derivable ? "warning" : "error", u, n.raw, `${n.raw} is ${hit.raw} in your notes: ${k}x ${n.value > hit.value ? "too big" : "too small"}.`, { from: n.raw, to: hit.raw }));
    }
    for (const m of unitsIn(u.text)) {
      // same number, different unit: topic words must match, unless that number appears with a unit only once in the notes
      const same = srcUnits.filter((s) => s.value === m.value && s.unit !== m.unit && sameKind(s.unit, m.unit));
      const hit = same.find((s) => overlap(words, s.words) > 0) ?? (same.length === 1 && srcUnits.filter((s) => s.value === m.value).length === 1 ? same[0] : null);
      if (hit) out.push(f("scale-mismatch", "error", u, m.raw, `${m.raw} is ${hit.raw} in your notes: the unit changed.`, { from: m.raw, to: hit.raw }));
    }
  }
  return out;
}
const sameKind = (a, b) => ["ms", "s", "min", "h", "d", "w"].includes(a) === ["ms", "s", "min", "h", "d", "w"].includes(b);

/** 16. Rounding that changes the story: 38.6% in the notes becomes "nearly 50%". */
const APPROX = /(?:\b(just under|just over|nearly|almost|close to|about|around|roughly|approximately|more than|over|above|at least|less than|under|below)\b|(~))\s*([$€£₹]?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|million|billion)\b)?\s?%?)/gi;
const FRACTIONS = { half: 50, "a third": 33.3, "one third": 33.3, "two thirds": 66.7, "a quarter": 25, "one quarter": 25, "three quarters": 75, "a fifth": 20, "a tenth": 10 };
const FRACTION = /\b(just under|just over|nearly|almost|close to|about|around|roughly|approximately|more than|over|less than|under)\s+(half|a third|one third|two thirds|a quarter|one quarter|three quarters|a fifth|a tenth)\b/gi;
const RULE = {
  "just under": (s, x) => s < x && s >= x * 0.9, nearly: (s, x) => s <= x && s >= x * 0.9, almost: (s, x) => s <= x && s >= x * 0.9, "close to": (s, x) => Math.abs(s - x) <= x * 0.1,
  about: (s, x) => Math.abs(s - x) <= x * 0.1, around: (s, x) => Math.abs(s - x) <= x * 0.1, roughly: (s, x) => Math.abs(s - x) <= x * 0.1, approximately: (s, x) => Math.abs(s - x) <= x * 0.1, "~": (s, x) => Math.abs(s - x) <= x * 0.1,
  "just over": (s, x) => s > x && s <= x * 1.1, "more than": (s, x) => s > x, over: (s, x) => s > x, above: (s, x) => s > x, "at least": (s, x) => s >= x,
  "less than": (s, x) => s < x, under: (s, x) => s < x, below: (s, x) => s < x,
};
export function roundingDrift(units, ctx) {
  if (!ctx.hasSource) return [];
  const out = [];
  const src = facts(ctx);
  for (const u of units) {
    if (u.heading || isLabelled(u.text)) continue;
    const words = topicWords(u.text);
    // "nearly half", "about a third", "over two thirds": a fraction in words is a percentage claim
    for (const m of u.text.matchAll(FRACTION)) {
      const x = FRACTIONS[m[2].toLowerCase()], word = m[1].toLowerCase();
      const cands = src.filter((s) => s.kind === "percent" && overlap(words, s.words) > 0 && s.value > 0 && s.value < 100);
      if (!cands.length) continue;
      const s = cands.sort((a, b) => Math.abs(a.value - x) - Math.abs(b.value - x))[0];
      if (RULE[word](s.value, x)) continue;
      out.push(f("rounding-drift", "warning", u, m[0].trim(), `Your notes say ${s.raw}, so "${m[0].trim()}" ${s.value < x ? "overstates" : "understates"} it.`, { from: m[0].trim(), to: s.raw }));
    }
    for (const m of u.text.matchAll(APPROX)) {
      const n = findNumbers(m[3])[0];
      if (!n || n.value === 0) continue;
      const word = (m[1] ?? m[2]).toLowerCase();
      const cands = src.filter((s) => s.kind === n.kind && overlap(words, s.words) > 0 && s.value > 0 && Math.max(s.value / n.value, n.value / s.value) < 3);
      if (!cands.length || cands.some((s) => s.value === n.value)) continue;
      const s = cands.sort((a, b) => Math.abs(Math.log(a.value / n.value)) - Math.abs(Math.log(b.value / n.value)))[0];
      if (RULE[word](s.value, n.value)) continue;
      const dir = s.value < n.value ? "overstates" : "understates";
      out.push(f("rounding-drift", "warning", u, m[0].trim(), `Your notes say ${s.raw}, so "${m[0].trim()}" ${dir} it.`, { from: m[0].trim(), to: s.raw }));
    }
  }
  return out;
}

/** 17. Percent vs percentage points: 20% to 25% is 5 points, a 25% rise. */
const FROM_TO = /(\d+(?:\.\d+)?)\s?%\s*(?:[a-z]+\s+){0,3}?(?:to|→|->)\s*(\d+(?:\.\d+)?)\s?%/gi;
const CHANGE = /(?:\b(?:up|down|rose|fell|grew|dropped|increased|decreased|improved|declined|climbed|jumped|lifted|gained|lost|by|a|an)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s?%(?!\s*(?:points?|pts?|pp)\b))|(?:(\d+(?:\.\d+)?)\s?%\s+(?:increase|rise|growth|jump|drop|decrease|decline|fall|lift|gain|improvement|uplift)\b)|(?:\b(?:increase|rise|gain|lift|jump|drop|decrease|decline|fall|improvement) of\s+(\d+(?:\.\d+)?)\s?%(?!\s*(?:points?|pts?|pp)\b))/gi;
// "rose by 4% to reach 118%, compared to 114%": the pair is 114% -> 118%, and "4% to ... 118%" is not a pair
const VS_EARLIER = /(\d+(?:\.\d+)?)\s?%[^%]{0,60}?\b(?:compared (?:to|with)|versus|vs\.?|up from|down from)\s+(\d+(?:\.\d+)?)\s?%/gi;
function pairsIn(text) {
  const out = [...text.matchAll(FROM_TO)].filter((m) => !/\bby\s*$/i.test(text.slice(Math.max(0, m.index - 4), m.index))).map((m) => ({ a: +m[1], b: +m[2] }));
  for (const m of text.matchAll(VS_EARLIER)) if (!/\bby\s*$/i.test(text.slice(Math.max(0, m.index - 4), m.index))) out.push({ a: +m[2], b: +m[1] });
  return out.filter((p) => p.a > 0);
}
export function percentPoints(units, ctx) {
  const out = [];
  const srcPairs = ctx.hasSource ? (ctx.source ?? ctx.sourceLower).split("\n").flatMap((line) => pairsIn(line).map((p) => ({ ...p, words: topicWords(line) }))) : [];
  for (const u of units) {
    if (u.heading) continue;
    const own = pairsIn(u.text);
    const words = topicWords(u.text);
    for (const m of u.text.matchAll(CHANGE)) {
      const raw = m[1] ?? m[2] ?? m[3];
      const x = +raw;
      const p = own.find((q) => close(Math.abs(q.b - q.a), x, 0.01)) ??
        (own.length ? null : srcPairs.find((q) => close(Math.abs(q.b - q.a), x, 0.01) && overlap(words, q.words) > 0));
      if (!p) continue;
      const rel = (Math.abs(p.b - p.a) / p.a) * 100;
      if (close(rel, x, 0.02)) continue; // it really is the relative change
      const pct = `${raw}%`;
      out.push(f("percent-points", "error", u, pct, `${p.a}% to ${p.b}% is ${raw} percentage points (a ${fmt(rel)}% relative change), not ${pct}.`, { from: pct, to: `${raw} points` }));
    }
  }
  return out;
}

/** 18. The notes say it went down; the draft says it went up. */
const UP = /\b(rose|risen|rises|increased|increases|grew|grown|jumped|climbed|gained|higher|edged up|ticked up|crept up|surged|soared|up(?=\s+(?:by\s+)?[$€£₹]?\d|\s+from))\b/i;
const DOWN = /\b(fell|fallen|falls|dropped|drops|declined|decreased|decreases|shrank|shrunk|lower|cut|slipped|slid|dipped|eased|edged down|ticked down|plunged|tumbled|down(?=\s+(?:by\s+)?[$€£₹]?\d|\s+from))\b/i;
function direction(text) {
  const m = text.match(/from\s+[$€£₹]?([\d,]+(?:\.\d+)?)\s*(?:k|m|%)?\s*(?:[a-z]+\s+){0,3}?to\s+[$€£₹]?([\d,]+(?:\.\d+)?)/i);
  // "from 88 to 92% ... to 71%" is a range, not a change
  if (m && /\bto\s+[$€£₹]?\d/i.test(text.slice(m.index + m[0].length, m.index + m[0].length + 80))) return null;
  if (m) {
    const a = parseFloat(m[1].replace(/,/g, "")), b = parseFloat(m[2].replace(/,/g, ""));
    if (a !== b) return { dir: b > a ? "up" : "down", fromTo: true };
  }
  const up = UP.test(text), down = DOWN.test(text);
  return up !== down ? { dir: up ? "up" : "down", fromTo: false } : null;
}
export function directionFlip(units, ctx) {
  const out = [];
  const srcLines = ctx.hasSource ? (ctx.source ?? ctx.sourceLower).split("\n").map((line) => ({ line, d: direction(line), nums: findNumbers(line).map((n) => n.value), words: topicWords(line) })).filter((s) => s.d) : [];
  for (const u of units) {
    if (u.heading) continue;
    const up = UP.exec(u.text), down = DOWN.exec(u.text);
    const word = up && !down ? up[0] : down && !up ? down[0] : null;
    if (!word) continue;
    const said = up ? "up" : "down";
    const d = direction(u.text);
    if (d?.fromTo && d.dir !== said) {
      out.push(f("direction-flip", "error", u, word, `"${word}" says ${said}, but the numbers in this sentence go ${d.dir}.`));
      continue;
    }
    const nums = findNumbers(u.text).map((n) => n.value);
    const words = topicWords(u.text);
    const hit = srcLines.find((s) => s.d.dir !== said && s.nums.some((v) => nums.includes(v)) && overlap(words, s.words) > 0);
    if (hit) out.push(f("direction-flip", "error", u, word, `"${word}" says ${said}, but your notes say it went ${hit.d.dir}.`));
  }
  return out;
}

/** 19. "Last quarter" in a doc with no date: in a month nobody will know which quarter. */
const REL = /\b(?:(?:last|this|next|previous|coming|past) (?:week|month|quarter|year|sprint)|yesterday|tomorrow|recently|lately|a few (?:days|weeks|months) ago|earlier this (?:week|month|quarter|year)|in the coming (?:days|weeks|months))\b/gi;
const ANCHOR = /\b(?:as of|dated?:|updated:?)\s|\b(?:Q[1-4]|H[12]|FY)\s*'?(?:20)?\d{2}\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+20\d{2}\b|\b20\d{2}-\d{2}\b/i;
export function relativeDates(units) {
  if (units.some((u) => findDates(u.text).length || ANCHOR.test(u.text))) return []; // the doc says when "now" is
  const out = [];
  for (const u of units) {
    if (u.heading) continue;
    for (const m of u.text.matchAll(REL)) {
      out.push(f("relative-date", "note", u, m[0], `"${m[0]}" has no anchor: the doc never says when it was written. Add a date, or say which ${/week|month|quarter|year|sprint/i.exec(m[0])?.[0] ?? "day"}.`));
    }
  }
  return out;
}

/** 20. Links that go nowhere: empty, placeholder, example domains, typos, missing reference links. */
const LOCAL = "https?:\\/\\/(?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0)\\b";
const BAD_MD = new RegExp(`\\[([^\\]]+)\\]\\(\\s*(#?|url|link|todo|tbd|(?:insert|add) (?:the |a )?link(?: here)?|link here|(?:https?:\\/\\/(?:www\\.)?(?:example\\.(?:com|org|net)|your-?(?:domain|site|company|link)\\.\\w+|domain\\.com|link\\.com|placeholder\\.\\w+)|${LOCAL})[^)]*)\\s*\\)`, "gi");
const BAD_BARE = new RegExp(`\\bhttps?:\\/\\/(?:www\\.)?(?:example\\.(?:com|org|net)|your-?(?:domain|site|company)\\.\\w+|domain\\.com|placeholder\\.\\w+)\\S*|\\b${LOCAL}\\S*`, "gi");
const TYPO = /\b(?:htps?:\/\/|https?\/\/|https?:\/(?!\/)|http:\/\/\/)\S*/gi;
export function brokenLinks(units) {
  const out = [];
  const defs = new Set(units.map((u) => u.raw.match(/^\s*\[([^\]]+)\]:\s*\S+/)?.[1].toLowerCase()).filter(Boolean));
  const seen = new Set();
  for (const u of units) {
    if (seen.has(u.line)) continue;
    seen.add(u.line);
    const raw = u.raw;
    for (const m of raw.matchAll(BAD_MD)) out.push(f("broken-link", "warning", u, m[0], `The link for "${m[1]}" goes nowhere (${m[2] || "empty"}). Add the real URL.`));
    for (const m of raw.replace(BAD_MD, " ").matchAll(BAD_BARE)) out.push(f("broken-link", "warning", u, m[0], `${m[0]} is a placeholder domain. Add the real URL.`));
    for (const m of raw.matchAll(TYPO)) out.push(f("broken-link", "warning", u, m[0], `${m[0]} is not a valid link (check the "https://").`));
    for (const m of raw.matchAll(/\[([^\]]+)\]\[([^\]]*)\]/g)) {
      const ref = (m[2] || m[1]).toLowerCase();
      if (!defs.has(ref)) out.push(f("broken-link", "warning", u, m[0], `Reference link [${m[2] || m[1]}] is never defined.`));
    }
  }
  return out;
}

/** 21. People whose job title changed between your notes and the draft. */
// "VP Product" and "Director Marcus" look alike: without "of" or a comma, only a department word can follow the title
const DEPT = "(?:Product|Engineering|Eng|Design|Sales|Marketing|Finance|Operations|Ops|Growth|Data|Security|Support|Talent|People|HR|Platform|Infrastructure|Research|Partnerships|AI|IT|Legal|Revenue|Strategy|Mobile|Billing|Enterprise|DevOps|Backend|Frontend|iOS|Android)";
const TITLE = `(?:CEO|CTO|CFO|COO|CPO|CMO|CRO|CISO|(?:SVP|EVP|VP)(?:,? of [A-Z][a-z]+|,? ${DEPT}\\b)?|Head of [A-Z][a-z]+|(?:${DEPT} )?Director(?:,? of [A-Z][a-z]+|,? ${DEPT}\\b)?|(?:Senior |Staff |Principal |Lead )?(?:PM|EM|Product Manager|Engineering Manager|Program Manager|Engineer|Designer|Analyst|Architect|Researcher|SRE|Scientist|Developer)|(?:Eng|Engineering|Tech|Design|SRE|QA|Data|Product|Growth|Sales|Support|Security|Mobile|iOS|Android|Backend|Frontend|DevOps|Billing|Enterprise) Lead|Staff PM|Lead PM|Co-?founder|Founder|Intern|(?:[A-Z][a-z]+ ){0,3}(?:Associate|Specialist|Coordinator|Executive|Officer|Consultant|Strategist|Assistant|Administrator|Representative|Recruiter|Accountant|Manager|Writer|Editor|Advocate))`;
const NAME = "([A-Z][a-z]+(?: [A-Z][a-z]+)?)";
const NOT_NAME = new Set("The Our Their Your Its This That Every Each Any Some New Former Acting Interim And Or With Ask Tell".split(" "));
const ROLE_RES = [
  new RegExp(`${NAME}\\s*\\((?:our |the )?(${TITLE})\\b[^)]*\\)`, "g"),
  new RegExp(`${NAME},\\s*(?:our |the |a )?(${TITLE})\\b`, "g"),
  new RegExp(`${NAME} (?:is|was|as) (?:our |the |a )?(${TITLE})\\b`, "g"),
  new RegExp(`\\b(${TITLE}) ${NAME}\\b`, "g"),
  // a role label in notes: "PM: Samira Haddad | Design: Chloe Park"
  new RegExp(`(?:^|[|,;]\\s*|\\s{2,})(PM|EM|Design|Eng|Engineering|Tech Lead|Eng Lead|Data|QA|PMM|SRE)\\s*:\\s*${NAME}\\b`, "gm"),
];
function rolesIn(text) {
  const out = [];
  ROLE_RES.forEach((re, i) => {
    for (const m of text.matchAll(re)) {
      const [name, title] = i >= 3 ? [m[2], m[1]] : [m[1], m[2]];
      if (NOT_NAME.has(name.split(" ")[0]) || new RegExp(`^${TITLE}$`).test(name)) continue;
      out.push({ name, title, span: m[0] });
    }
  });
  return out;
}
const normTitle = (t) => t.toLowerCase().replace(/^design$/, "designer").replace(/^(?:eng|engineering)$/, "engineer").replace(/^pmm$/, "product marketing manager").replace(/^(\w+) director$/, "director $1").replace(/\beng\b/, "engineering").replace(/,? of /g, " ").replace(/,/g, "").replace(/product manager/, "pm").replace(/engineering manager/, "em").replace(/co-?founder/, "cofounder");
export function roleChanges(units, ctx) {
  if (!ctx.hasSource) return [];
  const known = new Map();
  for (const r of rolesIn(ctx.source ?? "")) known.set(r.name.split(" ")[0].toLowerCase(), r);
  if (!known.size) return [];
  const out = [];
  for (const u of units) {
    for (const r of rolesIn(u.text)) {
      const k = known.get(r.name.split(" ")[0].toLowerCase());
      // "Account Executive" and "Executive" are the same title, one shortened
      const a = k && normTitle(k.title), b = normTitle(r.title);
      if (k && a !== b && !a.endsWith(" " + b) && !b.endsWith(" " + a)) {
        // a bare label ("Design: Chloe") reads as a job title once spelled out
        const t = { Design: "Designer", Eng: "Engineer", Engineering: "Engineer", Data: "Data Analyst", PMM: "Product Marketing Manager" }[k.title] ?? k.title;
        out.push(f("role-change", "error", u, r.span, `${r.name} is ${/^[AEIOU]/.test(t) ? "an" : "a"} ${t} in your notes, not ${r.title}.`, { from: r.span, to: r.span.replace(r.title, t) }));
      }
    }
  }
  return out;
}

/** 22. Hard to read: jargon, very long sentences, and a high reading grade. */
const JARGON = [
  [/\butili[sz](e|es|ed|ing)\b/gi, (m) => ({ e: "use", es: "uses", ed: "used", ing: "using" })[m[1].toLowerCase()]],
  [/\bleverag(e|es|ed|ing)(?=\s+(?:our|the|this|these|its|their|a|an|existing|AI|data|[a-z]+'s)\b)/gi, (m) => ({ e: "use", es: "uses", ed: "used", ing: "using" })[m[1].toLowerCase()]],
  [/\bin order to\b/gi, () => "to"], [/\bdue to the fact that\b/gi, () => "because"], [/\bat this point in time\b/gi, () => "now"],
  [/\bcircle back\b/gi, () => "follow up"], [/\bdouble[- ]click (?:on|into)\b/gi, () => "look closer at"], [/\bnorth star\b/gi, () => "main goal"], [/\balign on\b/gi, () => "agree on"], [/\btouch base\b/gi, () => "check in"], [/\btake (?:this|it) offline\b/gi, () => "discuss it separately"], [/\bunlock (?:value|growth)\b/gi, () => "create value"], [/\blow[- ]hanging fruit\b/gi, () => "quick wins"], [/\bmove the needle\b/gi, () => "make a real difference"],
  [/\boperationali[sz]e\b/gi, () => "put into practice"], [/\bactionable insights\b/gi, () => "findings"], [/\bgoing forward\b/gi, () => "from now on"],
  [/\bvalue[- ]add\b/gi, () => "benefit"], [/\bideate\b/gi, () => "brainstorm"],
  [/\b(synerg(?:y|ies)|paradigm shift|holistic|best[- ]of[- ]breed|boil the ocean|thought leadership)\b/gi, () => null],
];
const matchCase = (src, rep) => (src[0] === src[0].toUpperCase() ? rep[0].toUpperCase() + rep.slice(1) : rep);
function syllables(w) {
  w = w.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const s = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, s?.length ?? 1);
}
export function readability(units) {
  const out = [];
  let words = 0, sentences = 0, syl = 0;
  for (const u of units) {
    if (u.heading || u.table) continue;
    const ws = u.text.replace(URL_RE, " ").match(/[A-Za-z][A-Za-z'-]*/g) ?? [];
    if (/^\s*(?:[-*+]|\d+[.)])\s/.test(u.raw) && ws.length < 12) continue; // short bullets are not prose
    if (ws.length >= 3) { words += ws.length; sentences++; syl += ws.reduce((s, w) => s + syllables(w), 0); }
    if (ws.length > 40 && out.filter((x) => /words\. Split/.test(x.message)).length < 3) out.push(f("readability", "note", u, u.text.slice(0, 50), `This sentence is ${ws.length} words. Split it in two.`));
    for (const [re, rep] of JARGON) {
      for (const m of u.text.matchAll(re)) {
        const to = rep(m);
        out.push(f("readability", "note", u, m[0], to ? `"${m[0]}" is jargon. Say "${to}".` : `"${m[0]}" is jargon. Say what you mean in plain words.`, to ? { from: m[0], to: matchCase(m[0], to) } : undefined));
      }
    }
  }
  if (sentences >= 5) {
    const grade = 0.39 * (words / sentences) + 11.8 * (syl / words) - 15.59;
    if (grade > 14) {
      const first = units.find((u) => !u.heading) ?? units[0];
      out.push(f("readability", "note", first, "reading grade", `The whole doc reads at grade ${Math.round(grade)}. Aim for 10 or under for busy readers: shorter sentences, plainer words.`));
    }
  }
  return out;
}

/** 23. Key figures in your notes that never made it into the draft. */
export function missingFacts(units, ctx) {
  if (!ctx.hasSource || !units.length) return [];
  const draftVals = units.flatMap((u) => findNumbers(u.text).map((n) => n.value));
  const covered = (v) => draftVals.some((d) => close(d, v, 0.01) || close(d, v * 100, 0.01) || close(d * 100, v, 0.01) ||
    [1e3, 1e6, 1e9].some((k) => close(d * k, v, 0.01))); // a column headed "($M)" or "(000s)" holds the figure without its scale
  const seen = new Set();
  const missing = [];
  for (const s of facts(ctx)) {
    const key = s.kind !== "count" || s.value >= 100;
    if (!key || s.kind === "duration" || seen.has(s.value) || covered(s.value)) continue;
    seen.add(s.value);
    missing.push(s);
  }
  const at = units.find((u) => /^\s*#\s/.test(u.raw)) ?? units[0];
  const out = missing.slice(0, 5).map((s) => f("missing-fact", "note", at, s.raw, `Your notes say "${s.line.length > 90 ? s.line.slice(0, 87) + "..." : s.line}", but the draft never uses ${s.raw}. Left out on purpose?`));
  if (missing.length > 5) out.push(f("missing-fact", "note", at, `+${missing.length - 5}`, `${missing.length - 5} more figures from your notes are not in the draft.`));
  return out;
}
