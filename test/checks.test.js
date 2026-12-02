import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { factcheck } from "../src/index.js";

const source = readFileSync(new URL("./fixtures/source.md", import.meta.url), "utf8");
const draft = readFileSync(new URL("./fixtures/draft.md", import.meta.url), "utf8");
const run = (doc, opts = {}) => factcheck(doc, { source, today: "2026-01-10", ...opts });
const has = (r, check, text) => r.findings.some((x) => x.check === check && (!text || x.text.includes(text)));

test("fixture: catches each planted problem", () => {
  const r = run(draft);
  assert.ok(has(r, "unsourced-number", "68%"));
  assert.ok(has(r, "fake-source", "Studies show"));
  assert.ok(has(r, "invented-name", "Globex"));
  assert.ok(has(r, "math-error", "42,000"));
  assert.ok(has(r, "math-error", "300 of 1,200"));
  assert.ok(has(r, "date-error", "31 April"));
  assert.ok(has(r, "contradiction"));
  assert.ok(has(r, "leftover", "[link]"));
  assert.ok(has(r, "vague-claim", "significantly"));
  assert.ok(r.score < 50);
});

test("numbers from the input, or computed from it, pass", () => {
  const r = run("The bill rose from 42,000 USD to 51,000 USD, up 9,000 USD (21.4%). 4 customers asked.", { only: ["unsourced-number", "math-error"] });
  assert.deepEqual(r.findings, []);
});

test("labelled figures pass", () => {
  const r = run("Assumption: 20% of customers adopt it. Estimate: 35% by June.", { only: ["unsourced-number"] });
  assert.deepEqual(r.findings, []);
  // a target is a commitment: one the notes never set is a warning, not an error
  const t = run("Target: 35% by June.", { only: ["unsourced-number"] }).findings;
  assert.deepEqual(t.map((x) => [x.text, x.severity]), [["35%", "warning"]]);
});

test("multi-step maths in the doc is followed", () => {
  const src = "Week 1: 3,000 accounts, 1,500 projects. Week 2: 3,050 accounts, 1,050 projects.";
  const doc = "Week 1 activation was 50.0% and week 2 was 34.4%, down 15.6 points. At 50%, week 2 would have 1,525 projects, so 475 are missing.";
  const r = factcheck(doc, { source: src, only: ["unsourced-number"] });
  assert.deepEqual(r.findings.map((x) => x.text), []);
});

test("structure numbers are not claims", () => {
  const r = run("## 3. Plan\n\n1. Ship it\n\nKR 1.1: improve activation. Due L-14. Q3 planning, v2.1 release.", { only: ["unsourced-number"] });
  assert.deepEqual(r.findings, []);
});

test("wrong weekday and impossible dates", () => {
  const r = run("Launch on Tuesday, 15 May 2026. Review on 30 February.", { only: ["date-error"] });
  assert.ok(r.findings.some((x) => /Friday/.test(x.message)));
  assert.ok(r.findings.some((x) => /does not exist/.test(x.message)));
});

test("past date written as a plan", () => {
  const r = factcheck("We will launch on 3 March 2025.", { today: "2026-01-10", only: ["date-error"] });
  assert.ok(r.findings.some((x) => /past/.test(x.message)));
});

test("math: a + b = c", () => {
  const r = run("Total: 120 + 80 = 210.", { only: ["math-error"] });
  assert.equal(r.findings.length, 1);
});

test("norm stated as fact is flagged", () => {
  const r = run("Enterprise deals usually take 90 days to close.", { only: ["fake-source"] });
  assert.ok(has(r, "fake-source", "usually"));
});

test("without a source, source checks are skipped", () => {
  const r = factcheck("Revenue grew 300% thanks to Globex.", {});
  assert.equal(r.sourceChecks, false);
  assert.ok(!has(r, "unsourced-number"));
  assert.ok(!has(r, "invented-name"));
});

test("code blocks and URLs are ignored", () => {
  const r = run("```\nretry 99 times\n```\nSee `limit=500`. Docs: https://example.com/v2/123.", { only: ["unsourced-number"] });
  assert.deepEqual(r.findings, []);
});

test("invented quote: quote marks around words nobody said", () => {
  const r = factcheck('Sana said "our CFO hates the export more than anything".', { source: "Sana said: the export takes too long.", only: ["invented-quote"] });
  assert.equal(r.findings.length, 1);
  const ok = factcheck('Sana said "the export takes too long".', { source: "Sana said: the export takes too long.", only: ["invented-quote"] });
  assert.equal(ok.findings.length, 0);
});

test("period mismatch: per month in notes, per year in the draft", () => {
  const r = factcheck("We spend 12,000 USD per year on this.", { source: "Spend is 12,000 USD per month.", only: ["period-mismatch"] });
  assert.equal(r.findings.length, 1);
  assert.match(r.findings[0].message, /per month in your notes/);
});

