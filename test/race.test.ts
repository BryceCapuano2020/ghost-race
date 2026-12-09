import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRace } from "../src/race.ts";
import { metres } from "../src/gpx.ts";
import type { Run } from "../src/types.ts";

type XY = [number, number];
const metresPerDegLat = 111195;
const metresPerDegLon = metresPerDegLat * Math.cos((10 * Math.PI) / 180);

function run(corners: XY[], speed: number, { noise = 0, step = 3 } = {}): Run {
  const xy: XY[] = [corners[0]];
  for (let i = 1; i < corners.length; i++) {
    const [ax, ay] = corners[i - 1];
    const [bx, by] = corners[i];
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (speed * step));
    for (let k = 1; k <= n; k++) xy.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  let d = 0;
  let t = 0;
  const points = xy.map(([x, y], i) => {
    const leg = i ? Math.hypot(x - xy[i - 1][0], y - xy[i - 1][1]) : 0;
    d += leg;
    t += leg / speed;
    const wobble = i % 2 ? noise : -noise;
    return { t, d, lat: 10 + (y + wobble) / metresPerDegLat, lon: 10 + (x + wobble) / metresPerDegLon, ele: 0 };
  });
  return { year: 2001, points };
}

const line: XY[] = [[0, 0], [1000, 0]];
const loop: XY[] = [[0, 0], [500, 0], [500, 500], [0, 500], [0, 0]];
const outAndBack: XY[] = [[0, 0], [800, 0], [0, 0]];
const lollipop: XY[] = [[0, 0], [300, 0], [600, 0], [600, 300], [300, 300], [300, 0], [0, 0]];
const last = <T>(a: T[]) => a[a.length - 1];
function duel(yours: Run, theirs: Run) {
  const { race, skipped } = buildRace([yours, theirs]);
  if (!race) throw new Error(skipped[0].reason);
  return { you: race.you, ghost: race.ghosts[0], gaps: race.ghosts[0].gaps };
}

function assertSteadyRace(course: XY[], length: number) {
  const race = duel(run(course, 4), run(course, 5, { noise: 4 }));
  const end = last(race.you.points).d;
  assert.equal(last(race.ghost.points).d, end);
  assert.equal(last(race.gaps).d, end);
  assert.ok(race.ghost.points.every((p, i, a) => !i || p.d >= a[i - 1].d));
  for (const g of race.gaps) assert.ok(Math.abs(g.s - (g.d / 5 - g.d / 4)) < 4, `${g.d} ${g.s}`);
  assert.ok(Math.abs(last(race.gaps).s - (length / 5 - length / 4)) < 3);
}

test("straight course gives a gap every 20 m plus the finish", () => {
  const race = duel(run(line, 5), run(line, 4));
  assert.deepEqual(race.gaps.slice(0, 3).map((g) => g.d), [0, 20, 40]);
  assert.equal(last(race.gaps).d, last(race.you.points).d);
  assert.ok(Math.abs(last(race.gaps).s - 50) < 1);
});

test("loop does not jump from start to finish", () => assertSteadyRace(loop, 2000));
test("out and back does not jump between legs", () => assertSteadyRace(outAndBack, 1600));
test("lollipop does not jump at the junction", () => assertSteadyRace(lollipop, 1800));

test("turning around a little early still finishes", () => {
  const race = duel(run(outAndBack, 4), run([[0, 0], [780, 0], [0, 0]], 4));
  assert.equal(last(race.ghost.points).d, last(race.you.points).d);
  assert.ok(Math.abs(last(race.gaps).s) < 15);
});

test("ghost points are snapped onto the course", () => {
  const race = duel(run(line, 4), run(line, 4, { noise: 6 }));
  for (const p of race.ghost.points) assert.ok(Math.abs(p.lat - 10) < 1e-6);
});

function withStop(base: Run, at: number, seconds: number, samples: number): Run {
  const p = base.points;
  const stopped = Array.from({ length: samples }, (_, i) => ({ ...p[at], t: p[at].t + (seconds * (i + 1)) / samples }));
  return { ...base, points: [...p.slice(0, at + 1), ...stopped, ...p.slice(at + 1).map((q) => ({ ...q, t: q.t + seconds }))] };
}

for (const [name, samples] of [["recorded stop", 60], ["auto-pause jump", 1]] as const) {
  test(`removes a ${name}`, () => {
    const race = duel(withStop(run(line, 4), 20, 60, samples), run(line, 4));
    assert.equal(race.you.points[0].t, 0);
    assert.ok(Math.abs(last(race.you.points).t - 250) < 5);
    assert.ok(Math.abs(last(race.gaps).s) < 5);
  });
}

