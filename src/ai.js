// Optional AI double-check, with the user's own Anthropic key. Off by default: Manti's checks never need it.
// It catches what rules can't: claims reworded so they no longer match the notes, and claims the notes contradict.
// Plain fetch (no SDK) so Manti stays zero-dependency and the website needs no build step.
// Every finding must quote the draft word for word; anything that doesn't is dropped, so the AI can't invent lines.

export const AI_MODEL = "claude-opus-5-5";

const SYSTEM = `You check a draft written by an AI against the notes its author gave it.
List every claim in the draft that the notes do not support, or that the notes contradict. Include claims that were reworded, merged, exaggerated, or given a cause, date, owner, or comparison the notes never state.
Do not list: wording or style; claims the notes support, even if phrased differently; claims marked as an assumption, estimate, target, or opinion.
For each claim, "quote" must be copied exactly, character for character, from one line of the draft (short: the claim only, not the whole paragraph). "problem" says in one plain sentence what the notes say instead, or that they say nothing about it. "fix" is a corrected version of the quote that the notes support, or an empty string if the claim should be cut. Use "error" when the notes contradict the claim and "warning" when the notes are silent.
If every claim is supported, return an empty list.`;

const SCHEMA = {
  type: "object",
  properties: {
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          quote: { type: "string" },
          problem: { type: "string" },
          severity: { type: "string", enum: ["error", "warning"] },
          fix: { type: "string" },
        },
        required: ["quote", "problem", "severity", "fix"],
        additionalProperties: false,
      },
    },
  },
  required: ["findings"],
  additionalProperties: false,
};

/**
 * Ask Claude which claims in the draft the notes don't support.
 * @param {string} draft
 * @param {string} source  the notes (required: without them there is nothing to check against)
 * @param {object} opts
 * @param {string} opts.apiKey      the user's Anthropic API key
 * @param {string} [opts.model]     defaults to AI_MODEL
 * @param {boolean} [opts.browser]  true when called from a web page (adds the direct-browser-access header)
 * @param {AbortSignal} [opts.signal]
 * @returns {Promise<object[]>} findings in Manti's shape, check "ai-claim"
 */
export async function aiCheck(draft, source, { apiKey, model = AI_MODEL, browser = false, signal } = {}) {
  if (!apiKey) throw new Error("No API key. The AI double-check uses your own Anthropic key.");
  if (!source?.trim()) throw new Error("The AI double-check needs your notes to check against.");
  const headers = {
    "content-type": "application/json",
    "x-api-key": apiKey,
    "anthropic-version": "2026-10-21",
    // if a safety classifier declines, the API retries on a fallback model in the same call
    "anthropic-beta": "server-side-fallback-2026-07-01",
  };
  if (browser) headers["anthropic-dangerous-direct-browser-access"] = "true";
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers,
    signal,
    body: JSON.stringify({
      model,
      max_tokens: 16000,
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: `<notes>\n${source}\n</notes>\n\n<draft>\n${draft}\n</draft>` }],
    }),
  });
  if (!res.ok) {
    let detail = "";
    try { detail = (await res.json())?.error?.message ?? ""; } catch {}
    const why = res.status === 401 ? "The API key was not accepted." : res.status === 429 ? "Rate limited: try again in a minute." : res.status === 529 || res.status >= 500 ? "The API is busy: try again shortly." : `The API returned ${res.status}.`;
    throw new Error(`${why}${detail ? ` (${detail})` : ""}`);
  }
  const msg = await res.json();
  if (msg.stop_reason === "refusal") throw new Error("The AI declined to check this draft.");
  if (msg.stop_reason === "max_tokens") throw new Error("The draft is too long for one AI pass. Check it in parts.");
  const text = (msg.content ?? []).filter((b) => b.type === "text").map((b) => b.text).join("");
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("The AI reply was not valid JSON."); }
  return toFindings(draft, parsed.findings ?? []);
}

/** Keep only findings whose quote is really in the draft, and give each its line number. */
export function toFindings(draft, items) {
  const lines = draft.replace(/\r\n?/g, "\n").split("\n");
  const squash = (s) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
  const out = [];
  const seen = new Set();
  for (const it of items) {
    const q = squash(it.quote ?? "");
    if (q.length < 4) continue;
    const i = lines.findIndex((l) => squash(l).includes(q));
    if (i < 0 || seen.has(`${i}|${q}`)) continue;
    seen.add(`${i}|${q}`);
    const exact = lines[i].includes(it.quote) ? it.quote : null;
    out.push({
      check: "ai-claim",
      severity: it.severity === "error" ? "error" : "warning",
      line: i + 1,
      text: exact ?? q,
      message: `${it.problem}${it.fix ? ` Suggested: "${it.fix}"` : ""}`.trim(),
      ...(exact && it.fix ? { suggest: { from: exact, to: it.fix } } : {}),
    });
  }
  return out;
}
