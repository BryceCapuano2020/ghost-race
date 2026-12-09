import { metres } from "./gpx.ts";
import type { Gap, Point, Race, Run } from "./types.ts";

const MIN_RUN_M = 100;
const SPIKE_M = 50;
const SPIKE_SPEED = 12;
const STOP_S = 10;
const STOP_INTERVALS = 1.5;
const STOP_RADIUS_M = 5;
const STOP_SPEED = 1;
const MAX_START_APART_M = 150;
const LEAD_IN_M = 200;
const DIRECT_MATCH_M = 200;
const MAX_DISTANCE_DIFFERENCE = 0.05;
const OFF_COURSE_M = 40;
const HEADING_M = 10;
const SLACK_M = 5;
const MAX_STRETCH = 1.5;
const MIN_STRETCH = 0.4;
const SEARCH_M = 600;
const MIN_FOLLOWED = 0.75;
const MIN_FINISHED = 0.95;
const GAP_EVERY_M = 20;

type Position = { lat: number; lon: number };

const isSpike = (p: Point, i: number, all: Point[]) => {
  const jumps = (a: Point, b: Point) => metres(a, b) > Math.max(SPIKE_M, SPIKE_SPEED * (b.t - a.t));
  return i > 0 && i < all.length - 1 && jumps(all[i - 1], p) && jumps(p, all[i + 1]) && !jumps(all[i - 1], all[i + 1]);
};

function dropSpikes(points: Point[]): Point[] {
  let excess = 0;
  return points.flatMap((p, i) => {
    if (!isSpike(p, i, points)) return [{ ...p, d: p.d - excess }];
    excess += points[i + 1].d - points[i - 1].d - metres(points[i - 1], points[i + 1]);
    return [];
  });
}

function removeStops(points: Point[]): Point[] {
  const intervals = points.slice(1).map((p, i) => p.t - points[i].t).sort((a, b) => a - b);
  const longestSample = Math.max(STOP_S, STOP_INTERVALS * intervals[Math.floor(intervals.length / 2)]);
  const legs: { to: Point; s: number; m: number; stopped: boolean }[] = [];
  let i = 0;
  while (i < points.length - 1) {
    const from = points[i];
    const near = (p: Point) => metres(from, p) <= STOP_RADIUS_M;
    let j = i + 1;
    while (j + 1 < points.length && near(points[j]) && near(points[j + 1])) j++;
    const s = points[j].t - from.t;
    const stopped = s > longestSample && metres(from, points[j]) < Math.max(STOP_RADIUS_M, s * STOP_SPEED);
    if (!stopped) j = i + 1;
    legs.push({ to: points[j], s: points[j].t - from.t, m: stopped ? metres(from, points[j]) : points[j].d - from.d, stopped });
    i = j;
  }
  const moving = legs.filter((leg) => !leg.stopped);
  const speed = moving.reduce((sum, leg) => sum + leg.m, 0) / moving.reduce((sum, leg) => sum + leg.s, 0) || STOP_SPEED;
  const out: Point[] = [{ ...points[0], t: 0, d: 0 }];
  for (const { to, s, m, stopped } of legs) {
    const prev = out[out.length - 1];
    out.push({ ...to, t: prev.t + (stopped ? Math.min(s, Math.max(1, m / speed)) : s), d: prev.d + m });
  }
  return out;
}

function clean({ points }: Run, owner: "Your" | "The ghost"): Point[] {
  const out = points.length > 1 ? removeStops(dropSpikes(points)) : points;
  const length = out.at(-1)?.d ?? 0;
  if (length < MIN_RUN_M) throw new Error(`${owner} run is too short to race: ${Math.round(length)} m (need ${MIN_RUN_M} m).`);
  return out;
}

const mix = (a: number, b: number, f: number) => a + (b - a) * f;

function headingAt(points: Point[], i: number): Position {
  let back = i - 1;
  while (back > 0 && points[i].d - points[back].d < HEADING_M) back--;
  return { lat: points[i].lat - points[back].lat, lon: points[i].lon - points[back].lon };
}

