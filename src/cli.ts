import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { parseGpx } from "./gpx.ts";
import { buildRace } from "./race.ts";
import { renderPage } from "./render.ts";

const launchedFrom = process.env.INIT_CWD ?? process.cwd();
const files = [...new Set(process.argv.slice(2).map((path) => resolve(launchedFrom, path)))];

async function readRun(file: string) {
  const text = await readFile(file, "utf8");
  try {
    return parseGpx(text);
  } catch (error) {
    throw new Error(`${file}: ${(error as Error).message}`);
  }
}

try {
  if (files.length < 2) throw new Error("Usage: npm run race -- data/you.gpx data/ghost.gpx [more.gpx]");
  const loaded = await Promise.all(files.map(async (file) => ({ name: basename(file), run: await readRun(file) })));
  loaded.sort((a, b) => b.run.started - a.run.started);
  console.log(`You: ${loaded[0].name}`);
  const { race, skipped } = buildRace(loaded.map((l) => l.run));
  for (const { index, reason } of skipped) console.error(`${loaded[index].name}: ${reason}`);
  if (race) {
    const template = await readFile(new URL("page.html", import.meta.url), "utf8");
    await mkdir("out", { recursive: true });
    await writeFile("out/race.html", renderPage(template, race));
    console.log("out/race.html");
  } else process.exitCode = 1;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
