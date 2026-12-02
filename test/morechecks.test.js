import { test } from "node:test";
import assert from "node:assert/strict";
import { factcheck, fixAll } from "../src/index.js";

const only = (check, doc, source, extra = {}) => factcheck(doc, { source, today: "2026-12-01", only: [check], ...extra }).findings;

test("scale mismatch: 10x off, and units changed", () => {
  assert.equal(only("scale-mismatch", "Revenue hit 12M USD in Q3 2026.", "Q3 revenue was 1.2M USD.").length, 1);
  assert.equal(only("scale-mismatch", "Page load is 200 s at p95.", "p95 page load is 200 ms.").length, 1);
  assert.equal(only("scale-mismatch", "Revenue hit 1.2M USD.", "Q3 revenue was 1.2M USD.").length, 0);
  assert.equal(only("scale-mismatch", "We hired 120 engineers.", "Revenue was 12 million.").length, 0); // different topic
});

test("rounding drift: 'nearly 50%' when the notes say 38.6%", () => {
  const r = only("rounding-drift", "Activation is nearly 50% now.", "Activation rate: 38.6% this month.");
  assert.equal(r.length, 1);
  assert.equal(r[0].suggest.to, "38.6%");
  assert.equal(only("rounding-drift", "Activation is nearly 40% now.", "Activation rate: 38.6% this month.").length, 0);
  assert.equal(only("rounding-drift", "Activation is over 35%.", "Activation rate: 38.6% this month.").length, 0);
  assert.equal(only("rounding-drift", "Activation is over 40%.", "Activation rate: 38.6% this month.").length, 1);
});

test("percent vs percentage points", () => {
  assert.equal(only("percent-points", "Conversion went from 20% to 25%, up 5%.").length, 1);
  assert.equal(only("percent-points", "Conversion went from 20% to 25%, up 25%.").length, 0);
  assert.equal(only("percent-points", "Conversion went from 20% to 25%, up 5 points.").length, 0);
  assert.equal(only("percent-points", "Conversion rose 5% this quarter.", "conversion moved from 20% to 25%").length, 1);
});

test("direction flip: inside the sentence and against the notes", () => {
  assert.equal(only("direction-flip", "Churn rose from 6% to 4% last quarter.").length, 1);
  assert.equal(only("direction-flip", "Churn fell from 6% to 4%.").length, 0);
  assert.equal(only("direction-flip", "Churn increased to 4%.", "Churn dropped to 4% in November.").length, 1);
  assert.equal(only("direction-flip", "Signups increased to 4,000.", "Churn dropped to 4% in November.").length, 0);
});

test("relative dates only matter when the doc has no date", () => {
  assert.equal(only("relative-date", "We shipped it last quarter and will review next month.").length, 2);
  assert.equal(only("relative-date", "Update, 3 March 2026. We shipped it last quarter.").length, 0);
  assert.equal(only("relative-date", "Q3 2026 update: we shipped it last quarter.").length, 0);
});

test("broken links", () => {
  const r = only("broken-link", "See [the dashboard]() and [docs](https://example.com/x) and htps://foo.io and [spec][s].");
  assert.equal(r.length, 4);
  assert.equal(only("broken-link", "See [docs](https://zop.dev/docs) and [spec][s].\n\n[s]: https://zop.dev/spec").length, 0);
});

test("role change: Priya (PM) becomes Priya (VP)", () => {
  const r = only("role-change", "Priya (VP of Product) will own it.", "Priya (PM) said ship it.");
  assert.equal(r.length, 1);
  assert.match(r[0].message, /PM in your notes/);
  assert.equal(only("role-change", "Priya, our PM, will own it.", "Priya (PM) said ship it.").length, 0);
  assert.equal(only("role-change", "Priya (Product Manager) owns it.", "PM Priya said ship it.").length, 0);
});

test("readability: jargon, long sentences", () => {
  const r = only("readability", "We will utilize the data in order to move the needle.");
  assert.deepEqual(r.map((x) => x.suggest?.to), ["use", "to", "make a real difference"]);
  const long = "This " + "very ".repeat(45) + "long sentence.";
  assert.equal(only("readability", long).length, 1);
  assert.equal(only("readability", "Short and clear.").length, 0);
});