function snap(course: Point[], p: Position, first: number, from: number, to: number, heading?: Position) {
  let best: (Position & { off: number; d: number; i: number }) | undefined;
  const shrink = Math.cos((p.lat * Math.PI) / 180);
  for (let i = first; i < course.length && course[i - 1].d <= to; i++) {
    const a = course[i - 1];
    const b = course[i];
    if (b.d < from || b.d === a.d) continue;
    const x = (b.lon - a.lon) * shrink;
    const y = b.lat - a.lat;
    if (heading) {
      const courseHeading = headingAt(course, i);
      if (heading.lon * courseHeading.lon * shrink * shrink + heading.lat * courseHeading.lat < 0) continue;
    }
    const along = ((p.lon - a.lon) * shrink * x + (p.lat - a.lat) * y) / (x * x + y * y);
    const lowest = Math.max(0, (from - a.d) / (b.d - a.d));
    const highest = Math.min(1, (to - a.d) / (b.d - a.d));
    const f = Math.min(highest, Math.max(lowest, along));
    const at = { lat: mix(a.lat, b.lat, f), lon: mix(a.lon, b.lon, f) };
    const off = metres(p, at);
    if (!best || off < best.off) best = { off, d: mix(a.d, b.d, f), i, ...at };
  }
  return best;
}

function findCourseJoin(points: Point[], start: Position) {
  const joins = snap(points, start, 1, 0, LEAD_IN_M);
  return joins && joins.off <= OFF_COURSE_M && joins.d > 0 ? joins : undefined;
}

function skipLeadIn(points: Point[], start: Position): Point[] {
  const joins = findCourseJoin(points, start);
  if (!joins) return points;
  const a = points[joins.i - 1];
  const b = points[joins.i];
  const f = (joins.d - a.d) / (b.d - a.d);
  const t = mix(a.t, b.t, f);
  const first = { ...b, t, d: joins.d, lat: joins.lat, lon: joins.lon, ele: mix(a.ele, b.ele, f) };
  return [first, ...points.slice(joins.i).filter((p) => p.d > joins.d)].map((p) => ({ ...p, t: p.t - t, d: p.d - joins.d }));
}

function project(course: Point[], ghost: Point[]) {
  const end = course[course.length - 1];
  const points: Point[] = [{ ...ghost[0], d: 0, lat: course[0].lat, lon: course[0].lon }];
  let anchor = { i: 0, d: 0 };
  let segment = 1;
  let followed = 0;

  const spreadTo = (i: number, d: number) => {
    const gone = ghost[i].d - ghost[anchor.i].d;
    let s = segment;
    for (let k = anchor.i + 1; k <= i; k++) {
      const at = gone ? mix(anchor.d, d, (ghost[k].d - ghost[anchor.i].d) / gone) : d;
      while (s < course.length - 1 && course[s].d < at) s++;
      const a = course[s - 1];
      const b = course[s];
      const f = b.d === a.d ? 1 : (at - a.d) / (b.d - a.d);
      points.push({ ...ghost[k], d: at, lat: mix(a.lat, b.lat, f), lon: mix(a.lon, b.lon, f) });
    }
  };

  for (let i = 1; i < ghost.length && anchor.d < end.d - 0.5; i++) {
    const p = ghost[i];
    const gone = p.d - ghost[anchor.i].d;
    const from = anchor.d + Math.max(0, gone - SEARCH_M);
    const to = anchor.d + Math.min(SLACK_M + MAX_STRETCH * gone, gone + SEARCH_M);
    while (segment < course.length - 1 && course[segment].d < from) segment++;
    const match = snap(course, p, segment, from, to, headingAt(ghost, i));
    if (!match || match.off > OFF_COURSE_M) continue;
    const advance = match.d - anchor.d;
    const beyondSearch = match.d >= to && to < end.d;
    if (beyondSearch || advance <= 0 || advance < MIN_STRETCH * gone) continue;
    if (i === anchor.i + 1 || gone <= DIRECT_MATCH_M) followed += advance;
    spreadTo(i, match.d);
    points[i] = { ...p, d: match.d, lat: match.lat, lon: match.lon };
    anchor = { i, d: match.d };
    segment = match.i;
  }

  if (anchor.d < end.d - 0.5) {
    const tail = ghost.length - 1;
    spreadTo(tail, Math.min(end.d, anchor.d + ghost[tail].d - ghost[anchor.i].d));
  }
  const last = points[points.length - 1];
  const finished = last.d / end.d;
  const finish = { ...last, d: end.d, lat: end.lat, lon: end.lon };
  if (end.d - last.d < 0.5) points[points.length - 1] = finish;
  else points.push({ ...finish, t: last.t + (last.t / last.d) * (end.d - last.d) });
  return { points, followed: followed / end.d, finished };
}

