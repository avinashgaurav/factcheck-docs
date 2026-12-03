// Copies the Manti engine (src/) into extension/lib so the extension runs the same checks, then zips it for the Chrome Web Store.
// The optional AI double-check (src/ai.js) is left out: the extension makes no network calls.
// Usage: npm run build:extension   ->   extension/ (load unpacked) and dist/manti-extension.zip
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const src = join(root, "src"), lib = join(root, "extension", "lib"), dist = join(root, "dist");
rmSync(lib, { recursive: true, force: true });
mkdirSync(lib, { recursive: true });
for (const f of readdirSync(src)) if (f.endsWith(".js") && f !== "ai.js") cpSync(join(src, f), join(lib, f));
const index = readFileSync(join(src, "index.js"), "utf8");
const stripped = index.replace(/^export \{[^}]*\} from "\.\/ai\.js";\n/m, "");
if (stripped === index) throw new Error("src/index.js no longer re-exports ./ai.js on one line; update scripts/build-extension.js");
writeFileSync(join(lib, "index.js"), stripped);

mkdirSync(dist, { recursive: true });
const zip = join(dist, "manti-extension.zip");
rmSync(zip, { force: true });
execFileSync("zip", ["-qr", zip, ".", "-x", ".*", "-x", "*/.*"], { cwd: join(root, "extension") });
const { version } = JSON.parse(readFileSync(join(root, "extension", "manifest.json"), "utf8"));
console.log(`Built extension ${version}: extension/ (load unpacked) and dist/manti-extension.zip (upload to the store)`);