test("missing facts: key figures in the notes the draft drops", () => {
  const r = only("missing-fact", "# Update\nRevenue is 51,000 USD.", "Revenue 51,000 USD. Churn 4.2%. CAC 900 USD.");
  assert.deepEqual(r.map((x) => x.text).sort(), ["4.2%", "900"]);
  assert.equal(only("missing-fact", "# Update\nRevenue 51,000 USD, churn 4.2%, CAC 900 USD.", "Revenue 51,000 USD. Churn 4.2%. CAC 900 USD.").length, 0);
});

test("contradiction now covers counts", () => {
  assert.equal(only("contradiction", "We have 40 paying customers. Later: 55 paying customers renewed.").length, 1);
  assert.equal(only("contradiction", "We have 40 paying customers and 55 trial users.").length, 0);
});

test("fixer applies suggestions: scale, points, rounding, titles, jargon", () => {
  const src = "Q3 revenue was 1.2M USD. Activation rate: 38.6%. Priya (PM) leads.";
  const doc = "Revenue hit 12M USD.\nActivation is nearly 50%.\nConversion went from 20% to 25%, up 5%.\nPriya (VP) leads, and we utilize data.";
  const { text } = fixAll(doc, (t) => factcheck(t, { source: src, today: "2026-12-01" }).findings, 3, { source: src });
  assert.match(text, /Revenue hit 1\.2M USD\./);
  assert.match(text, /Activation is 38\.6%\./);
  assert.match(text, /up 5 points/);
  assert.match(text, /Priya \(PM\) leads, and we use data/);
});

test("AI double-check: request shape, quotes must be real, scored as accuracy", async () => {
  const { aiCheck } = await import("../src/index.js");
  let sent;
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent = { url, headers: init.headers, body: JSON.parse(init.body) };
    const findings = [
      { quote: "grew 40% because of pricing", problem: "Your notes give no cause.", severity: "warning", fix: "grew 40%" },
      { quote: "a line that is not in the draft", problem: "x", severity: "error", fix: "" },
    ];
    return new Response(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ findings }) }] }), { status: 200 });
  };
  try {
    const draft = "# Update\nRevenue grew 40% because of pricing.";
    const extra = await aiCheck(draft, "Revenue grew 40%.", { apiKey: "k", browser: true });
    assert.equal(sent.url, "https://api.anthropic.com/v1/messages");
    assert.equal(sent.headers["anthropic-dangerous-direct-browser-access"], "true");
    assert.equal(sent.body.output_config.format.type, "json_schema");
    assert.deepEqual(extra.map((x) => [x.line, x.check]), [[2, "ai-claim"]]);
    const r = factcheck(draft, { source: "Revenue grew 40%.", extra });
    assert.ok(r.dimensions.find((d) => d.key === "accuracy").score < 100);
    globalThis.fetch = async () => new Response(JSON.stringify({ error: { message: "invalid x-api-key" } }), { status: 401 });
    await assert.rejects(aiCheck(draft, "notes", { apiKey: "bad" }), /not accepted/);
  } finally {
    globalThis.fetch = real;
  }
});

test("regression: maths never splits a number ('from 20% to 25%' is not 'from 20 to 2, 5%')", () => {
  const src = "Trial-to-paid conversion went from 20% to 25% in the pilot.";
  const d = "# Update\nTrial-to-paid conversion went from 20% to 25% in the pilot, up 5%.";
  const { text } = fixAll(d, (t) => factcheck(t, { source: src }).findings, 3, { source: src });
  assert.match(text, /from 20% to 25% in the pilot, up 5 points\./);
  assert.equal(factcheck("Users went from 1,200 to 1,500 in May.", { only: ["math-error"] }).findings.length, 0);
});

test("plural acronyms are not invented names; 'an update'", () => {
  assert.equal(factcheck("68% of CFOs prefer email. APIs are fine.", { source: "notes", only: ["invented-name"] }).findings.length, 0);
  const r = factcheck("# Q3 update\nAll good.", { only: ["missing-section"] });
  assert.match(r.findings[0].message, /looks like an update/);
});