test("table total that doesn't match its rows", () => {
  const doc = "| Region | Cost |\n|---|---|\n| EU | 1,200 |\n| US | 2,300 |\n| Total | 3,600 |";
  const r = factcheck(doc, { only: ["table-total"] });
  assert.equal(r.findings.length, 1);
  assert.match(r.findings[0].message, /3,500/);
  const ok = factcheck(doc.replace("3,600", "3,500"), { only: ["table-total"] });
  assert.equal(ok.findings.length, 0);
});

test("certainty words are flagged", () => {
  const r = factcheck("This will definitely cut churn and is risk-free.", { only: ["overclaim"] });
  assert.equal(r.findings.length, 2);
});

test("action items need an owner and a date", () => {
  const doc = "## Next steps\n- Build the button\n- Raj to ship by Friday\n- @lee owns docs, due 3 March 2027";
  const r = factcheck(doc, { only: ["missing-owner"] });
  assert.deepEqual(r.findings.map((x) => x.line), [2]);
});

test("a PRD with no risks or goals section", () => {
  const r = factcheck("# PRD: Export\n## Problem\nIt is slow.\n## Scope\nCSV only.", { only: ["missing-section"] });
  assert.deepEqual(r.findings.map((x) => x.message.match(/section on (.*)\./)[1]), ["goals or success metrics", "risks"]);
});

test("scorecard rolls findings into six dimensions", () => {
  const r = run(draft);
  assert.deepEqual(r.dimensions.map((d) => d.key), ["accuracy", "maths", "sources", "dates", "completeness", "clarity"]);
  assert.ok(r.dimensions.find((d) => d.key === "maths").score < 100);
});

test("fixDraft corrects maths, weekdays, periods and totals, and labels the rest", async () => {
  const { fixAll } = await import("../src/index.js");
  const src = "Bill went from 42,000 USD to 51,000 USD. Spend is 12,000 USD per month. Launch 15 May 2027.";
  const doc = "Studies show 68% of teams agree.\nThe bill went from 42,000 USD to 51,000 USD, a 30% increase.\nWe spend 12,000 USD per year.\nLaunch on Friday, 15 May 2027.\nThis is guaranteed to work.\n\n| A | B |\n|---|---|\n| x | 1,200 |\n| y | 2,300 |\n| Total | 3,600 |";
  const { text } = fixAll(doc, (t) => factcheck(t, { source: src, today: "2026-12-01" }).findings, 3, { source: src });
  assert.match(text, /^68% \(estimate\) of teams agree\./m);
  assert.doesNotMatch(text, /21\.4% \(estimate\)/);
  assert.match(text, /a 21\.4% increase/);
  assert.match(text, /12,000 USD per month/);
  assert.match(text, /Saturday, 15 May 2027/);
  assert.match(text, /expected to work/);
  assert.match(text, /\| Total \| 3,500 \|/);
  const again = factcheck(text, { source: src, today: "2026-12-01" });
  assert.equal(again.counts.error, 0);
});

test("adversarial: inch marks, unrelated periods, named sources, unsourced dates", async () => {
  const { fixAll } = await import("../src/index.js");
  // inch marks are not quotes
  assert.equal(factcheck('Use a 5" pipe and a 6" pipe for the main line here.', { source: "pipes", only: ["invented-quote"] }).findings.length, 0);
  // same number, different topic: not a period mismatch
  assert.equal(factcheck("We drink 20 coffees a day.", { source: "Hosting is 20 USD per month.", only: ["period-mismatch"] }).findings.length, 0);
  // named source is reported but not deleted by the fixer
  const doc = "According to Gartner 68% of teams agree.";
  const fx = fixAll(doc, (t) => factcheck(t, { source: "teams" }).findings, 3, { source: "teams" });
  assert.match(fx.text, /According to Gartner/);
  // weekday is only corrected when the date is in the notes
  const d2 = "Launch on Friday, 15 May 2027.";
  const notIn = fixAll(d2, (t) => factcheck(t, { source: "launch soon", today: "2026-12-01" }).findings, 3, { source: "launch soon" });
  assert.match(notIn.text, /Friday/);
  const isIn = fixAll(d2, (t) => factcheck(t, { source: "launch 15 May 2027", today: "2026-12-01" }).findings, 3, { source: "launch 15 May 2027" });
  assert.match(isIn.text, /Saturday/);
  // "certainly not" is left alone
  assert.equal(factcheck("This is certainly not ready.", { only: ["overclaim"] }).findings.length, 0);
  // escaped pipes in tables
  assert.equal(factcheck("| A \\| B | Cost |\n|---|---|\n| x | 1 |\n| Total | 1 |", { only: ["table-total"] }).findings.length, 0);
});
