// Copies the Manti engine (src/) into extension/lib so the extension runs the same checks, then zips it for the Chrome Web Store.
// Usage: npm run build:extension   ->   dist/manti-extension.zip
import { cpSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = new URL("..", import.meta.url).pathname;
rmSync(`${root}extension/lib`, { recursive: true, force: true });
cpSync(`${root}src`, `${root}extension/lib`, { recursive: true });
mkdirSync(`${root}dist`, { recursive: true });
rmSync(`${root}dist/manti-extension.zip`, { force: true });
execFileSync("zip", ["-qr", `${root}dist/manti-extension.zip`, ".", "-x", ".*"], { cwd: `${root}extension` });
const { version } = JSON.parse(readFileSync(`${root}extension/manifest.json`, "utf8"));
console.log(`Built extension ${version}: extension/ (load unpacked) and dist/manti-extension.zip (upload to the store)`);
