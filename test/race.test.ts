import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRace } from "../src/race.ts";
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

function assertSteadyRace(course: XY[], length: number) {
  const race = buildRace(run(course, 4), run(course, 5, { noise: 4 }));
  const end = last(race.now.points).d;
  assert.equal(last(race.past.points).d, end);
  assert.equal(last(race.gaps).d, end);
  assert.ok(race.past.points.every((p, i, a) => !i || p.d >= a[i - 1].d));
  for (const g of race.gaps) assert.ok(Math.abs(g.s - (g.d / 5 - g.d / 4)) < 4, `${g.d} ${g.s}`);
  assert.ok(Math.abs(last(race.gaps).s - (length / 5 - length / 4)) < 3);
}

test("straight course gives a gap every 20 m plus the finish", () => {
  const race = buildRace(run(line, 5), run(line, 4));
  assert.deepEqual(race.gaps.slice(0, 3).map((g) => g.d), [0, 20, 40]);
  assert.equal(last(race.gaps).d, last(race.now.points).d);
  assert.ok(Math.abs(last(race.gaps).s - 50) < 1);
});

test("loop does not jump from start to finish", () => assertSteadyRace(loop, 2000));
test("out and back does not jump between legs", () => assertSteadyRace(outAndBack, 1600));
test("lollipop does not jump at the junction", () => assertSteadyRace(lollipop, 1800));

test("turning around a little early still finishes", () => {
  const race = buildRace(run(outAndBack, 4), run([[0, 0], [780, 0], [0, 0]], 4));
  assert.equal(last(race.past.points).d, last(race.now.points).d);
  assert.ok(Math.abs(last(race.gaps).s) < 15);
});

test("past points are snapped onto the course", () => {
  const race = buildRace(run(line, 4), run(line, 4, { noise: 6 }));
  for (const p of race.past.points) assert.ok(Math.abs(p.lat - 10) < 1e-6);
});

function withStop(base: Run, at: number, seconds: number, samples: number): Run {
  const p = base.points;
  const stopped = Array.from({ length: samples }, (_, i) => ({ ...p[at], t: p[at].t + (seconds * (i + 1)) / samples }));
  return { ...base, points: [...p.slice(0, at + 1), ...stopped, ...p.slice(at + 1).map((q) => ({ ...q, t: q.t + seconds }))] };
}

for (const [name, samples] of [["recorded stop", 60], ["auto-pause jump", 1]] as const) {
  test(`removes a ${name}`, () => {
    const race = buildRace(withStop(run(line, 4), 20, 60, samples), run(line, 4));
    assert.equal(race.now.points[0].t, 0);
    assert.ok(Math.abs(last(race.now.points).t - 250) < 5);
    assert.ok(Math.abs(last(race.gaps).s) < 5);
  });
}

test("keeps sparse samples while moving", () => {
  const race = buildRace(run(line, 4, { step: 15 }), run(line, 4));
  assert.ok(Math.abs(last(race.now.points).t - 250) < 1);
});

test("refuses a far start", () => {
  assert.throws(() => buildRace(run(line, 4), run([[0, 200], [1000, 200]], 4)), /start/);
});

test("refuses different distances", () => {
  assert.throws(() => buildRace(run(line, 4), run([[0, 0], [1200, 0]], 4)), /distance/);
});

test("refuses a different route of the same length", () => {
  assert.throws(() => buildRace(run(line, 4), run([[0, 0], [0, 1000]], 4)), /route/);
});

test("refuses a reversed loop", () => {
  assert.throws(() => buildRace(run(loop, 4), run([...loop].reverse(), 4)), /route|course/);
});
