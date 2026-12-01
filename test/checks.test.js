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
  const r = run("Assumption: 20% of customers adopt it. Target: 35% by June.", { only: ["unsourced-number"] });
  assert.deepEqual(r.findings, []);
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
