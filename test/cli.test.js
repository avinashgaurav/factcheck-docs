// The CLI prints the package version with --version and -v.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const bin = new URL("../bin/manti.js", import.meta.url).pathname;

test("--version and -v print the package version", () => {
  for (const flag of ["--version", "-v"]) assert.equal(execFileSync(process.execPath, [bin, flag], { encoding: "utf8" }).trim(), version);
});
