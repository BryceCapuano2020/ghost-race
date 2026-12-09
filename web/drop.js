import { parseGpx } from "./gpx.js";
import { buildRace } from "./race.js";
import { renderPage } from "./render.js";

function parseNamed({ name, text }) {
  try {
    return { name, run: parseGpx(text) };
  } catch (error) {
    throw new Error(`${name}: ${error.message}`);
  }
}

export function raceFiles(files, template) {
  if (files.length < 2) throw new Error("Drop 2 or more GPX files.");
  const newestFirst = files.map(parseNamed).sort((a, b) => b.run.started - a.run.started);
  const { race, skipped } = buildRace(newestFirst.map((file) => file.run));
  const named = skipped.map(({ index, reason }) => `${newestFirst[index].name}: ${reason}`);
  if (!race) throw new Error(named.join("\n"));
  return { html: renderPage(template, race), skipped: named };
}
