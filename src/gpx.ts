import type { Point, Run } from "./types.ts";

export function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function parseGpx(text: string): Run {
  const points: Point[] = [];
  let start: Date | undefined;
  for (const [, attrs, body] of text.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
    const attr = (name: string) => Number(attrs.match(new RegExp(`\\b${name}=["']([^"']*)`))?.[1]);
    const tag = (name: string) => body.match(new RegExp(`<${name}>\\s*([^<]*?)\\s*<`))?.[1];
    const time = new Date(tag("time") ?? "");
    const here = { lat: attr("lat"), lon: attr("lon") };
    if (Number.isNaN(time.getTime())) throw new Error("GPX track point has no time");
    start ??= time;
    const prev = points.at(-1);
    const hr = tag("gpxtpx:hr");
    points.push({
      t: (time.getTime() - start.getTime()) / 1000,
      d: prev ? prev.d + metres(prev, here) : 0,
      ...here,
      ele: Number(tag("ele") ?? 0),
      ...(hr ? { hr: Number(hr) } : {}),
    });
  }
  if (!start) throw new Error("GPX has no track points");
  return { year: start.getUTCFullYear(), points };
}
