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