test("keeps sparse samples while moving", () => {
  const race = duel(run(line, 4, { step: 15 }), run(line, 4));
  assert.ok(Math.abs(last(race.you.points).t - 250) < 1);
});

test("refuses a far start", () => {
  assert.throws(() => duel(run(line, 4), run([[0, 200], [1000, 200]], 4)), /start/);
});

test("refuses different distances", () => {
  assert.throws(() => duel(run(line, 4), run([[0, 0], [1200, 0]], 4)), /distance/);
});

test("refuses a different route of the same length", () => {
  assert.throws(() => duel(run(line, 4), run([[0, 0], [0, 1000]], 4)), /route/);
});

test("refuses a reversed loop", () => {
  assert.throws(() => duel(run(loop, 4), run([...loop].reverse(), 4)), /route|course/);
});

function track(samples: [number, number, number][]): Run {
  let d = 0;
  const points = samples.map(([x, y, t], i) => {
    if (i) d += Math.hypot(x - samples[i - 1][0], y - samples[i - 1][1]);
    return { t, d, lat: 10 + y / metresPerDegLat, lon: 10 + x / metresPerDegLon, ele: 0 };
  });
  return { year: 2001, points };
}
const seconds = (n: number, at: (i: number) => [number, number, number]) => Array.from({ length: n }, (_, i) => at(i));
const long: XY[] = [[0, 0], [3000, 0]];
const finalGap = (you: Run, ghost: Run) => last(duel(you, ghost).gaps).s;
const worstGap = (you: Run, ghost: Run) => Math.max(...duel(you, ghost).gaps.map((g) => Math.abs(g.s)));
const fastest = (points: Run["points"]) => Math.max(...points.slice(1).map((p, i) => (p.d - points[i].d) / (p.t - points[i].t || 1)));

test("standing jitter does not fail the distance check", () => {
  const jittery = track([
    ...seconds(501, (i) => [i * 3, 0, i]),
    ...seconds(120, (i) => [1500 + (i % 2 ? 1.5 : -1.5), i % 2 ? 1 : -1, 501 + i]),
    ...seconds(500, (i) => [1503 + i * 3, 0, 621 + i]),
  ]);
  assert.doesNotThrow(() => duel(run(long, 3), jittery));
});

test("the distance check is the same in both directions", () => {
  const longer = run([[0, 0], [1052, 0]], 4);
  assert.doesNotThrow(() => duel(run(line, 4), longer));
  assert.doesNotThrow(() => duel(longer, run(line, 4)));
});

test("sparse samples across a turnaround are not a stop", () => {
  const sparse = track(seconds(68, (i) => [1507.5 - Math.abs(1507.5 - i * 45), 0, i * 15]));
  const race = duel(sparse, run([[0, 0], [1507.5, 0], [0, 0]], 3));
  assert.ok(Math.abs(last(race.you.points).t - 1005) < 3);
});

test("a slow walk with sparse samples is not a stop", () => {
  assert.ok(Math.abs(finalGap(run(long, 0.9, { step: 15 }), run(long, 0.9))) < 5);
});

test("a slow hole is charged for the metres it covered", () => {
  const paused = track([...seconds(501, (i) => [i * 3, 0, i]), ...seconds(467, (i) => [1600 + i * 3, 0, 667 + i])]);
  assert.ok(Math.abs(finalGap(run(long, 3), paused)) < 3);
});

test("a long hole at running pace keeps its real time", () => {
  const holed = track(seconds(1001, (i) => [i * 3, 0, i]).filter((_, i) => i < 100 || i > 300));
  assert.ok(worstGap(run(long, 3), holed) < 3);
});

test("a single teleport spike is dropped", () => {
  const spiked = track(seconds(1001, (i) => (i === 500 ? [1800, 200, i] : [i * 3, 0, i])));
  assert.ok(worstGap(run(long, 3), spiked) < 3);
});

