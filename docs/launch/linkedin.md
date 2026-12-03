# LinkedIn post (draft)

AI writes my first drafts now. PRDs, weekly updates, launch plans.

They read well. That's the problem.

Every few drafts there's a number I never gave it. A "studies show" with no study. "Approved" when my notes say pending. A PM promoted to VP. A launch date on a Monday that's actually a Tuesday.

Nobody catches these in review, because they look right.

So I built Manti. Paste the AI's draft and the notes you gave it, and it checks every claim against your notes:

→ numbers your notes don't back, and wrong maths
→ made-up sources, quotes and names
→ changed job titles, wrong weekdays, impossible dates
→ "approved" vs "pending", "mandatory" vs "preferred"
→ next steps with no owner or deadline

25 checks, each problem shown on its line, and one click fixes what is safe.

It is rules, not another AI, so it gives the same answer every time. In the browser, nothing is uploaded. For reworded claims the rules can't see, there's an optional AI double-check with your own Claude or Gemini key; that is the only part that sends text out.

I publish the misses too: it caught 93% of 799 mistakes I planted (on rules I tuned for them), but only 61% on the latest round of ChatGPT and Gemini docs it had never seen. That second number is the one I'm working on.

Free and open source. Try the example on the page, it takes 10 seconds:
https://avinashgaurav.github.io/manti/

Also a Chrome extension in beta (select a draft on any page, right-click, check; install steps on GitHub until it's in the Web Store), on npm, as a GitHub Action on the Marketplace, and as a Claude Code plugin.

If you write with AI, I'd love to know what it catches in your drafts, and what it misses.

#ProductManagement #AI #OpenSource

---

**Attach:** demo.gif from the Product Hunt launch kit (https://claude.ai/artifact/JsAF8PgvjyK595hDBJm6w7; right-click, save; not in this repo) (flags appear, Fix is pressed, the score goes up).
**Post:** Tuesday to Thursday, 8 to 10am IST, or 8 to 10am US Eastern if your audience is US. Reply to every comment in the first hour.
**On Product Hunt launch day:** post the Product Hunt link as the first comment, not in the post, so LinkedIn doesn't bury it.
