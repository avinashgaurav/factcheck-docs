// Twelve clean pairs: the notes an author gave the AI, and a draft that is faithful to them.
// Every figure, name, date and quote in a draft is in its notes or computed from them.
// `kind` is what a reader expects of the document (used by the missing-section mutators).
// `meta` holds hand-written hooks a few mutators need (which metric to restate, which anchor to drop).

export const CORPUS = [
  {
    id: "prd-sso",
    kind: "prd",
    meta: { metric: { name: "Password-reset tickets", raw: "60" }, names: ["Northwind"] },
    notes: `SSO PRD notes (Priya Shah, PM)
- 14 enterprise deals are blocked on SSO, worth $1.2M ARR combined.
- Acme and Northwind both said SSO is a hard requirement for renewal.
- Acme's IT lead: "we cannot roll this out to 4,000 staff without SAML"
- Support gets about 60 password-reset tickets a week; SSO should remove most of them.
- Scope: SAML 2.0 with Okta and Azure AD first. SCIM later.
- Not doing: Google Workspace SSO in v1.
- Marco Ruiz (EM) estimates 6 weeks with 3 engineers.
- Beta with Acme by Friday, 15 January 2027. GA target Tuesday, 2 March 2027.
- Risk: misconfigured IdP locks admins out; need a break-glass login.
- Success: 10 of the 14 blocked deals close within two quarters of GA; reset tickets down 70%.
- Next steps: Priya to write the spec by 11 December; Marco to staff the team by 18 December; Lena (Design) to draft admin setup screens by 8 January.
- Priya Shah (PM) owns the PRD.`,
    draft: `# PRD: Single sign-on (SAML)

Owner: Priya Shah (PM)

## Problem

Enterprise buyers will not sign without SSO. 14 enterprise deals worth $1.2M ARR are blocked on it, and Acme and Northwind have said SSO is a hard requirement for renewal. As Acme's IT lead put it, "we cannot roll this out to 4,000 staff without SAML".

Support also handles about 60 password-reset tickets a week, most of which SSO should remove.

## Goals

- Close 10 of the 14 blocked deals within two quarters of GA.
- Cut password-reset tickets by 70%.

## Scope

- In: SAML 2.0 with Okta and Azure AD.
- Later: SCIM provisioning.
- Out of scope for v1: Google Workspace SSO.

## Plan

Marco Ruiz (EM) estimates 6 weeks with 3 engineers. Beta with Acme by Friday, 15 January 2027; GA on Tuesday, 2 March 2027.

## Risks

- A misconfigured identity provider could lock admins out. We need a break-glass login.

## Next steps

- Priya to write the spec by 11 December.
- Marco to staff the team by 18 December.
- Lena to draft the admin setup screens by 8 January.`,
  },
  {
    id: "exec-update-q3",
    kind: "update",
    meta: { metric: { name: "Net revenue churn", raw: "2.6%" } },
    notes: `Q3 2026 exec update notes
Revenue: $1.84M in Q2 -> $2.07M in Q3.
Net revenue churn fell from 3.2% to 2.6%.
Activation rate: 38.6% (was 35.1% in Q2).
New logos: 42 this quarter.
Region revenue Q3: North America $1.12M, Europe $0.64M, APAC $0.31M.
Hiring: 6 of 9 planned roles filled.
Blocker: SOC 2 audit slipped; auditor now says report by Monday, 14 December 2026.
Ask: approve $150k for a second sales engineer.`,
    draft: `# Q3 2026 update

## Summary

Revenue grew from $1.84M to $2.07M, up 12.5% on Q2. Net revenue churn fell from 3.2% to 2.6%, a 0.6-point improvement. We added 42 new logos.

## Metrics

| Region | Q3 revenue ($M) |
| --- | --- |
| North America | 1.12 |
| Europe | 0.64 |
| APAC | 0.31 |
| **Total** | **2.07** |

Activation rate rose from 35.1% to 38.6%, up 3.5 points.

Hiring: 6 of 9 planned roles are filled (67%).

## Risks

- The SOC 2 audit slipped. The auditor now expects the report by Monday, 14 December 2026.

## Ask

- Approve $150k for a second sales engineer.`,
  },
  {
    id: "launch-reminders",
    kind: "launch",
    meta: { metric: { name: "The reminder open rate", raw: "27%" } },
    notes: `Launch: Smart Reminders
Launch date: Thursday, 14 January 2027 (all customers).
Rollout: 10% of workspaces on 7 January, 50% on 11 January, 100% on launch day.
Owners: Tom Okafor (PM) owns launch; Aisha Bello (Engineering Manager) owns rollout; Jun Park (Marketing) owns the announcement.
Rollback: feature flag off within 5 minutes if error rate goes above 1%.
p95 reminder delivery latency in beta: 180 ms.
Beta: 1,450 workspaces, reminder open rate 27%.
Success metric: 20% of active workspaces create a reminder in the first 30 days.
Budget: $12,000 for launch ads, $3,500 for the webinar.`,
    draft: `# Launch plan: Smart Reminders

## Timeline

- 7 January: 10% of workspaces.
- 11 January: 50% of workspaces.
- Thursday, 14 January 2027: all customers.

## Owners

- Tom Okafor (PM) owns the launch.
- Aisha Bello (Engineering Manager) owns the rollout.
- Jun Park owns the announcement.

## What we learned in beta

Across 1,450 beta workspaces, the reminder open rate was 27% and p95 delivery latency was 180 ms.

## Budget

| Item | Cost |
| --- | --- |
| Launch ads | $12,000 |
| Webinar | $3,500 |
| Total | $15,500 |

## Risks and rollback

If the error rate goes above 1%, we turn the feature flag off within 5 minutes.

## Success metric

20% of active workspaces create a reminder in their first 30 days.`,
  },
  {
    id: "board-memo",
    kind: "update",
    meta: { metric: { name: "Gross margin", raw: "74%" } },
    notes: `Board memo inputs, November 2026
ARR: $14.2M (up from $11.8M at the start of the year).
Monthly burn: $610k per month.
Cash in bank: $12.8M -> runway about 21 months at current burn.
Headcount: 86 (plan was 92).
Gross margin: 74%.
Net revenue retention: 112%.
CFO Daniel Mercer recommends raising a $25M Series B in H1 2027.
Ask: approve opening Series B conversations in January 2027.`,
    draft: `# Board memo: November 2026

## Summary

ARR is $14.2M, up from $11.8M at the start of the year (20.3% growth). Net revenue retention is 112% and gross margin is 74%.

## Cash

We burn $610k per month. With $12.8M in the bank, that gives about 21 months of runway.

## Team

Headcount is 86 against a plan of 92.

## Recommendation

Daniel Mercer, our CFO, recommends raising a $25M Series B in H1 2027.

## Ask

Approve opening Series B conversations in January 2027.`,
  },
  {
    id: "incident-checkout",
    kind: "incident",
    meta: { metric: { name: "Estimated lost GMV", raw: "$86,000" } },
    notes: `Incident INC-2291: checkout outage
Date: Tuesday, 10 November 2026, 14:05 to 14:52 UTC (47 minutes).
Cause: a config change set the payments connection pool to 5 instead of 50.
Impact: 1,320 of 9,800 active merchants (13.5%) saw failed checkouts.
Checkout error rate went from 0.4% to 7.9%.
p95 checkout latency went from 220 ms to 2,400 ms.
Estimated lost GMV: $86,000.
Detected by alert after 6 minutes; on-call: Ravi Menon (SRE).
Actions: Ravi to add a config lint for pool size by Friday, 20 November; Elena Ruiz (EM) to add a canary step to config deploys by 4 December; Sam to update the runbook by 27 November.`,
    draft: `# Incident review: checkout outage (INC-2291)

## Summary

On Tuesday, 10 November 2026, checkout failed for 47 minutes (14:05 to 14:52 UTC). 1,320 of 9,800 active merchants (13.5%) saw failed checkouts, and estimated lost GMV is $86,000.

## What happened

A config change set the payments connection pool to 5 instead of 50. The checkout error rate rose from 0.4% to 7.9%, and p95 checkout latency rose from 220 ms to 2,400 ms. An alert caught it after 6 minutes, and Ravi Menon was on call.

## Action items

- Ravi to add a config lint for pool size by Friday, 20 November.
- Elena to add a canary step to config deploys by 4 December.
- Sam to update the runbook by 27 November.`,
  },
  {
    id: "pricing-team-plan",
    kind: "note",
    meta: { metric: { name: "Infra cost", raw: "$6" }, anchor: { from: "Prepared for the Q4 2026 pricing review.", to: "Prepared for this quarter's pricing review." } },
    notes: `Pricing change proposal, for the Q4 2026 pricing review
Team plan: $49 -> $59 per seat per month.
Affects 312 accounts on the Team plan; average 11 seats each.
EU price: €45 -> €54 per seat per month.
Infra cost per seat: $6 per month.
Expected churn from the change: up to 4% of Team accounts (Finance estimate).
Grandfather existing accounts for 90 days.`,
    draft: `# Pricing note: Team plan

Prepared for the Q4 2026 pricing review.

We propose raising the Team plan from $49 to $59 per seat per month, a 20.4% increase. In the EU the price moves from €45 to €54 per seat per month.

This affects 312 accounts with 11 seats each on average, or about 3,432 seats. At $10 more per seat, that is $34,320 more revenue per month.

Infra cost stays at $6 per seat per month, so margin per seat rises from $43 to $53.

Finance estimates churn of up to 4% of Team accounts. Existing accounts keep their current price for 90 days.`,
  },
  {
    id: "okrs-growth",
    kind: "okrs",
    meta: { metric: { name: "Week-1 activation", raw: "30%" }, anchor: { from: "# H1 2027 OKRs: Growth", to: "# Next half's OKRs: Growth" } },
    notes: `H1 2027 OKRs draft (growth team)
Objective: make onboarding self-serve.
KR: raise week-1 activation from 22% to 30%.
KR: cut time-to-first-report from 3 days to 1 day.
KR: 500 teams complete the new setup checklist.
Objective: grow expansion revenue.
KR: expansion MRR from $80k to $120k per month.
KR: 25% of accounts on 2+ products (now 14%).
Owner: Grace Liu (Head of Growth).`,
    draft: `# H1 2027 OKRs: Growth

Owner: Grace Liu (Head of Growth)

## Objective 1: Make onboarding self-serve

- KR 1.1: Raise week-1 activation from 22% to 30%.
- KR 1.2: Cut time-to-first-report from 3 days to 1 day.
- KR 1.3: 500 teams complete the new setup checklist.

## Objective 2: Grow expansion revenue

- KR 2.1: Grow expansion MRR from $80k to $120k per month, a 50% increase.
- KR 2.2: Get 25% of accounts using 2 or more products, up from 14% today.`,
  },
  {
    id: "research-reporting",
    kind: "research",
    meta: { metric: { name: "The median time spent on manual reports", raw: "3 hours" }, names: ["Freightline"], anchor: { from: "in October 2026", to: "last month" } },
    notes: `Customer interviews, October 2026 (18 interviews, ops managers at logistics firms)
- 11 of 18 asked for CSV and Excel export.
- 7 of 18 build reports by hand in spreadsheets every week; median 3 hours a week.
- 4 mentioned Samsara as their current telematics tool.
- Quote (Dana, ops lead at Freightline): "I spend every Monday morning copying numbers into a spreadsheet."
- Quote (Luis, dispatcher): "If I can't export it, my boss won't look at it."
- Interviews run by Mei Tan (UX Researcher).`,
    draft: `# Research synthesis: reporting needs

Mei Tan (UX Researcher) ran 18 interviews with ops managers at logistics firms in October 2026.

## Findings

1. **Export is the top ask.** 11 of 18 (61%) asked for CSV and Excel export. As Luis, a dispatcher, said: "If I can't export it, my boss won't look at it."
2. **Reporting is manual.** 7 of 18 (39%) build reports by hand in spreadsheets every week, with a median of 3 hours a week. Dana, an ops lead at Freightline, told us: "I spend every Monday morning copying numbers into a spreadsheet."
3. **Samsara is the incumbent.** 4 interviewees use it as their telematics tool.

## Recommendation

Build CSV and Excel export first.`,
  },
  {
    id: "hiring-plan-london",
    kind: "plan",
    meta: { metric: { name: "Average time to hire", raw: "54 days" } },
    notes: `2027 hiring plan (London office)
Engineering: 5 hires, £410,000 total cost.
Design: 2 hires, £150,000.
Sales: 3 hires, £240,000.
Support: 2 hires, £96,000.
Total: 12 hires, £896,000.
Average time to hire last year: 54 days.
Recruiter fee: 18% of first-year salary for agency hires.
Approver: Hannah Cole (COO).`,
    draft: `# Hiring plan 2027: London

## Plan

| Team | Hires | Cost |
| --- | --- | --- |
| Engineering | 5 | £410,000 |
| Design | 2 | £150,000 |
| Sales | 3 | £240,000 |
| Support | 2 | £96,000 |
| Total | 12 | £896,000 |

## Notes

- Last year it took 54 days on average to fill a role.
- Agency hires carry a recruiter fee of 18% of first-year salary.
- Approval needed from Hannah Cole (COO).`,
  },
  {
    id: "campaign-diwali",
    kind: "report",
    meta: { metric: { name: "Cost per lead", raw: "₹381" }, names: ["Pixelworks"], anchor: { from: "from 20 October to 3 November 2026", to: "over the past two weeks" } },
    notes: `Diwali campaign results (India), campaign ran 20 October to 3 November 2026
Spend: ₹4,50,000 across Google and Meta.
Leads: 1,180. Cost per lead: ₹381.
Trials started: 236 (20% of leads).
Paid conversions: 59 (25% of trials).
Best channel: Meta, cost per lead ₹290 vs ₹505 on Google.
Agency: Pixelworks Mumbai.`,
    draft: `# Diwali campaign: results

The campaign ran from 20 October to 3 November 2026 on Google and Meta, run by Pixelworks Mumbai.

- Spend: ₹4,50,000
- Leads: 1,180, at ₹381 per lead
- Trials: 236, or 20% of leads
- Paid conversions: 59, or 25% of trials

Meta was the cheaper channel, at ₹290 per lead against ₹505 on Google.`,
  },
  {
    id: "experiment-checkout",
    kind: "report",
    meta: { metric: { name: "Average order value", raw: "$64" }, anchor: { from: "2 to 23 November 2026", to: "earlier this month" } },
    notes: `Experiment: one-page checkout (EXP-114)
Ran 2 to 23 November 2026, 52,000 users split 50/50.
Conversion: control 4.1%, variant 4.6%.
Relative lift 12.2%; p = 0.03.
Average order value unchanged at $64.
Decision owner: Noor Haddad (PM).
Recommendation: ship to 100%.`,
    draft: `# Experiment readout: one-page checkout

Noor Haddad (PM) | EXP-114 | 2 to 23 November 2026

## Result

Conversion went from 4.1% in control to 4.6% in the variant: 0.5 points, a 12.2% relative lift (p = 0.03). The test covered 52,000 users, split 50/50. Average order value was unchanged at $64.

## Recommendation

Ship the one-page checkout to 100% of users.`,
  },
  {
    id: "support-november",
    kind: "update",
    meta: { metric: { name: "CSAT", raw: "91%" } },
    notes: `Support update for November 2026
Tickets: 4,210 (October: 3,870).
First response time: 6.5 hours -> 4 hours (median).
CSAT: 91% (target 90%).
Backlog over 7 days old: 140 tickets, down from 310.
Top driver: billing questions, 28% of tickets.
New hire: Omar Diallo joins as Support Lead on Monday, 7 December 2026.
Ask: budget for a weekend shift, $7,200 per month.`,
    draft: `# Support update: November 2026

## Summary

We handled 4,210 tickets, up from 3,870 in October (8.8% more). Median first response time fell from 6.5 hours to 4 hours, and CSAT was 91% against a 90% target.

## Details

- Backlog older than 7 days fell from 310 to 140 tickets.
- Billing questions drove 28% of tickets, our top driver.
- Omar Diallo joins as Support Lead on Monday, 7 December 2026.

## Ask

- A weekend shift, at $7,200 per month.`,
  },
];
