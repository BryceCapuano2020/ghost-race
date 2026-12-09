import { mkdir, readFile, writeFile } from "node:fs/promises";
import { parseGpx } from "./gpx.ts";
import { buildRace } from "./race.ts";
import { renderPage } from "./render.ts";

const [nowPath, pastPath] = process.argv.slice(2);

try {
  if (!nowPath || !pastPath) throw new Error("Usage: npm run race -- data/now.gpx data/past.gpx");
  const [now, past] = await Promise.all(
    [nowPath, pastPath].map(async (path) => parseGpx(await readFile(path, "utf8"))),
  );
  const template = await readFile(new URL("page.html", import.meta.url), "utf8");
  await mkdir("out", { recursive: true });
  await writeFile("out/race.html", renderPage(template, buildRace(now!, past!)));
  console.log("out/race.html");
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
