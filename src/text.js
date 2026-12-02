// Splitting a markdown document into lines and sentences we can check.

const FENCE = /^\s*(```|~~~)/;

/**
 * Turn markdown into checkable units. Each unit is one sentence (or one table
 * row) with its 1-based line number. Code blocks, inline code and URLs are
 * masked so their contents are never read as claims.
 */
export function toUnits(markdown) {
  const units = [];
  let inFence = false;
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((raw, i) => {
    if (FENCE.test(raw)) {
      inFence = !inFence;
      return;
    }
    if (inFence) return;
    const line = i + 1;
    const heading = /^\s*#{1,6}\s/.test(raw);
    const text = maskCode(raw);
    if (!text.trim()) return;
    if (/^\s*\|/.test(text) && text.length <= 4000) {
      if (/^\s*\|?\s*:?-{3,}/.test(text)) return; // table divider
      // the row above a divider is the header: column labels, not claims or names
      const header = /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "");
      units.push({ line, text, raw, heading: false, table: true, ...(header ? { header } : {}) });
      return;
    }
    for (const s of splitSentences(text)) {
      // a single "sentence" longer than this is not prose; cut it so no check does quadratic work on it
      for (let k = 0; k < s.length; k += 1000) units.push({ line, text: s.slice(k, k + 1000), raw: raw.length > 4000 ? raw.slice(0, 4000) : raw, heading, table: false });
    }
  });
  return units;
}

/** Replace inline code with spaces of the same length. */
export function maskCode(s) {
  return s.replace(/`[^`]*`/g, (m) => " ".repeat(m.length));
}

/** Split a line into sentences without breaking decimals or abbreviations. */
export function splitSentences(line) {
  const out = [];
  let start = 0;
  const re = /[.!?](?=\s+[A-Z(*"\[]|\s*$)/g;
  let m;
  while ((m = re.exec(line))) {
    const before = line.slice(Math.max(0, m.index - 4), m.index + 1);
    if (/\b(e\.g|i\.e|vs|etc|approx|est|no|Inc|Ltd|Dr|Mr|Ms)\.$/i.test(before)) continue;
    out.push(line.slice(start, m.index + 1).trim());
    start = m.index + 1;
  }
  const rest = line.slice(start).trim();
  if (rest) out.push(rest);
  return out.filter((s) => /[A-Za-z0-9]/.test(s));
}

export const URL_RE = /\bhttps?:\/\/[^\s)\]>"']+/g;

/** Text with URLs replaced by spaces, so numbers inside links are ignored. */
export function stripUrls(s) {
  return s.replace(URL_RE, (m) => " ".repeat(m.length));
}
