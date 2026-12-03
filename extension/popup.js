import { factcheck, fixAll } from "./lib/index.js";

const $ = (id) => document.getElementById(id);
const RANK = { error: 0, warning: 1, note: 2 };
const SEV = { error: "Likely wrong", warning: "Check this", note: "Tidy up" };
const KIND = {
  "unsourced-number": "Not in your notes", "invented-name": "Name not in your notes", "invented-quote": "Quote nobody said",
  "period-mismatch": "Monthly vs yearly", "contradiction": "Says two things", "math-error": "Maths doesn't add up",
  "table-total": "Table total is off", "fake-source": "Source to check", "overclaim": "Stated as certain",
  "date-error": "Date problem", "missing-section": "Missing section", "missing-owner": "No owner or date",
  "leftover": "Placeholder left in", "vague-claim": "Vague claim",
  "scale-mismatch": "Wrong scale or unit", "rounding-drift": "Rounded too far", "percent-points": "% vs points",
  "direction-flip": "Up or down?", "relative-date": "Date with no anchor", "broken-link": "Broken link",
  "role-change": "Job title changed", "readability": "Hard to read", "missing-fact": "Left out of the draft",
  "notes-conflict": "Says the opposite of your notes", "count-mismatch": "Count differs from notes",
};
const plain = (m) => m
  .replace(/ is not in your input, not computed from it, and not labelled as an assumption or target\./, " isn't in your notes and can't be worked out from them. If it's an estimate or target, say so.")
  .replace(/your input gives/g, "your notes give").replace(/your input/g, "your notes");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

if (new URLSearchParams(location.search).has("win")) document.body.classList.add("win");

const words = (t) => (t.trim() ? t.trim().split(/\s+/).length : 0);
const meta = () => {
  const n = words($("notes").value), d = words($("draft").value);
  $("notesMeta").textContent = n ? `${n} words` : "";
  $("draftMeta").textContent = d ? `${d} words` : "";
};

// save the field that changed, right away: the popup closes the moment it loses focus
const save = (id) => chrome.storage.local.set({ [id]: $(id).value }).catch(() => {});

const check = (t) => factcheck(t, { source: $("notes").value });

function render(r) {
  const s = $("score");
  s.hidden = false;
  s.textContent = `${r.score}/100`;
  s.className = "score" + (r.score < 50 ? " low" : r.score < 80 ? " mid" : "");
  const c = r.counts, total = c.error + c.warning + c.note;
  const noNotes = !$("notes").value.trim();
  $("status").innerHTML = total
    ? `<b>${total} to look at:</b> ${c.error} likely wrong, ${c.warning} to check, ${c.note} to tidy.${noNotes ? " Add your notes to also check numbers and names." : ""}`
    : "";
  $("list").innerHTML = total
    ? r.findings.slice().sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.line - b.line).map((x) => `<li class="item ${x.severity}"><div class="k"><b>${SEV[x.severity]} · ${esc(KIND[x.check] ?? x.check)}</b><span>line ${x.line}</span></div><p class="m">${esc(plain(x.message))}</p>${x.text ? `<p class="q"><mark>${esc(x.text.slice(0, 160))}</mark></p>` : ""}</li>`).join("")
    : `<li class="empty">Nothing found.${noNotes ? " Add your notes to check numbers and names too." : ""}</li>`;
  $("fix").disabled = !total;
}

function run() {
  const draft = $("draft").value;
  if (!draft.trim()) { $("status").textContent = "Paste or select a draft first."; $("draft").focus(); return; }
  render(check(draft));
}

async function fix() {
  const before = $("draft").value;
  const { text, changes, left } = fixAll(before, (t) => check(t).findings, 3, { source: $("notes").value });
  if (!changes.length) { $("status").innerHTML = "<b>Nothing Fix can change safely.</b> The rest needs you: each item says what to check."; return; }
  $("draft").value = text;
  save("draft"); meta();
  render(check(text));
  let copied = true;
  try { await Promise.race([navigator.clipboard.writeText(text), new Promise((_, no) => setTimeout(no, 1500))]); } catch { copied = false; }
  $("status").innerHTML = `<b>Fixed ${changes.length} ${changes.length === 1 ? "thing" : "things"}${copied ? " and copied the draft" : ""}.</b> ${left.length ? `${left.length} left for you below.` : "Nothing left."}`;
}

$("run").addEventListener("click", run);
$("fix").addEventListener("click", fix);
for (const id of ["notes", "draft"]) $(id).addEventListener("input", () => { save(id); meta(); });
$("clearNotes").addEventListener("click", () => { $("notes").value = ""; save("notes"); meta(); $("notes").focus(); });
$("clearDraft").addEventListener("click", () => { $("draft").value = ""; save("draft"); meta(); $("list").innerHTML = ""; $("status").textContent = ""; $("score").hidden = true; $("fix").disabled = true; $("draft").focus(); });
document.addEventListener("keydown", (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run(); });

const { notes = "", draft = "", autorun = false } = await chrome.storage.local.get(["notes", "draft", "autorun"]);
$("notes").value = notes;
$("draft").value = draft;
meta();
if (autorun) { await chrome.storage.local.set({ autorun: false }); run(); }
else (draft ? $("run") : $("draft")).focus();

// a right-click while this window is open (the fallback window) updates it instead of being overwritten by it
chrome.storage.onChanged.addListener((ch, area) => {
  if (area !== "local") return;
  for (const id of ["notes", "draft"]) if (ch[id] && ch[id].newValue !== $(id).value) $(id).value = ch[id].newValue ?? "";
  meta();
  if (ch.autorun?.newValue) { chrome.storage.local.set({ autorun: false }); run(); }
});
