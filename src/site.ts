import { copyFile, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseGpx } from "./gpx.ts";
import { buildRace } from "./race.ts";
import { renderPage } from "./render.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = (path: string) => join(root, path);

async function demoPage(demoDir: string, template: string) {
  const names = (await readdir(demoDir).catch(() => [])).filter((name) => name.endsWith(".gpx"));
  const runs = await Promise.all(names.map(async (name) => parseGpx(await readFile(join(demoDir, name), "utf8"))));
  if (runs.length < 2) return;
  const withoutHeartRate = runs
    .sort((a, b) => b.started - a.started)
    .map((run) => ({ ...run, points: run.points.map(({ hr, ...point }) => point) }));
  const { race } = buildRace(withoutHeartRate);
  return race && renderPage(template, race);
}

export async function buildSite(outDir: string, demoDir = source("data/demo")) {
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const name of ["index.html", "drop.js", "llms.txt"]) await copyFile(source(`web/${name}`), join(outDir, name));
  for (const name of ["gpx", "race", "render"]) {
    const code = stripTypeScriptTypes(await readFile(source(`src/${name}.ts`), "utf8"));
    await writeFile(join(outDir, `${name}.js`), code.replaceAll('.ts";', '.js";'));
  }
  await writeFile(join(outDir, "package.json"), '{"type":"module"}\n');
  await copyFile(source("src/page.html"), join(outDir, "page.html"));
  const demo = await demoPage(demoDir, await readFile(source("src/page.html"), "utf8"));
  if (demo) await writeFile(join(outDir, "demo.html"), demo);
  return { hasDemo: Boolean(demo) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { hasDemo } = await buildSite(source("out/site"));
  console.log(hasDemo ? "out/site" : "out/site (no demo: put GPX files in data/demo)");
}