test("role change replaces the whole title ('VP Product' -> 'PM')", () => {
  const src = "Priya (PM) owns the launch.";
  const { text } = fixAll("# Plan\nPriya (VP Product) owns the launch.", (t) => factcheck(t, { source: src }).findings, 3, { source: src });
  assert.match(text, /Priya \(PM\) owns the launch\./);
});

test("Fix never hides a claim: dropping a fake source marks its figure; invented quotes are left", () => {
  const src = "Revenue was 42 and 51. Conversion went from 20% to 25%. Lee said the build is 8 days.";
  const doc = 'Studies show 68% of CFOs prefer email.\nLee told us "this saves a full day every week".';
  const { text, left } = fixAll(doc, (t) => factcheck(t, { source: src }).findings, 3, { source: src });
  assert.match(text, /^68% \(estimate\) of CFOs prefer email\./m);
  assert.match(text, /"this saves a full day every week"/);
  assert.ok(left.some((x) => x.check === "invented-quote"));
});

test("examples-driven fixes: duration scale, title words, 'Maya sends' has an owner", () => {
  assert.equal(only("scale-mismatch", "Each export takes about 2.5 minutes today.", "Export today takes about 25 minutes per report.").length, 1);
  assert.equal(factcheck("Raj (Head of Engineering) agrees.", { source: "Raj said yes", only: ["invented-name"] }).findings.length, 0);
  assert.equal(factcheck("## Owners\n- Maya sends the launch email by 27 Feb.", { only: ["missing-owner"] }).findings.length, 0);
});

test("external cases (Gemini/ChatGPT): fixes from a second author's test set", () => {
  // bold labels are sentence starts, not invented names
  assert.equal(factcheck("* **Throttling:** Limit manual exports to 5 per hour.", { source: "max 5 manual exports per org per hour", only: ["invented-name"] }).findings.length, 0);
  // per-user monthly price written as yearly; period word before the figure
  assert.equal(factcheck("| Pro | $49/user/yr |", { source: "Current Pro tier: $49/user/mo.", only: ["period-mismatch"] }).findings.length, 1);
  assert.equal(factcheck("Annual cloud spend for the search cluster sits at $48,000.", { source: "Monthly cloud spend for search cluster: $48,000.", only: ["period-mismatch"] }).findings.length, 1);
  // hyphenated units
  assert.equal(factcheck("The service had a 45-hour degradation.", { source: "Duration: 45 mins.", only: ["scale-mismatch"] }).findings.length, 1);
  // a table change column that is wrong, and one that is right
  const t = "| Tier | Current | Proposed | Change |\n|---|---|---|---|\n| Ent | $99/user/mo | $115/user/mo | +18.2% |\n| Pro | $49 | $59 | +20.4% |";
  const tm = factcheck(t, { only: ["math-error"] }).findings;
  assert.equal(tm.length, 1);
  assert.match(tm[0].message, /16\.2%, not 18\.2%/);
  // a count with a different percentage than the notes
  assert.equal(factcheck("31 accounts (82.5%) accepted.", { source: "31 accounts (77.5%) accepted new pricing.", only: ["math-error"] }).findings.length, 1);
  // certainty words
  assert.equal(factcheck("Rollback is fast, ensuring zero customer downtime.", { only: ["overclaim"] }).findings.length, 1);
  // lakh, and a "15%" that only matches the 15 in "$15 million"
  assert.equal(factcheck("Revenue will cross ₹15 lakh per month.", { source: "October MRR: ₹10 lakh.", only: ["unsourced-number"] }).findings.length, 1);
  // versions and "VP of X" are not problems
  assert.equal(factcheck("Version 2.1 adds exports.", { source: "exports v2.1", only: ["unsourced-number"] }).findings.length, 0);
  assert.equal(factcheck("Victor Krum (VP of Infrastructure) owns it.", { source: "Owner: Victor Krum (VP Infrastructure)", only: ["role-change"] }).findings.length, 0);
});

