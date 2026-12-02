// Runs inside the GitHub Action: find the docs, check each one, annotate the PR, write a summary, set the exit code.
import { readFileSync, existsSync, appendFileSync, readdirSync, lstatSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname, basename, extname, relative } from "node:path";
import { factcheck } from "../src/index.js";

const env = process.env;
const list = (s) => (s ?? "").split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
const failUnder = Number(env.MANTI_FAIL_UNDER ?? 70);
const only = list(env.MANTI_ONLY);
const allowNames = list(env.MANTI_ALLOW);

/** Changed .md files in this PR, or every .md file when not in a PR. */
function changedDocs() {
  const base = env.GITHUB_BASE_REF;
  if (base) {
    try {
      execFileSync("git", ["fetch", "--no-tags", "--depth=1", "origin", base], { stdio: "ignore" });
      const out = execFileSync("git", ["diff", "--name-only", "--diff-filter=AMR", `origin/${base}`, "HEAD", "--", "*.md", "*.markdown"], { encoding: "utf8" });
      return list(out).filter(isDraft);
    } catch {
      console.log("::warning title=Manti::Could not diff against the base branch; checking every .md file. Use actions/checkout with fetch-depth: 0.");
    }
  }
  return walk(".").filter(isDraft);
}
const isDraft = (f) => existsSync(f) && !lstatSync(f).isSymbolicLink() && !/\.(notes|source)\.(md|markdown)$/i.test(f) && !/(^|\/)(node_modules|\.git|CHANGELOG\.md$)/.test(f);
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const st = lstatSync(p);
    if (st.isSymbolicLink()) continue; // never follow links out of the repo
    if (st.isDirectory()) out.push(...walk(p));
    else if (/\.(md|markdown)$/i.test(name)) out.push(relative(".", p));
  }
  return out;
}
/** Tiny glob: *, ** and ? only. */
function expand(patterns) {
  const all = walk(".");
  return [...new Set(patterns.flatMap((p) => {
    if (!/[*?]/.test(p)) return existsSync(p) ? [p] : [];
    const re = new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\/?/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\?/g, ".").replace(/\u0000/g, ".*") + "$");
    return all.filter((f) => re.test(f));
  }))];
}
function sourceFor(file) {
  if (env.MANTI_SOURCE) return list(env.MANTI_SOURCE).flatMap((p) => expand([p])).map((p) => readFileSync(p, "utf8")).join("\n\n");
  const stem = join(dirname(file), basename(file, extname(file)));
  for (const s of [`${stem}.notes.md`, `${stem}.source.md`]) if (existsSync(s)) return readFileSync(s, "utf8");
  return "";
}
const esc = (s) => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escProp = (s) => esc(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

const files = env.MANTI_FILES ? expand(list(env.MANTI_FILES)) : changedDocs();
const rows = [];
let lowest = 100;
for (const file of files) {
  const source = sourceFor(file);
  const r = factcheck(readFileSync(file, "utf8"), { source, only: only.length ? only : undefined, allowNames });
  lowest = Math.min(lowest, r.score);
  for (const x of r.findings) {
    const level = x.severity === "error" ? "error" : x.severity === "warning" ? "warning" : "notice";
    console.log(`::${level} file=${escProp(file)},line=${x.line},title=${escProp(`Manti: ${x.check}`)}::${esc(x.message)}`);
  }
  rows.push({ file, r, withSource: !!source });
  console.log(`${esc(file)}: ${r.score}/100 (${r.grade}), ${r.counts.error} errors, ${r.counts.warning} warnings, ${r.counts.note} notes${source ? "" : " (no notes found, source checks skipped)"}`);
}

if (!files.length) console.log("Manti: no docs to check.");
if (env.GITHUB_STEP_SUMMARY) {
  const lines = ["## Manti", "", files.length ? "| Doc | Score | Errors | Warnings | Notes | Checked against notes |" : "No docs to check.", files.length ? "|---|---|---|---|---|---|" : ""];
  for (const { file, r, withSource } of rows) lines.push(`| \`${file}\` | **${r.score}** (${r.grade}) | ${r.counts.error} | ${r.counts.warning} | ${r.counts.note} | ${withSource ? "yes" : "no"} |`);
  if (failUnder > 0 && files.length) lines.push("", lowest < failUnder ? `Failed: the lowest score is ${lowest}, below ${failUnder}.` : `Passed: every doc scores ${failUnder} or more.`);
  lines.push("", "Fix most of it with `npx @avinashgaurav/manti <doc> -s <notes> --fix`, or paste it into https://avinashgaurav.github.io/manti/.");
  appendFileSync(env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}
if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `lowest-score=${lowest}\n`);
process.exit(failUnder > 0 && files.length && lowest < failUnder ? 1 : 0);