for (const [name, yours, theirs] of [
  ["other side of the block", [[0, 0], [2000, 0], [2000, 100], [2300, 100], [2300, 0], [4000, 0]], [[0, 0], [2000, 0], [2000, -100], [2300, -100], [2300, 0], [4000, 0]]],
  ["a different last street", [[0, 0], [3850, 0], [3850, 100], [4000, 100]], [[0, 0], [3850, 0], [3850, -90], [4000, -90]]],
  ["an early turnaround", [[0, 0], [4000, 0], [0, 0]], [[0, 0], [3800, 0], [0, 0]]],
  ["a late turnaround", [[0, 0], [3800, 0], [0, 0]], [[0, 0], [4000, 0], [0, 0]]],
  ["a late turnaround across the road", [[0, 0], [800, 0], [800, 10], [0, 10]], [[0, 0], [600, 0], [600, 35], [780, 35], [780, 10], [0, 10]]],
] as [string, XY[], XY[]][]) {
  test(`the ghost neither freezes nor teleports on ${name}`, () => {
    const ghost = duel(run(yours, 4, { step: 1 }), run(theirs, 4, { step: 1 })).ghost.points;
    assert.ok(fastest(ghost) < 8.5, `${fastest(ghost)}`);
    let since = 0;
    for (const p of ghost) {
      if (p.d - ghost[since].d > 3) since = ghost.indexOf(p);
      assert.ok(p.t - ghost[since].t < 12, `frozen at ${p.d}`);
    }
  });
}

for (const [name, course] of [["line", [[0, 0], [2000, 0]]], ["loop", loop], ["out and back", outAndBack]] as [string, XY[]][]) {
  test(`a run-up before the start of a ${name} is not charged`, () => {
    const early: XY[] = [[-90, 0], ...course];
    if (name === "loop") early.splice(0, 1, [0, 90]);
    for (const [yours, theirs] of [[course, early], [early, course]]) {
      const race = duel(run(yours, 4, { step: 1 }), run(theirs, 4, { step: 1 }));
      assert.ok(Math.max(...race.gaps.map((g) => Math.abs(g.s))) < 3);
      assert.equal(race.you.points[0].t + race.you.points[0].d + race.ghost.points[0].t, 0);
    }
  });
}

for (const [name, points] of [["one point", [[0, 0, 0]]], ["no length", [[0, 0, 0], [0, 0, 60]]]] as [string, [number, number, number][]][]) {
  test(`refuses a run with ${name}`, () => {
    assert.throws(() => duel(track(points), run(line, 4)), /^Error: Your run is too short.*$/);
    assert.throws(() => duel(run(line, 4), track(points)), /^Error: The ghost run is too short.*$/);
  });
}

test("races two 20k point runs quickly", () => {
  const big = () => run([[0, 0], [60000, 0]], 3, { step: 1 });
  const [you, ghost] = [big(), big()];
  const began = performance.now();
  duel(you, ghost);
  assert.ok(performance.now() - began < 2000);
});

const dated = (year: number, base: Run): Run => ({ ...base, year });
const straight = (from: number, speed: number) => run([[from, 0], [2000, 0]], speed, { step: 1 });

test("ghosts are ordered fastest first with gaps on your course", () => {
  const { race, skipped } = buildRace([dated(2004, straight(0, 4)), dated(2003, straight(0, 3)), dated(2002, straight(0, 5))]);
  assert.deepEqual(skipped, []);
  assert.deepEqual(race!.ghosts.map((g) => g.year), [2002, 2003]);
  for (const ghost of race!.ghosts) assert.equal(last(ghost.gaps).d, last(race!.you.points).d);
  assert.ok(last(race!.ghosts[0].gaps).s < 0 && last(race!.ghosts[1].gaps).s > 0);
});

test("every run starts where the one furthest along began", () => {
  const { race } = buildRace([straight(0, 4), straight(40, 4), straight(90, 4), straight(0, 5)]);
  const start = race!.you.points[0];
  assert.ok(Math.abs(last(race!.you.points).d - 1910) < 2);
  for (const { points, gaps, year } of race!.ghosts) {
    assert.equal(points[0].t, 0, `${year}`);
    assert.equal(points[0].d, 0);
    assert.ok(metres(points[0], start) < 1);
    assert.ok(Math.abs(last(points).t - last(points).d / (last(gaps).s < -50 ? 5 : 4)) < 2);
  }
});

test("runs on another course are skipped with their reason and do not move the start", () => {
  const elsewhere = run([[90, 0], [90, 1900]], 4);
  const { race, skipped } = buildRace([straight(0, 4), elsewhere, straight(0, 5), track([[0, 0, 0]])]);
  assert.equal(race!.ghosts.length, 1);
  assert.ok(Math.abs(last(race!.you.points).d - 2000) < 2);
  assert.deepEqual(skipped.map((s) => s.index), [1, 3]);
  assert.match(skipped[0].reason, /route/);
  assert.match(skipped[1].reason, /too short/);
});

test("returns no race and every reason when no ghost remains", () => {
  const far = run([[0, 200], [1000, 200]], 4);
  const { race, skipped } = buildRace([run(line, 4), far, far]);
  assert.equal(race, undefined);
  assert.deepEqual(skipped.map((s) => s.index), [1, 2]);
  assert.match(skipped[0].reason, /start/);
});