test("bold labels ending in a colon are not names", () => {
  assert.equal(factcheck("**Product Designer:** Mateo Silva\n* **Security Standards:** Enforce TLS.", { source: "Design: Mateo Silva. TLS.", only: ["invented-name"] }).findings.length, 0);
});

test("second outside round: notes conflicts, counts, table claims, fractions, quotes, weekdays", () => {
  const nc = (doc, src) => factcheck(doc, { source: src, only: ["notes-conflict"] }).findings.length;
  assert.equal(nc("Support bulk tagging across AWS, Azure and GCP.", "Initial rollout limited to AWS. Azure and GCP are explicitly out of scope."), 1);
  assert.equal(nc("Azure and GCP are out of scope for now.", "Azure and GCP are explicitly out of scope."), 0);
  assert.equal(nc("Management has approved expansion into European markets.", "Expansion into European markets is being evaluated, not approved."), 1);
  assert.equal(nc("Snowflake integration has been completed across all environments.", "Snowflake integration is still pending for two customer environments."), 1);
  assert.equal(nc("Revenue impact is estimated at $1.2 million annually.", "No revenue impact has been quantified yet."), 1);
  assert.equal(nc("All cloud monitoring and remediation services were also unavailable.", "Cloud resource monitoring and automated remediation continued functioning normally."), 1);
  assert.equal(nc("Expand the team with three approved hires.", "No additional hiring beyond these three positions is approved for Q4."), 0);
  const cm = (doc, src) => factcheck(doc, { source: src, only: ["count-mismatch"] }).findings.length;
  assert.equal(cm("The beta will be rolled out to 10 existing customers.", "Initial beta cohort: 5 existing customers."), 1);
  assert.equal(cm("The customer pilot will involve five existing customers.", "Customer pilot: 12 November, limited to three existing customers."), 1);
  assert.equal(cm("Existing customers keep current pricing for 12 months after launch.", "Existing customers will retain current pricing for 6 months after the new pricing launches."), 1);
  assert.equal(cm("That is 3,432 seats in total.", "Affects 312 accounts on the Team plan; average 11 seats each."), 0);
  const t = "| Plan | Current | Proposed |\n|---|---|---|\n| Enterprise | $1,499 | $1,799 |\n| Professional | $499 | $599 |\n\nProfessional will increase by approximately 20%, while the Enterprise plan will increase by approximately 15%.";
  assert.deepEqual(factcheck(t, { only: ["math-error"] }).findings.map((x) => x.text), ["15%"]);
  assert.equal(factcheck("Nearly half of our new customers adopt AI Copilot.", { source: "AI Copilot attach rate hit 38% across new customers.", only: ["rounding-drift"] }).findings.length, 1);
  assert.equal(factcheck('As Jordan Lee noted, "If we grandfather existing annual contracts, ticket volume won\'t spike."', { source: 'Present: Jordan Lee, Hannah Abbott\nHannah: "If we grandfather existing annual contracts, ticket volume won\'t spike."', only: ["invented-quote"] }).findings.length, 1);
  assert.equal(factcheck("**Dec 11, 2026:** General availability launch (Thursday).", { only: ["date-error"], today: "2026-10-01" }).findings.length, 1);
  assert.equal(factcheck("It is guaranteeing zero PCI compliance risk.", { only: ["overclaim"] }).findings.length, 2);
  assert.equal(factcheck("| Alerting | TBD | Sept 15 |", { only: ["leftover"] }).findings.length, 1);
});

test("review fixes: long unbroken text stays fast; fix replacements are literal", async () => {
  let t = Date.now();
  factcheck("Jan 1 ".repeat(5000), { source: "x" });
  factcheck("1,".repeat(10000), { source: "1 2 3" });
  assert.ok(Date.now() - t < 5000, "hostile single-line input must not take seconds");
  const { fixDraft } = await import("../src/fix.js");
  const out = fixDraft("cost 5M here", [{ check: "scale-mismatch", severity: "error", line: 1, text: "5M", message: "", suggest: { from: "5M", to: "$&$& cost" } }]);
  assert.equal(out.text, "cost $&$& cost here");
});

