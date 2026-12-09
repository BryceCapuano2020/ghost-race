import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSite } from "../src/site.ts";

const gpx = (year: number, secondsPerPoint: number) =>
  `<gpx><trk><trkseg>${Array.from(
    { length: 200 },
    (_, i) =>
      `<trkpt lat="${10 + i * 0.0001}" lon="10"><time>${new Date(Date.UTC(year, 0, 1) + i * secondsPerPoint * 1000).toISOString()}</time></trkpt>`,
  ).join("")}</trkseg></trk></gpx>`;

test("the built site races two files with browser modules", async () => {
  const site = await mkdtemp(join(tmpdir(), "site-"));
  await buildSite(site);
  const { raceFiles } = await import(pathToFileURL(join(site, "drop.js")).href);
  const template = await readFile(join(site, "page.html"), "utf8");
  const result = raceFiles([{ name: "old.gpx", text: gpx(2000, 4) }, { name: "new.gpx", text: gpx(2001, 3) }], template);
  assert.match(result.html, /const race = \{"you":\{"year":2001/);
  assert.deepEqual(result.skipped, []);
  for (const file of ["index.html", "llms.txt"]) assert.ok((await readFile(join(site, file), "utf8")).length);
});

test("the demo race is built without heart rate", async () => {
  const [site, demo] = await Promise.all([mkdtemp(join(tmpdir(), "site-")), mkdtemp(join(tmpdir(), "demo-"))]);
  const withHeartRate = (text: string) => text.replaceAll("</trkpt>", "<gpxtpx:hr>150</gpxtpx:hr></trkpt>");
  await writeFile(join(demo, "a.gpx"), withHeartRate(gpx(2000, 4)));
  await writeFile(join(demo, "b.gpx"), withHeartRate(gpx(2001, 3)));
  await buildSite(site, demo);
  const page = await readFile(join(site, "demo.html"), "utf8");
  assert.match(page, /const race = \{"you"/);
  assert.doesNotMatch(page, /"hr":/);
});

test("pages carry no emoji", async () => {
  for (const path of ["web/index.html", "web/llms.txt", "src/page.html"]) {
    const text = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
    assert.doesNotMatch(text, /\p{Extended_Pictographic}/u, path);
  }
});

test("page copy has no clipped sentences", async () => {
  const page = await readFile(new URL("../web/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(page.slice(page.indexOf("<body>"), page.indexOf("<script")), />[^<>]*\.\s*</);
});

test("the assistant prompt stops instead of guessing", async () => {
  const prompt = await readFile(new URL("../web/llms.txt", import.meta.url), "utf8");
  assert.match(prompt, /stop and tell me/);
  assert.match(prompt, /heart_rate/);
});
