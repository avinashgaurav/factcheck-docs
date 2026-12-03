// Regression tests for the false positives and missed phrasings found by the planted-error benchmark (bench/).
import { test } from "node:test";
import assert from "node:assert/strict";
import { factcheck, fixAll } from "../src/index.js";

const only = (check, doc, source, extra = {}) => factcheck(doc, { source, today: "2026-12-02", only: [check], ...extra }).findings;

test("math-error: a % in a later clause is not the change claim", () => {
  const src = "First response time: 6.5 hours -> 4 hours. CSAT: 91%.";
  assert.equal(only("math-error", "Median first response time fell from 6.5 hours to 4 hours, and CSAT was 91% against a 90% target.", src).length, 0);
  assert.equal(only("math-error", "Revenue grew from $1.84M to $2.07M, up 20% on Q2.").length, 1);
  assert.equal(only("math-error", "Signups went from 42,000 to 51,000 (+30%).").length, 1);
});

test("contradiction: a rollout schedule is not one metric with two values", () => {
  assert.equal(only("contradiction", "- 7 January: 10% of workspaces.\n- 11 January: 50% of workspaces.").length, 0);
  assert.equal(only("contradiction", "Gross margin is 74%.\n\nGross margin is 85%.").length, 1);
});

test("fake-source: 'on average' after a figure from your notes is your statistic", () => {
  const src = "Affects 312 accounts; average 11 seats each.";
  assert.equal(only("fake-source", "This affects 312 accounts with 11 seats each on average, or about 3,432 seats.", src).length, 0);
  assert.equal(only("fake-source", "Teams on average see a 20% lift.", src).length, 1);
});

test("fake-source: named and dated studies in plain phrasings", () => {
  const src = "Interviews with 18 ops managers.";
  assert.equal(only("fake-source", "Research from Harvard Business Review suggests this is normal.", src).length, 1);
  assert.equal(only("fake-source", "A 2024 McKinsey report found the same thing.", src).length, 1);
  assert.equal(only("fake-source", "Most SaaS companies see the same pattern.", src).length, 1);
  assert.equal(only("fake-source", "Research from our own interviews shows export matters.", src).length, 0);
});

test("date-error: a campaign that ran is not a future plan", () => {
  const src = "Campaign ran 20 October to 3 November 2026.";
  assert.equal(only("date-error", "The campaign ran from 20 October to 3 November 2026, run by Pixelworks.", src).length, 0);
  assert.equal(only("date-error", "The next review is scheduled for 12 October 2026.", "Review in October.").some((x) => /past/.test(x.message)), true);
});

test("overclaim: a rollout to 100% is not a promise; 'will certainly' and 'cannot fail' are", () => {
  assert.equal(only("overclaim", "Ship the one-page checkout to 100% of users.").length, 0);
  assert.equal(only("overclaim", "This will certainly pay for itself.").length, 1);
  assert.equal(only("overclaim", "This plan cannot fail.").length, 1);
  const { text } = fixAll("This will certainly pay for itself.", (t) => factcheck(t, { only: ["overclaim"] }).findings);
  assert.equal(text, "This should pay for itself.");
});

test("leftover: TBC, XX% and [link to ...]", () => {
  assert.equal(only("leftover", "Owner: TBC.").length, 1);
  assert.equal(only("leftover", "Activation is XX% this month.").length, 1);
  assert.equal(only("leftover", "Full results: [link to dashboard].").length, 1);
  assert.equal(only("leftover", "The XXL plan and Tbc Ltd are fine.").length, 0);
});

test("table-total: bold totals and a 'Sum' row are checked", () => {
  const t = (label, total) => `| Region | Revenue ($M) |\n| --- | --- |\n| North America | 1.12 |\n| Europe | 0.64 |\n| ${label} | ${total} |`;
  assert.equal(only("table-total", t("**Total**", "**2.16**")).length, 1);
  assert.equal(only("table-total", t("**Total**", "**1.76**")).length, 0);
  assert.equal(only("table-total", t("Sum", "2.16")).length, 1);
});

test("table-total fix: keeps the cell's currency and bold, and leaves a total that is in your notes", () => {
  const doc = "| Item | Cost |\n| --- | --- |\n| Ads | $12,000 |\n| Webinar | $3,500 |\n| **Total** | **$15,000** |";
  const { text } = fixAll(doc, (t) => factcheck(t, { only: ["table-total"] }).findings);
  assert.match(text, /\| \*\*\$15,500\*\* \|$/);
  const src = "Ads $12,000, webinar $3,500, total $15,500.";
  const wrongRow = "| Item | Cost |\n| --- | --- |\n| Ads | $21,000 |\n| Webinar | $3,500 |\n| Total | $15,500 |";
  const fixed = fixAll(wrongRow, (t) => factcheck(t, { source: src, only: ["table-total"] }).findings, 3, { source: src }).text;
  assert.match(fixed, /\| Total \| \$15,500 \|$/);
});

