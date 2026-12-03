# Chrome Web Store listing

Copy each field into the developer dashboard.

**Name:** Manti: fact-check AI-written docs

**Summary** (132 characters max):
Select an AI-written draft and your notes. Manti flags made-up numbers, wrong maths, fake sources and bad dates. Runs offline.

**Category:** Productivity (Tools)

**Description:**

AI writes your PRDs, weekly updates and launch plans fast. Every so often it slips in a "23% lift" nobody said, a "studies show" with no study, or "approved" when your notes say pending. Manti catches those before your boss does.

How it works:
1. Select your notes on any page, right-click, "Use as Manti notes". Or paste them.
2. Select the AI's draft, right-click, "Check with Manti".
3. Every problem shows with its line and the reason. "Fix and copy" fixes what is safe and copies the fixed draft.

What it catches:
- Numbers your notes don't back, and wrong maths and totals
- 1.2M written as 12M, points written as percent, monthly written as yearly
- "Studies show" and other made-up sources, quotes nobody said
- Changed job titles, wrong weekdays, impossible dates
- "Approved" vs "pending", "mandatory" vs "preferred"
- Next steps with no owner or deadline, leftover [TBD]s

Rules, not another AI: the same answer for the same text, and your text never leaves your computer.

Free and open source (MIT): https://github.com/avinashgaurav/manti
Website: https://avinashgaurav.github.io/manti/

**Screenshot:** docs/chrome-store/screenshot-1.png (1280 × 800)

**Icon:** extension/icons/128.png

## Privacy tab

**Single purpose:** Check a selected AI-written draft against the user's notes and show likely mistakes.

**Permission justifications:**
- `contextMenus`: adds "Check with Manti" and "Use as Manti notes" to the right-click menu on selected text.
- `activeTab` and `scripting`: when you click one of those menu items, read the selected text from that tab (keeps line breaks). Nothing runs on pages otherwise.
- `storage`: remembers your notes and last draft on your computer between uses.

**Remote code:** No. All code is in the package.

**Data use:** Manti does not collect or transmit any user data. Notes and drafts are stored locally with chrome.storage.local and never leave the device.

**Privacy policy URL:** https://github.com/avinashgaurav/manti/blob/main/extension/README.md#privacy