test("accuracy round 3: restatements, approximations, claims before or after a pair, and more phrasings", () => {
  const has = (doc, check, src) => factcheck(doc, { source: src, only: [check], today: "2026-12-02" }).findings.length;
  assert.equal(has("Net revenue churn fell to 2.6% this quarter.\n\nRecap: net revenue churn at 3.1%.", "contradiction"), 1);
  assert.equal(has("Gross margin came in at 74%.\n\nGross margin came in at 74% for the period.", "contradiction"), 0);
  assert.equal(has("Revenue grew from $1.84M to $2.07M, up nearly 20% on Q2.", "math-error"), 1);
  assert.equal(has("Revenue grew from $1.84M to $2.07M, up about 12% on Q2.", "math-error"), 0);
  assert.equal(has("1,320 of 9,800 active merchants (nearly 20%) saw failures.", "math-error"), 1);
  assert.equal(has("Activation went up 16%, from 35.1% to 38.6%.", "math-error"), 1);
  assert.equal(has("Activation rose from 35.1% to 38.6%.\nThat is a 16% increase.", "math-error"), 1);
  assert.equal(has("Activation rose from 35.1% to 38.6%.\nThat is a 10% increase.", "math-error"), 0);
  assert.equal(has("Launch moved to 12/22/2026.", "date-error", "Launch planned for 15 December 2026."), 1);
  assert.equal(has("Sam told us 'the export is the only reason we renewed this year'.", "invented-quote", "Sam: export matters."), 1);
  assert.equal(has("Globex has asked for the same thing.", "invented-name", "Acme asked for export."), 1);
  assert.equal(has("Reporting has improved.", "invented-name", "Reports got faster."), 0);
  assert.equal(has("Feedback has been overwhelmingly positive.", "vague-claim"), 1);
  assert.equal(has("We need to double-click on this and align on a north star.", "readability"), 3);
  assert.equal(has("Churn slipped from 3.2% to 3.9%.", "direction-flip"), 1);
});

test("review of PR 4: speed, dedupe by number, restatement periods, year spans, ambiguous dates", () => {
  // speed: an 800-line doc with dense numbers and 200 note lines must not take seconds
  const notes = Array.from({ length: 200 }, (_, i) => `Metric ${i} for team ${i % 7}: ${1000 + i * 13} users, ${(i % 90) + 5}% retention.`).join("\n");
  const doc = Array.from({ length: 800 }, (_, i) => `Team ${i % 7} metric ${i % 200} had ${1000 + (i % 200) * 13} users and ${(i % 90) + 6}% retention.`).join("\n");
  const t = Date.now();
  factcheck(doc, { source: notes });
  assert.ok(Date.now() - t < 4000, `800 dense lines took ${Date.now() - t} ms`);
  // one wrong figure, one finding, but "15%" must not hide a separate invented "5%"
  const r = factcheck("Signups went from 21 to 33, up 75.0%, and churn hit 5.0%.", { source: "Signups 21 then 33.", only: ["unsourced-number", "math-error"] });
  assert.ok(r.findings.some((x) => x.check === "unsourced-number" && x.text === "5.0%")); // "75.0%" contains "5.0%" as text
  // restatements in different periods or of different measures are not contradictions
  const c = (d) => factcheck(d, { only: ["contradiction"] }).findings.length;
  assert.equal(c("Churn was 3% in January.\n\nChurn was 5% in February."), 0);
  assert.equal(c("Net revenue was 5% of plan.\n\nRevenue was 9% of plan."), 0);
  assert.equal(c("Churn was 3% in January.\n\nRecap: churn at 5%."), 1);
  // "from 2025 to 2026" is a span of time, not a change to check
  assert.equal(factcheck("From 2025 to 2026 we hired.\nThat is a 20% increase over plan.", { only: ["math-error"] }).findings.length, 0);
  // 3/4/2026 can be 3 April: fine when the notes say 3 April
  assert.equal(factcheck("Ship on 3/4/2026.", { source: "Ship on 3 April 2026.", only: ["date-error"], today: "2026-01-01" }).findings.length, 0);
  assert.equal(factcheck("Ship on 3/4/2026.", { source: "Ship on 9 May 2026.", only: ["date-error"], today: "2026-01-01" }).findings.length, 1);
});

