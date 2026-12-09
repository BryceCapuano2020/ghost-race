import { metres } from "./gpx.ts";
import type { Gap, Point, Race, Run } from "./types.ts";

const STOP_S = 10;
const STOP_RADIUS_M = 5;
const STOP_SPEED = 1;

function removeStops({ year, points }: Run): Run {
  const out: Point[] = [{ ...points[0], t: 0, d: 0 }];
  let i = 0;
  while (i < points.length - 1) {
    let j = i + 1;
    while (j + 1 < points.length && metres(points[i], points[j]) <= STOP_RADIUS_M && metres(points[i], points[j + 1]) <= STOP_RADIUS_M) j++;
    let dt = points[j].t - points[i].t;
    const stopped = dt > STOP_S && metres(points[i], points[j]) < Math.max(STOP_RADIUS_M, dt * STOP_SPEED);
    if (stopped) dt = 1;
    else {
      j = i + 1;
      dt = points[j].t - points[i].t;
    }
    const prev = out[out.length - 1];
    out.push({ ...points[j], t: prev.t + dt, d: prev.d + metres(prev, points[j]) });
    i = j;
  }
  return { year, points: out };
}

function snap(course: Point[], p: Point, from: number, to: number) {
  let best = { off: Infinity, d: from, lat: p.lat, lon: p.lon };
  const shrink = Math.cos((p.lat * Math.PI) / 180);
  for (let i = 1; i < course.length; i++) {
    const a = course[i - 1];
    const b = course[i];
    if (b.d < from || a.d > to || b.d === a.d) continue;
    const x = (b.lon - a.lon) * shrink;
    const y = b.lat - a.lat;
    const along = ((p.lon - a.lon) * shrink * x + (p.lat - a.lat) * y) / (x * x + y * y);
    const lowest = Math.max(0, (from - a.d) / (b.d - a.d));
    const highest = Math.min(1, (to - a.d) / (b.d - a.d));
    const f = Math.min(highest, Math.max(lowest, along));
    const at = { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f };
    const off = metres(p, at);
    if (off < best.off) best = { off, d: a.d + (b.d - a.d) * f, ...at };
  }
  return best;
}

function project(course: Point[], past: Point[]) {
  const end = course[course.length - 1];
  const points: Point[] = [];
  const offs: number[] = [];
  let reached = 0;
  let onCourseAt = 0;
  for (const p of past) {
    const ahead = Math.min(500, 30 + 2 * (p.d - onCourseAt));
    const { off, d, lat, lon } = snap(course, p, reached, reached + ahead);
    if (off <= 25) onCourseAt = p.d;
    reached = d;
    offs.push(off);
    points.push({ ...p, d, lat, lon });
    if (d >= end.d - 0.5) break;
  }
  const last = points[points.length - 1];
  const progress = last.d / end.d;
  const t = last.t + (last.t / last.d) * (end.d - last.d);
  const finish = { ...last, d: end.d, lat: end.lat, lon: end.lon };
  if (end.d - last.d < 0.5) points[points.length - 1] = finish;
  else points.push({ ...finish, t });
  return { points, offs: offs.sort((a, b) => a - b), progress };
}

function timeAt(points: Point[], d: number): number {
  const i = points.findIndex((p) => p.d >= d);
  if (i <= 0) return points[0].t;
  const a = points[i - 1];
  const b = points[i];
  return a.t + ((b.t - a.t) * (d - a.d)) / (b.d - a.d);
}

export function buildRace(now: Run, past: Run): Race {
  const apart = metres(now.points[0], past.points[0]);
  if (apart > 150) throw new Error(`Not the same route: starts are ${Math.round(apart)} m apart (limit 150 m).`);
  const [a, b] = [now, past].map((r) => r.points[r.points.length - 1].d);
  const differ = Math.abs(a - b) / a;
  if (differ > 0.05) throw new Error(`Not the same route: total distance differs by ${(differ * 100).toFixed(1)}% (limit 5%).`);

  const course = removeStops(now);
  const ghost = removeStops(past);
  const { points, offs, progress } = project(course.points, ghost.points);
  const off = offs[Math.floor(offs.length * 0.9)];
  if (off > 50) throw new Error(`Not the same route: past run strays ${Math.round(off)} m off the course.`);
  if (progress < 0.95) throw new Error(`Not the same route: past run follows only ${Math.round(progress * 100)}% of the course.`);

  const end = course.points[course.points.length - 1].d;
  const marks = Array.from({ length: Math.ceil(end / 20) }, (_, i) => i * 20).concat(end);
  const gaps: Gap[] = marks.map((d) => ({ d, s: timeAt(points, d) - timeAt(course.points, d) }));
  return { now: course, past: { year: ghost.year, points }, gaps };
}
