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

type Skipped = { index: number; reason: string };
let names: string[] = [];
const report = (skipped: Skipped[]) => {
  for (const { index, reason } of skipped) console.error(`${names[index]}: ${reason}`);
};

try {
  if (files.length < 2) throw new Error("Usage: npm run race -- data/now.gpx data/past.gpx [more.gpx]");
  const loaded = await Promise.all(files.map(async (file) => ({ name: basename(file), run: await readRun(file) })));
  loaded.sort((a, b) => b.run.started - a.run.started);
  names = loaded.map((l) => l.name);
  const { race, skipped } = buildRace(loaded.map((l) => l.run));
  report(skipped);
  const template = await readFile(new URL("page.html", import.meta.url), "utf8");
  await mkdir("out", { recursive: true });
  await writeFile("out/race.html", renderPage(template, race));
  console.log("out/race.html");
} catch (error) {
  const { skipped, message } = error as Error & { skipped?: Skipped[] };
  if (skipped) report(skipped);
  else console.error(message);
  process.exitCode = 1;
}
