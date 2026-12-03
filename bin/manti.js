#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { factcheck, fixAll, CHECKS, aiCheck, AI_MODEL, GEMINI_MODEL } from "../src/index.js";

const HELP = `manti: the fact-checker for AI-written docs. 25 checks against the notes you gave the AI.

Usage:
  manti <draft.md> [--source notes.md ...] [options]
  cat draft.md | manti - --source notes.md

Options:
  -s, --source <file>     What you gave the AI (notes, data, thread). Repeatable.
                          Without it, only the checks that need no input run.
  --today <YYYY-MM-DD>    Date for past-date checks (default: today).
  --only <a,b>            Run only these checks: ${Object.keys(CHECKS).join(", ")}.
  --allow <a,b>           Names that are fine even if not in your input (your company, product).
  --fail-under <score>    Exit 1 if the score is below this (for CI).
  --fix                   Print a fixed copy of the draft (maths, weekdays, periods, totals corrected;
                          unsourced figures labelled; generic "studies show" sources dropped). What's left goes
                          to stderr. With --json, prints { text, changes, left }.
  --ai                    Also run an AI double-check with your own key: ANTHROPIC_API_KEY (Claude) or
                          GEMINI_API_KEY (Gemini, free tier). Catches reworded claims the rules miss.
                          Sends the draft and notes to that provider. Needs --source.
  --ai-model <id>         Model for --ai (default: ${AI_MODEL}, or ${GEMINI_MODEL} with a Gemini key).
  --json                  Print the full result as JSON.
  -v, --version           Print the version.
  -h, --help              Show this help.
`;

function parse(argv) {
  const o = { sources: [], only: [], allow: [], json: false, failUnder: null, today: undefined, file: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) die(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "-h" || a === "--help") o.help = true;
    else if (a === "-v" || a === "--version") o.version = true;
    else if (a === "-s" || a === "--source") o.sources.push(next());
    else if (a === "--today") o.today = next();
    else if (a === "--only") o.only.push(...next().split(","));
    else if (a === "--allow") o.allow.push(...next().split(","));
    else if (a === "--fail-under") o.failUnder = Number(next());
    else if (a === "--json") o.json = true;
    else if (a === "--fix") o.fix = true;
    else if (a === "--ai") o.ai = true;
    else if (a === "--ai-model") o.aiModel = next();
    else if (a.startsWith("-") && a !== "-") die(`Unknown option ${a}`);
    else if (!o.file) o.file = a;
    else die(`Unexpected argument ${a}`);
  }
  return o;
}

function die(msg) {
  process.stderr.write(`manti: ${msg}\n\n${HELP}`);
  process.exit(2);
}

function read(path) {
  try {
    return readFileSync(path === "-" ? 0 : path, "utf8");
  } catch (e) {
    die(`cannot read ${path}: ${e.code ?? e.message}`);
  }
}

const opts = parse(process.argv.slice(2));
if (opts.version) {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  process.stdout.write(`${version}\n`);
  process.exit(0);
}
if (opts.help || !opts.file) {
  process.stdout.write(HELP);
  process.exit(opts.help ? 0 : 2);
}

const doc = read(opts.file);
const source = opts.sources.map(read).join("\n\n");
let extra = [];
if (opts.ai) {
  if (!source.trim()) die("--ai needs --source: the AI checks the draft against your notes");
  const env = process.env;
  const [apiKey, provider] = env.ANTHROPIC_API_KEY ? [env.ANTHROPIC_API_KEY, "anthropic"] : env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? [env.GEMINI_API_KEY || env.GOOGLE_API_KEY, "gemini"] : [];
  if (!apiKey) die("--ai needs your own key: set ANTHROPIC_API_KEY (Claude) or GEMINI_API_KEY (Gemini)");
  process.stderr.write(`manti: AI double-check with ${provider === "gemini" ? "Gemini" : "Claude"} (${opts.aiModel || (provider === "gemini" ? GEMINI_MODEL : AI_MODEL)})\n`);
  try {
    extra = await aiCheck(doc, source, { apiKey, provider, model: opts.aiModel });
  } catch (e) {
    process.stderr.write(`manti: AI double-check skipped: ${e.message}\n`);
  }
}
let result;
try {
  result = factcheck(doc, { source, today: opts.today, only: opts.only, allowNames: opts.allow, extra });
} catch (e) {
  die(e.message);
}

if (opts.fix) {
  const recheck = (t) => factcheck(t, { source, today: opts.today, only: opts.only, allowNames: opts.allow }).findings;
  const { text, changes, left } = fixAll(doc, recheck, 3, { source });
  if (opts.json) {
    process.stdout.write(JSON.stringify({ text, changes, left }, null, 2) + "\n");
    process.exit(0);
  }
  process.stdout.write(text.endsWith("\n") ? text : text + "\n");
  process.stderr.write(`\nFixed ${changes.length} thing${changes.length === 1 ? "" : "s"}. ${left.length} left for you:\n`);
  for (const x of left) process.stderr.write(`  L${String(x.line).padEnd(4)} ${x.severity.padEnd(7)}  ${x.message}\n`);
  const after = factcheck(text, { source, today: opts.today, only: opts.only, allowNames: opts.allow });
  process.exit(opts.failUnder != null && after.score < opts.failUnder ? 1 : 0);
}

if (opts.json) {
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
} else {
  const tty = process.stdout.isTTY && !process.env.NO_COLOR;
  const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
  const sev = { error: c(31, "error  "), warning: c(33, "warning"), note: c(36, "note   ") };
  const src = opts.sources.length ? `against ${opts.sources.join(", ")}` : c(2, "(no --source: number, name and date-source checks skipped)");
  const { error, warning, note } = result.counts;
  process.stdout.write(`\n${c(1, opts.file === "-" ? "stdin" : opts.file)} ${src}\n`);
  process.stdout.write(`${c(1, `Score ${result.score}/100 (${result.grade})`)}  ${error} errors, ${warning} warnings, ${note} notes\n`);
  process.stdout.write(c(2, result.dimensions.filter((d) => d.ran).map((d) => `${d.label} ${d.score}`).join("  ·  ")) + "\n\n");
  for (const x of result.findings) {
    process.stdout.write(`  L${String(x.line).padEnd(4)} ${sev[x.severity]}  ${c(2, x.check.padEnd(16))} ${x.message}\n`);
  }
  if (!result.findings.length) process.stdout.write("  No problems found.\n");
  process.stdout.write("\n");
}

if (opts.failUnder != null && result.score < opts.failUnder) process.exit(1);
