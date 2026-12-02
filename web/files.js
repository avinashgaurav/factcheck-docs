// Read a dropped file into text the checker understands, all in the browser.
// .md/.txt/.csv are read as text. .docx goes through mammoth, .pdf through pdf.js;
// both libraries load from cdnjs only when such a file is dropped. Nothing is uploaded.

const LIBS = {
  mammoth: "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js",
  pdf: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  pdfWorker: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
};
// Subresource integrity: the browser refuses a library whose bytes don't match these hashes.
const SRI = {
  [LIBS.mammoth]: "sha384-nFoSjZIoH3CCp8W639jJyQkuPHinJ2NHe7on1xvlUA7SuGfJAfvMldrsoAVm6ECz",
  [LIBS.pdf]: "sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e",
  [LIBS.pdfWorker]: "sha384-SnzOobpRMLXZ52iJvZm/C0fYw0OQemTXzTjIsdsfMcrCtCEe9qgzxTd3RSklO5x2",
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)?.dataset.loaded) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.integrity = SRI[src];
    s.crossOrigin = "anonymous";
    s.onload = () => { s.dataset.loaded = "1"; resolve(); };
    s.onerror = () => reject(new Error("Couldn't load the file reader. Check your connection and try again."));
    document.head.appendChild(s);
  });
}

export const ACCEPT = ".md,.markdown,.txt,.csv,.docx,.pdf,text/plain";

/** @returns {Promise<{ text: string, kind: string }>} */
export async function fileToText(file) {
  const name = file.name.toLowerCase();
  if (/\.(md|markdown|txt|csv)$/.test(name) || file.type.startsWith("text/")) return { text: await file.text(), kind: "text" };
  if (name.endsWith(".docx")) {
    await loadScript(LIBS.mammoth);
    const { value } = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return { text: htmlToMarkdown(value), kind: "Word" };
  }
  if (name.endsWith(".pdf")) {
    // Load the worker code into the page too: pdf.js then parses on the main thread,
    // which works even where cross-origin workers are blocked.
    await loadScript(LIBS.pdf);
    await loadScript(LIBS.pdfWorker);
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    for (let p = 1; p <= doc.numPages; p++) pages.push(pageToText(await (await doc.getPage(p)).getTextContent()));
    const text = pages.join("\n\n").trim();
    if (!text) throw new Error("This PDF has no text to read (it may be a scan). Paste the text instead.");
    return { text, kind: "PDF" };
  }
  if (name.endsWith(".doc")) throw new Error("Old .doc files aren't supported. Save it as .docx or PDF and drop it again.");
  throw new Error("Use a .docx, .pdf, .md, .txt or .csv file.");
}

/** Word HTML from mammoth -> markdown, keeping headings, lists and tables so the checks can use them. */
export function htmlToMarkdown(html) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  const clean = (s) => s.replace(/\s+/g, " ").trim();
  const out = [];
  const block = (el) => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) out.push("#".repeat(+tag[1]) + " " + clean(el.textContent), "");
    else if (tag === "p") { const t = clean(el.textContent); if (t) out.push(t, ""); }
    else if (tag === "ul" || tag === "ol") {
      let n = 1;
      for (const li of el.children) if (li.tagName === "LI") out.push((tag === "ol" ? `${n++}.` : "-") + " " + clean(li.textContent));
      out.push("");
    } else if (tag === "table") {
      const rows = [...el.querySelectorAll("tr")].map((tr) => [...tr.children].map((c) => clean(c.textContent).replace(/\|/g, "\\|")));
      if (rows.length) {
        out.push("| " + rows[0].join(" | ") + " |", "|" + rows[0].map(() => "---").join("|") + "|");
        for (const r of rows.slice(1)) out.push("| " + r.join(" | ") + " |");
        out.push("");
      }
    } else if (tag === "blockquote") out.push("> " + clean(el.textContent), "");
    else { const t = clean(el.textContent); if (t) out.push(t, ""); }
  };
  for (const el of body.children) block(el);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** pdf.js text items -> lines (grouped by baseline), with larger text marked as headings. */
function pageToText(content) {
  const items = content.items.filter((i) => i.str && i.str.trim());
  if (!items.length) return "";
  const sizes = items.map((i) => Math.abs(i.transform[3])).sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)];
  const lines = [];
  for (const it of items) {
    const y = it.transform[5], x = it.transform[4], size = Math.abs(it.transform[3]);
    let line = lines.find((l) => Math.abs(l.y - y) < Math.max(2, size * 0.4));
    if (!line) lines.push((line = { y, size, parts: [] }));
    line.size = Math.max(line.size, size);
    line.parts.push({ x, w: it.width || 0, s: it.str });
  }
  lines.sort((a, b) => b.y - a.y);
  // join pieces on a line; no space where pieces touch (ligatures like "fi" come as separate pieces)
  const rows = lines.map((l) => {
    const parts = l.parts.sort((a, b) => a.x - b.x);
    let t = "";
    parts.forEach((p, i) => {
      const prev = parts[i - 1];
      const gap = prev ? p.x - (prev.x + prev.w) : 0;
      t += (prev && gap > l.size * 0.15 && !/\s$/.test(t) && !/^\s/.test(p.s) ? " " : "") + p.s;
    });
    t = t.replace(/\s+/g, " ").trim();
    const heading = l.size > body * 1.25 && t.length < 90;
    return { t: heading ? `## ${t}` : t, heading };
  });
  // re-join sentences that wrapped onto the next line
  const longest = Math.max(...rows.map((r) => r.t.length));
  const out = [];
  for (const r of rows) {
    const prev = out[out.length - 1];
    if (prev && !prev.heading && !r.heading && prev.t.length > longest * 0.6 && !/[.!?:]$/.test(prev.t) && !/^[-•*\d]+[.)]?\s/.test(r.t)) prev.t += " " + r.t;
    else out.push({ ...r });
  }
  return out.map((r) => r.t.replace(/^[•·▪◦]\s*/, "- ")).join("\n");
}
