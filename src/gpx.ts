import type { Point, Run } from "./types.ts";

export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function parseGpx(text: string): Run & { started: number } {
  const points: Point[] = [];
  let start: Date | undefined;
  let ele: number | undefined;
  let unknownEle = 0;
  const track = text.replace(/<!--[\s\S]*?-->/g, "");
  for (const [, attrs, body] of track.matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)) {
    if (body === undefined) continue;
    const attr = (name: string) => Number(attrs.match(new RegExp(`\\b${name}=["']([^"']+)`))?.[1]);
    const tag = (name: string) => body.match(new RegExp(`<${name}>\\s*([^<]+?)\\s*<`))?.[1];
    const here = { lat: attr("lat"), lon: attr("lon") };
    if (!Number.isFinite(here.lat) || !Number.isFinite(here.lon)) continue;
    const time = new Date(tag("time") ?? "");
    if (Number.isNaN(time.getTime())) throw new Error("GPX track point has no time");
    start ??= time;
    const t = (time.getTime() - start.getTime()) / 1000;
    const prev = points.at(-1);
    if (prev && t < prev.t) continue;
    const read = Number(tag("ele"));
    if (Number.isFinite(read)) {
      if (ele === undefined) for (; unknownEle < points.length; unknownEle++) points[unknownEle].ele = read;
      ele = read;
    }
    const hr = tag("(?:[\\w-]+:)?hr");
    points.push({
      t,
      d: prev ? prev.d + metres(prev, here) : 0,
      ...here,
      ele: ele ?? 0,
      ...(hr ? { hr: Number(hr) } : {}),
    });
  }
  if (!start) throw new Error("GPX has no track points");
  return { year: start.getUTCFullYear(), started: start.getTime(), points };
}
