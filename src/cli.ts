import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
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
  if (files.length < 2) throw new Error("Usage: npm run race -- data/now.gpx data/past.gpx");
  const [now, past] = await Promise.all(files.slice(0, 2).map(readRun));
  const template = await readFile(new URL("page.html", import.meta.url), "utf8");
  await mkdir("out", { recursive: true });
  await writeFile("out/race.html", renderPage(template, buildRace(now!, past!)));
  console.log("out/race.html");
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