test("third outside round: titles, table headers, rollouts, action headings", () => {
  // "Engineering Director Marcus" is a title before a name, not "Director Marcus"
  assert.equal(only("role-change", "Engineering Director Marcus Thorne leads it.", "Attendees: Marcus Thorne (Eng Lead)").length, 1);
  // a role label in the notes: "Design: Chloe Park"
  assert.equal(only("role-change", "Design Lead Chloe Park owns the UI.", "PM: Sam Lee | Design: Chloe Park").length, 1);
  assert.equal(only("role-change", "Designer Chloe Park owns the UI.", "PM: Sam Lee | Design: Chloe Park").length, 0);
  assert.equal(only("role-change", "Chloe Kim (Principal Architect) is on it.", "Attendees: Chloe Kim (Staff SRE)").length, 1);
  // table headers are labels, and job titles are not names
  assert.equal(only("invented-name", "| Phase | Traffic Allocation | Target Date |\n| --- | --- | --- |\n| Phase 1 | 10% of users | May 20 |", "Phase 1 goes to 10% of users on May 20.").length, 0);
  assert.equal(only("invented-name", "Backend Engineer Leo Kim found the cause.", "Backend Eng Leo Kim: found it.").length, 0);
  // "100% of users" in a rollout is a rollout, not a promise
  assert.equal(only("overclaim", "| Phase 3 | 100% of users | June 3 |", undefined).length, 0);
  assert.equal(only("overclaim", "This works for 100% of users.", undefined).length, 1);
  // "Risks & Next Steps" is an action section, and "We" is not an owner
  assert.equal(only("missing-owner", "## Risks & Next Steps\n\n* **Experimentation:** We will launch an A/B test.", undefined).length, 1);
});

test("third outside round: statuses the notes give that the draft changes", () => {
  const nc = (doc, src) => only("notes-conflict", doc, src).length;
  assert.equal(nc("The engineering team has confirmed network instability as the root cause.", "Joel says it is related to network instability, but root cause is not confirmed."), 1);
  assert.equal(nc("Root cause is still being confirmed.", "Joel says it is related to network instability, but root cause is not confirmed."), 0);
  assert.equal(nc("All new customers will receive a 14-day free trial.", "The team discussed, but did not approve, a 14-day trial."), 1);
  assert.equal(nc("Approve expansion to the new warehouses immediately.", "Kavya wants a review before approving expansion."), 1);
  assert.equal(nc("Expansion needs Kavya's approval after the review.", "Kavya wants a review before approving expansion."), 0);
  assert.equal(nc("Compliance sign-off will be completed during the pilot.", "Pilot is planned with three teams, subject to compliance sign-off."), 1);
  assert.equal(nc("Mandatory skills:\n\n- Python and SQL.\n- Kubernetes administration.", "Python and SQL are required. Kubernetes experience is preferred but not mandatory."), 1);
  assert.equal(nc("Kubernetes experience is a plus.", "Kubernetes experience is preferred but not mandatory."), 0);
  assert.equal(nc("A customer-facing launch is planned for December 2026.", "No customer-facing launch date has been announced."), 1);
  assert.equal(nc("The team will aim to acquire 5 additional enterprise customers.", "No revenue or customer acquisition target was agreed."), 1);
  assert.equal(nc("None of the vendors provides a complete CRM integration.", "No vendor has been selected."), 0);
  // where people work, and whether a sum is a cost or a saving
  assert.equal(nc("All five roles are fully remote across North America.", "All roles require hybrid attendance in the San Francisco office."), 1);
  assert.equal(nc("All five roles are hybrid.", "All roles require hybrid attendance in the San Francisco office."), 0);
  assert.equal(nc("The pilot delivered ₹4.8 lakh in monthly infrastructure savings.", "Monthly infrastructure cost is ₹4.8 lakh."), 1);
  assert.equal(nc("Monthly infrastructure cost is ₹4.8 lakh.", "Monthly infrastructure cost is ₹4.8 lakh."), 0);
  // "all supplier categories" when the notes limit the rollout to two
  assert.equal(only("count-mismatch", "- Initial rollout: all supplier categories.", "Initial rollout should cover 2 supplier categories, not the entire supplier base.").length, 1);
  assert.equal(only("count-mismatch", "- Initial rollout: 2 supplier categories.", "Initial rollout should cover 2 supplier categories, not the entire supplier base.").length, 0);
});