test("rounding-drift: '~50%' is read like 'about 50%'", () => {
  const src = "Activation rate: 38.6% this month.";
  assert.equal(only("rounding-drift", "Activation is ~50% now.", src).length, 1);
  assert.equal(only("rounding-drift", "Activation is ~40% now.", src).length, 0);
});

test("broken-link: localhost and 'insert link'", () => {
  assert.equal(only("broken-link", "See the [dashboard](http://localhost:3000/report).").length, 1);
  assert.equal(only("broken-link", "See the [dashboard](insert link).").length, 1);
  assert.equal(only("broken-link", "Local dev runs at http://127.0.0.1:8080/app.").length, 1);
  assert.equal(only("broken-link", "See the [dashboard](https://metrics.acme.io/q3).").length, 0);
});

test("period-mismatch: hyphenated words between the figure and the period", () => {
  const src = "Support gets about 60 password-reset tickets a week.";
  assert.equal(only("period-mismatch", "Support handles about 60 password-reset tickets a month.", src).length, 1);
  assert.equal(only("period-mismatch", "Support handles about 60 password-reset tickets a week.", src).length, 0);
});

test("missing-fact: a table column in $M covers $1.12M", () => {
  const src = "Region revenue: North America $1.12M, Europe $0.64M.";
  assert.equal(only("missing-fact", "# Update\n\n| Region | Revenue ($M) |\n| --- | --- |\n| North America | 1.12 |\n| Europe | 0.64 |", src).length, 0);
  assert.equal(only("missing-fact", "# Update\n\nNorth America did well.", src).length, 2);
});

test("missing-owner: an Owners section needs owners, not dates", () => {
  const doc = "## Owners\n\n- Tom Okafor (PM) owns the launch.\n- Jun Park owns the announcement.\n- The webinar.";
  const r = only("missing-owner", doc);
  assert.equal(r.length, 1);
  assert.match(r[0].text, /webinar/);
  assert.equal(only("missing-owner", "## Next steps\n\n- Priya (PM) to write the spec.").length, 1); // still needs a date
});

test("unsourced-number: an invented figure is not 'derived' from a day of the month", () => {
  const src = "14 enterprise deals are blocked on SSO. Beta with Acme by 5 January. Marco: 6 weeks with 3 engineers.";
  assert.equal(only("unsourced-number", "We now have 19 enterprise deals blocked on SSO.", src).length, 1); // was 14 + "5 January"
  assert.equal(only("unsourced-number", "We now have 20 enterprise deals blocked.", src).length, 0); // 14 + 6 is still allowed
  assert.equal(only("unsourced-number", "11 of 18 (61%) asked for export.", "- 11 of 18 asked for export.").length, 0);
  assert.equal(only("unsourced-number", "Cut time-to-report from 3 days to 1 day, a 67% drop.", "Cut time-to-report from 3 days to 1 day.").length, 0);
});

test("unsourced-number: a count at the start of a line is a figure, not a section number", () => {
  assert.equal(only("unsourced-number", "19 enterprise deals are blocked.", "14 enterprise deals are blocked.").length, 1);
  assert.equal(only("unsourced-number", "3.2 Scope", "Scope notes.").length, 0);
  assert.equal(only("unsourced-number", "**12** Pricing", "Pricing notes.").length, 0);
});

test("unsourced-number: figures worked out from a labelled target are not invented", () => {
  const src = "Today 34% of new workspaces invite a teammate in their first week.";
  const doc = "KR1.1 target (45%) is an assumption to validate. It's an 11-point gain, or about 32% relative.";
  assert.equal(only("unsourced-number", doc, src).length, 0);
  assert.ok(only("unsourced-number", "Going from 34% to 45% is an 11-point lift.", src).some((x) => x.text === "45%")); // 45% itself, unlabelled
});

test("unsourced-number: KR numbers in a list are labels, not figures", () => {
  const src = "CSAT is 82% today.";
  assert.equal(only("unsourced-number", "Unmeasurable today: KR1.1–1.4, KR2.2 and KR3.2 have no baseline.", src).length, 0);
  assert.equal(only("unsourced-number", "No baseline yet for KR 1.1, 1.2, 1.3, 2.2, 2.3, 3.2 and 3.3.", src).length, 0);
});