function timesAt(points: Point[], marks: number[]): number[] {
  let i = 0;
  return marks.map((d) => {
    while (i < points.length - 1 && points[i].d < d) i++;
    if (i === 0) return points[0].t;
    const a = points[i - 1];
    const b = points[i];
    return mix(a.t, b.t, (d - a.d) / (b.d - a.d));
  });
}

const percent = (share: number) => `${Math.round(share * 100)}%`;

function findSharedStart(you: Point[], ghosts: Point[][]): Point {
  let furthest = { start: you[0], d: 0 };
  for (const [start] of ghosts) {
    const d = findCourseJoin(you, start)?.d ?? 0;
    if (d > furthest.d) furthest = { start, d };
  }
  return furthest.start;
}

function alignGhost(you: Point[], course: Point[], ghost: Point[], start: Point) {
  const apart = metres(you[0], ghost[0]);
  if (apart > MAX_START_APART_M)
    throw new Error(`Not the same route: starts are ${Math.round(apart)} m apart (limit ${MAX_START_APART_M} m).`);
  const trimmed = skipLeadIn(ghost, start);
  const end = course[course.length - 1].d;
  const ghostEnd = trimmed[trimmed.length - 1].d;
  const distanceMismatch = Math.abs(end - ghostEnd) / Math.max(end, ghostEnd);
  if (distanceMismatch > MAX_DISTANCE_DIFFERENCE)
    throw new Error(`Not the same route: total distance differs by ${(distanceMismatch * 100).toFixed(1)}% (limit ${percent(MAX_DISTANCE_DIFFERENCE)}).`);

  const { points, followed, finished } = project(course, trimmed);
  if (followed < MIN_FOLLOWED || finished < MIN_FINISHED)
    throw new Error(`Not the same route: ghost run follows only ${percent(Math.min(followed, finished))} of the course.`);

  const marks = Array.from({ length: Math.ceil(end / GAP_EVERY_M) }, (_, i) => i * GAP_EVERY_M).concat(end);
  const yourTimes = timesAt(course, marks);
  const gaps: Gap[] = timesAt(points, marks).map((t, i) => ({ d: marks[i], s: t - yourTimes[i] }));
  return { points, gaps };
}

type Skipped = { index: number; reason: string };
type Entrant = { index: number; year: number; points: Point[] };

const finishTime = ({ points }: Run) => points[points.length - 1].t;

export function buildRace(runs: Run[]): { race: Race | undefined; skipped: Skipped[] } {
  const [yourRun, ...ghostRuns] = runs;
  const you = clean(yourRun, "Your");
  const skipped: Skipped[] = [];
  const unlessSkipped = <T>(index: number, attempt: () => T): T[] => {
    try {
      return [attempt()];
    } catch (error) {
      skipped.push({ index, reason: (error as Error).message });
      return [];
    }
  };

  const alignFrom = (start: Point, entrants: Entrant[]) => {
    const course = skipLeadIn(you, start);
    const aligned = entrants.flatMap((entrant) =>
      unlessSkipped(entrant.index, () => ({ ...entrant, ghost: { year: entrant.year, ...alignGhost(you, course, entrant.points, start) } })),
    );
    return { course, aligned };
  };
  const sharedStart = (entrants: Entrant[]) => findSharedStart(you, entrants.map((entrant) => entrant.points));

  const raceAmong = (entrants: Entrant[]): Race | undefined => {
    if (!entrants.length) return;
    const { course, aligned } = alignFrom(sharedStart(entrants), entrants);
    if (aligned.length < entrants.length) return raceAmong(aligned);
    const ghosts = aligned.map((entrant) => entrant.ghost).sort((a, b) => finishTime(a) - finishTime(b));
    return { you: { year: yourRun.year, points: course }, ghosts };
  };

  const entrants = ghostRuns.flatMap((run, i) =>
    unlessSkipped(i + 1, (): Entrant => ({ index: i + 1, year: run.year, points: clean(run, "The ghost") })),
  );
  const onRoute = entrants.flatMap((entrant) => alignFrom(sharedStart([entrant]), [entrant]).aligned);
  const race = raceAmong(onRoute);
  return { race, skipped: skipped.sort((a, b) => a.index - b.index) };
}
