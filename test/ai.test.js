import { test } from "node:test";
import assert from "node:assert/strict";
import { aiCheck, aiProvider } from "../src/ai.js";

test("ai: the key picks the provider, and Gemini replies become quoted findings", async () => {
  assert.equal(aiProvider("sk-ant-abc123"), "anthropic");
  assert.equal(aiProvider("AIzaSyA1234567890abcdefghijk"), "gemini");
  assert.equal(aiProvider("hello"), null);
  const real = globalThis.fetch;
  let url;
  globalThis.fetch = async (u) => {
    url = u;
    const findings = [
      { quote: "up 30%", problem: "Notes give 21.4%.", severity: "error", fix: "up 21.4%" },
      { quote: "a line the draft never says", problem: "x", severity: "warning", fix: "" },
    ];
    return { ok: true, json: async () => ({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ findings }) }] } }] }) };
  };
  try {
    const f = await aiCheck("Revenue went up 30%.", "Revenue $42k to $51k.", { apiKey: "AIzaSyA1234567890abcdefghijk" });
    assert.match(url, /generativelanguage\.googleapis\.com/);
    assert.equal(f.length, 1); // the invented quote is dropped
    assert.deepEqual(f[0].suggest, { from: "up 30%", to: "up 21.4%" });
  } finally {
    globalThis.fetch = real;
  }
});