// Misses reported by a tester on a short weekly update (3 Dec 2026)
test("count-mismatch: a labelled count in the notes ('Sign-ups this week: 12')", () => {
  const src = "Sign-ups this week: 12.\nSupport: 15-min Loom training shared with the team.";
  assert.equal(only("count-mismatch", "We got 15 sign-ups this week.", src).length, 1);
  assert.equal(only("count-mismatch", "We got 12 sign-ups this week.", src).length, 0);
  assert.equal(only("count-mismatch", "Support got 15 new tickets this week.", src).length, 0);
});

test("role-change: titles outside the fixed list ('Marketing Associate')", () => {
  const src = "Sam (Marketing Associate) owns the Reddit campaign.";
  assert.equal(only("role-change", "Sam (Head of Growth) owns the Reddit campaign.", src).length, 1);
  assert.equal(only("role-change", "Sam (Marketing Associate) owns the Reddit campaign.", src).length, 0);
});

test("period-mismatch: a few words between the figure and the period", () => {
  const src = "Expected savings: 5% of cloud spend per month.";
  assert.equal(only("period-mismatch", "Customers can expect to save 5% of cloud spend per year.", src).length, 1);
  assert.equal(only("period-mismatch", "Customers can expect to save 5% of cloud spend per month.", src).length, 0);
});

test("notes-conflict: stopped in the notes, still running in the draft", () => {
  const src = "Reddit ads stopped on 3 Dec.";
  assert.equal(only("notes-conflict", "Reddit ads are still running.", src).length, 1);
  assert.equal(only("notes-conflict", "Reddit ads stopped on 3 Dec.", src).length, 0);
  assert.equal(only("notes-conflict", "Reddit ads are no longer running.", src).length, 0);
});

test("notes-conflict: nobody or 0 in the notes, every or all in the draft", () => {
  const src = "Cloud accounts connected: 0. Nobody has connected a cloud account yet.";
  assert.equal(only("notes-conflict", "Every sign-up connected a cloud account.", src).length, 1);
  assert.equal(only("notes-conflict", "No sign-up has connected a cloud account yet.", src).length, 0);
});

test("notes-conflict: clean statuses and other phases are not contradictions", () => {
  assert.equal(only("notes-conflict", "We resolved all blockers.", "Blockers: 0").length, 0);
  assert.equal(only("notes-conflict", "The all-hands covered risks.", "Risks: None").length, 0);
  assert.equal(only("notes-conflict", "Phase 2 is running on schedule.", "Phase 1 ended on 30 Nov.").length, 0);
  assert.equal(only("notes-conflict", "Phase 1 is still running.", "Phase 1 ended on 30 Nov.").length, 1);
  assert.equal(only("notes-conflict", "Running costs for the trial program are $5k.", "Trial program ended on 1 Dec.").length, 0);
  assert.equal(only("notes-conflict", "Cloud spend is running at $40k a month.", "Cloud spend stopped growing in November.").length, 0);
  assert.equal(only("notes-conflict", "Q4 campaign is live.", "Q3 campaign paused.").length, 0);
  assert.equal(only("notes-conflict", "Reddit ads are still running at $50 a day.", "Reddit ads paused on 3 Dec.").length, 1);
  // the "none" rule still applies alongside "nobody"
  assert.equal(only("notes-conflict", "Three customers agreed to pricing.", "No customers have agreed to pricing.").length, 1);
});

test("role-change: a shortened title is the same title", () => {
  assert.equal(only("role-change", "Priya (Executive) leads.", "Priya (Account Executive) leads.").length, 0);
  assert.equal(only("role-change", "Priya (Account Manager) leads.", "Priya (Product Manager) leads.").length, 1);
});

test("count-mismatch: the message names the count and the thing, nothing after it", () => {
  const [x] = only("count-mismatch", "We got 15 sign-ups this week.", "Sign-ups this week: 12.");
  assert.equal(x.message, 'Your notes say "Sign-ups this week: 12", not 15 sign-ups.');
  const [y] = only("count-mismatch", "We have 10 existing customers today.", "We have 5 existing customers in the pilot.");
  assert.match(y.message, /not 10 existing customers\.$/);
  // the flagged text is a slice of the draft, so highlight and Fix can find it
  const draft = "We got 15  sign-ups this week.";
  const [z] = only("count-mismatch", draft, "Sign-ups this week: 12.");
  assert.ok(draft.includes(z.text));
  // a note line that is just the count is not quoted twice
  const [w] = only("count-mismatch", "We got 15 sign-ups this week.", "12 sign-ups");
  assert.equal(w.message, 'Your notes say "12 sign-ups", not 15 sign-ups.');
});
