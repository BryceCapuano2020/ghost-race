import { readFile } from "node:fs/promises";
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPage } from "../src/render.ts";
import type { Race } from "../src/types.ts";

const race: Race = { you: { year: 2001, points: [] }, ghosts: [{ year: 2000, points: [], gaps: [{ d: 0, s: 0 }] }] };

test("inlines the race into the template", () => {
  assert.equal(renderPage("const race = /*RACE*/null;", race), `const race = ${JSON.stringify(race)};`);
});

test("refuses a template without the slot", () => {
  assert.throws(() => renderPage("<html>", race));
});

test("the page shows miles", async () => {
  const page = await readFile(new URL("../src/page.html", import.meta.url), "utf8");
  assert.doesNotMatch(page, /\bkm\b|perKm/i);
});
