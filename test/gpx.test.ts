import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGpx } from "../src/gpx.ts";

const gpx = `<?xml version="1.0"?>
<gpx><metadata><time>1999-01-01T00:00:00Z</time></metadata><trk><trkseg>
<trkpt lat="10.0000000" lon="10.0000000"><ele>5.5</ele><time>2001-03-04T05:00:00Z</time>
<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>140</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>
<trkpt lon="10.0000000" lat="10.0010000"><ele>7</ele><time>2001-03-04T05:00:30Z</time></trkpt>
</trkseg></trk></gpx>`;

test("parses points, year, elapsed time, distance and heart rate", () => {
  const run = parseGpx(gpx);
  assert.equal(run.year, 2001);
  assert.equal(run.started, Date.parse("2001-03-04T05:00:00Z"));
  assert.deepEqual(run.points[0], { t: 0, d: 0, lat: 10, lon: 10, ele: 5.5, hr: 140 });
  const second = run.points[1];
  assert.equal(second.t, 30);
  assert.equal(second.ele, 7);
  assert.ok(Math.abs(second.d - 111.2) < 0.5);
  assert.ok(!("hr" in second));
});

test("rejects a file without track points", () => {
  assert.throws(() => parseGpx("<gpx></gpx>"), /no track points/);
});

const at = (s: number) => `<time>2001-01-01T00:00:0${s}Z</time>`;
const wrap = (body: string) => `<gpx><trk><trkseg>${body}</trkseg></trk></gpx>`;
const first = `<trkpt lat="10" lon="10"><ele>1500</ele>${at(0)}</trkpt>`;
const bare = `<trkpt lat="10.0001" lon="10">${at(3)}</trkpt>`;
const third = `<trkpt lat="10.0002" lon="10"><ele>1502</ele>${at(6)}</trkpt>`;
const lats = (body: string) => parseGpx(wrap(body)).points.map((p) => p.lat);

test("a self-closing point does not take the next point's time", () => {
  assert.deepEqual(lats(`${first}<trkpt lat="10.0001" lon="10"/>${third}`), [10, 10.0002]);
});

test("reads heart rate under any namespace prefix", () => {
  const run = parseGpx(wrap(first.replace("</trkpt>", "<extensions><ns3:hr>150</ns3:hr></extensions></trkpt>")));
  assert.equal(run.points[0].hr, 150);
});

test("skips points without a usable position", () => {
  const broken = [`lon="10"`, `lat="" lon="10"`, `lat="x" lon="10"`].map((a) => `<trkpt ${a}>${at(3)}</trkpt>`).join("");
  assert.deepEqual(lats(`${broken}${first}${broken}${third}`), [10, 10.0002]);
});

test("skips points whose time runs backwards", () => {
  assert.deepEqual(lats(`${first}${third}${bare}`), [10, 10.0002]);
});

test("a missing elevation takes its neighbour's", () => {
  assert.equal(parseGpx(wrap(`${first}${bare}`)).points[1].ele, 1500);
  assert.equal(parseGpx(wrap(`${bare}${third}`)).points[0].ele, 1502);
});

test("ignores commented out points", () => {
  assert.deepEqual(lats(`${first}<!-- ${bare} -->${third}`), [10, 10.0002]);
});
