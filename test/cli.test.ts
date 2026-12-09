import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "ghost-race-"));
writeFileSync(join(dir, "empty.gpx"), "<gpx></gpx>");
writeFileSync(join(dir, "other.gpx"), "<gpx></gpx>");
const spawnRace = (...args: string[]) =>
  spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli, ...args], {
    cwd: dir,
    env: { ...process.env, INIT_CWD: dir },
    encoding: "utf8",
  });
const race = (...args: string[]) => spawnRace(...args).stderr.trim();

test("requires two distinct paths", () => {
  assert.match(race("empty.gpx"), /^Usage/);
  assert.match(race("empty.gpx", "./empty.gpx"), /^Usage/);
});

test("resolves paths where npm was run and names the bad file", () => {
  const elsewhere = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli, "empty.gpx", "other.gpx"], {
    env: { ...process.env, INIT_CWD: dir },
    encoding: "utf8",
  }).stderr.trim();
  assert.match(elsewhere, new RegExp(`^${dir}/(empty|other)\\.gpx: GPX has no track points$`));
});

function writeRun(name: string, year: number, northwards = false) {
  const points = Array.from({ length: 301 }, (_, i) => {
    const gone = (i * 3) / 111195;
    const time = new Date(Date.UTC(year, 0, 1, 0, 0, i)).toISOString();
    return `<trkpt lat="${10 + (northwards ? gone : 0)}" lon="${10 + (northwards ? 0 : gone)}"><time>${time}</time></trkpt>`;
  });
  writeFileSync(join(dir, name), `<gpx><trk><trkseg>${points.join("")}</trkseg></trk></gpx>`);
}

test("the newest run is you and skipped files are named", () => {
  writeRun("old.gpx", 2001);
  writeRun("newest.gpx", 2003);
  writeRun("north.gpx", 2002, true);
  const stderr = race("old.gpx", "north.gpx", "newest.gpx");
  assert.match(stderr, /^north\.gpx: Not the same route[^\n]*$/);
  assert.match(readFileSync(join(dir, "out/race.html"), "utf8"), /\{"you":\{"year":2003,/);
});

test("names every skipped file when none can race", () => {
  assert.match(race("newest.gpx", "north.gpx"), /^north\.gpx: Not the same route[^\n]*$/);
});

test("says which file is you even when it is the odd course", () => {
  writeRun("odd.gpx", 2004, true);
  const { stdout, stderr } = spawnRace("old.gpx", "newest.gpx", "odd.gpx");
  assert.match(stdout, /^You: odd\.gpx$/m);
  assert.match(stderr, /^newest\.gpx: Not the same route/);
});