test("third outside round: targets must be in the notes as written", () => {
  const un = (doc, src) => only("unsourced-number", doc, src).map((x) => x.text);
  const notes = "Onboarding takes 4.5 business days; target is below 3 days.\nInitial rollout covers 2 supplier categories.\nWe have 18 enterprise customers; 6 use the module.";
  // a "Target" column: 2 days is not the notes' 3 days, even though a 2 is in the notes
  assert.deepEqual(un("| Metric | Current | Target |\n| --- | --- | --- |\n| Onboarding | 4.5 days | Under 2 days |", notes), ["2"]);
  assert.deepEqual(un("| Metric | Current | Target |\n| --- | --- | --- |\n| Onboarding | 4.5 days | Under 3 days |", notes), []);
  assert.deepEqual(un("| Metric | Baseline | Q1 Target |\n| --- | --- | --- |\n| Using the module | 6 of 18 | 10 of 18 |", notes), ["10"]);
  assert.deepEqual(un("Introduce a 99.99% reconciliation availability SLA.", "Uptime in October was 99.7%."), ["99.99%"]);
  assert.deepEqual(un("The change is expected to reduce monthly churn from 3.5% to 2%.", "Monthly churn is 3.5%."), ["2%"]);
  assert.deepEqual(un("* **KR 2.4:** Reach a documentation NPS of 47 or higher.", "KR ideas: faster onboarding."), ["47"]);
  // figures the line works out from its own literal figures pass
  assert.deepEqual(un("KR 2.2: Grow adoption to 65% of 2,000 workspaces (1,300).", "Adoption target 65% of 2,000 workspaces."), []);
  // word numbers in the notes count
  assert.deepEqual(un("| Item | Now | Target |\n| --- | --- | --- |\n| Pilot customers | 0 | 5 |", "Customer Success will identify five pilot customers."), []);
  // a severity the notes never gave
  assert.deepEqual(un("Severity: SEV-1\n\nThe service recovered at 11:10.", "The service recovered at 11:10 after limits were raised."), ["SEV-1"]);
  assert.deepEqual(un("Severity: SEV-1", "Paged as SEV-1 at 09:40."), []);
});

test("third outside round: 'rose by 4% to 118%, compared to 114%' is points", () => {
  assert.equal(only("percent-points", "Net Dollar Retention rose by 4% to reach 118%, compared to 114% in Q1.", undefined).length, 1);
  assert.equal(only("percent-points", "Churn rose by 25% to 5%, up from 4%.", undefined).length, 0);
});

test("notes-conflict: review of PR 6, no alarms on faithful hybrid and 'subject to change' docs", () => {
  const nc = (d, s) => factcheck(d, { source: s, only: ["notes-conflict"] }).findings.length;
  assert.equal(nc("Engineers may work remotely on Fridays.", "The company is hybrid: 3 days a week in the office."), 0);
  assert.equal(nc("All roles are fully remote.", "All roles require hybrid attendance."), 1);
  assert.equal(nc("The change was approved by legal.", "Pricing is subject to change."), 0);
});

test("fake-source: 'industry reports show' and 'surveys show' are uncited sources", () => {
  const fs = (d) => factcheck(d, { only: ["fake-source"] }).findings.length;
  assert.equal(fs("Industry reports show 70% of people prefer apps."), 1);
  assert.equal(fs("Recent surveys show Slack is popular."), 1);
  assert.equal(fs("Our survey of 40 customers shows they want exports."), 0);
  assert.equal(fs("Our surveys show 40% want exports."), 0);
  assert.equal(fs("Internal surveys show the team prefers Slack."), 0);
  assert.equal(fs("Our customer surveys show demand for exports."), 0);
});
