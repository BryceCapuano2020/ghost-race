import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "ghost-race-"));
writeFileSync(join(dir, "empty.gpx"), "<gpx></gpx>");
writeFileSync(join(dir, "other.gpx"), "<gpx></gpx>");
const race = (...args: string[]) =>
  spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli, ...args], {
    cwd: dir,
    env: { ...process.env, INIT_CWD: dir },
    encoding: "utf8",
  }).stderr.trim();

test("requires two distinct paths", () => {
  assert.match(race("empty.gpx"), /^Usage/);
  assert.match(race("empty.gpx", "./empty.gpx"), /^Usage/);
});

test("accepts more than two paths", () => {
  assert.match(race("empty.gpx", "b.gpx", "c.gpx"), /empty\.gpx: GPX has no|b\.gpx/);
});

test("resolves paths where npm was run and names the bad file", () => {
  const elsewhere = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli, "empty.gpx", "other.gpx"], {
    env: { ...process.env, INIT_CWD: dir },
    encoding: "utf8",
  }).stderr.trim();
  assert.match(elsewhere, new RegExp(`^${dir}/(empty|other)\\.gpx: GPX has no track points$`));
});
