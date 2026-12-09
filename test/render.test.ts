import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPage } from "../src/render.ts";
import type { Race } from "../src/types.ts";

const race: Race = { you: { year: 2001, points: [] }, ghosts: [{ year: 2000, points: [], gaps: [{ d: 0, s: 0 }] }] };

test("inlines the race into the template", () => {
  assert.equal(renderPage("const race = /*RACE*/null;", race), `const race = ${JSON.stringify(race)};`);
});

test("rounds the inlined numbers", () => {
  const point = { t: 1.26, d: 2.34, lat: 10.12345678, lon: -10.98765432, ele: 5.55001, hr: 140 };
  const html = renderPage("/*RACE*/null", { you: { year: 2001, points: [point] }, ghosts: [{ year: 2000, points: [], gaps: [{ d: 0.04, s: -3.16 }] }] });
  const { you, ghosts } = JSON.parse(html);
  assert.deepEqual(you.points[0], { t: 1.3, d: 2.3, lat: 10.123457, lon: -10.987654, ele: 5.6, hr: 140 });
  assert.deepEqual(ghosts[0].gaps[0], { d: 0, s: -3.2 });
});

test("refuses a template without the slot", () => {
  assert.throws(() => renderPage("<html>", race));
});

test("the page shows miles", async () => {
  const page = await readFile(new URL("../src/page.html", import.meta.url), "utf8");
  assert.doesNotMatch(page, /\bkm\b|perKm/i);
});

test("pace averages two minutes and refreshes twice a screen second", async () => {
  const page = await readFile(new URL("../src/page.html", import.meta.url), "utf8");
  const source = page.match(/const paceWindowS[\s\S]*?\nfunction pace[\s\S]*?\n}/)![0];
  const state = { t: 0, speed: 60 };
  const pace = new Function("state", "valueAt", "clock", "metresPerMile", `${source}; return pace;`)(
    state,
    (_: unknown, __: string, t: number) => (t <= 200 ? 3 * t : 600 + 6 * (t - 200)),
    Math.round,
    1609.344,
  );
  const at = (t: number) => ((state.t = t), pace([{ t: 600 }]));
  assert.equal(at(240), Math.round((120 / 480) * 1609.344));
  assert.equal(at(269), at(240));
});
