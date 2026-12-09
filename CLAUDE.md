# ghost-race

Race your past self. Two or more runs of the same route, played back as a chase
on a full-screen 3D satellite map. For a build night demo, maybe a LinkedIn post and a public repo.
No deadline. The chase is the point. No LLM anywhere in the app.

## The output

One file, `out/race.html`. Open it in a browser with wifi. No server, no keys. Laptop, 16:9.

- Full-screen 3D satellite terrain. Two dots on the course, Now (coral) and Past (grey ghost).
- The route is colored by where Now gained or lost time.
- Camera: a key toggles between a chase cam and a slow orbit overview.
- Always shown: Gap, Time, Distance, play/pause, 30x 60x 120x, scrubber.
- Toggles: elevation strip (on by default), live pace, years as labels, heart rate (off by default).
- Heart rate is hidden when either file has none.
- Finish: the clock runs until both finish, the camera pulls back to the whole course, and the final margin shows large.
- Distance is in miles and pace is per mile.
- Figures sit label over number, like Strava or Garmin. Never inside a sentence.

## More than two runs

- The newest run is You. The camera follows You. Every earlier run is a ghost with its own color and year.
- A leaderboard shows all years in race order with each gap to You.
- The big Gap and the route colors compare You with your fastest earlier run.
- The finish shows the final standings.
- A run on a different course is left out with one line saying which and why.

## Flow

```
GPX files, two or more
  -> parse   (gpx.ts, pure)    -> Run each
  -> align   (race.ts, pure)   -> remove stops, snap Past to Now's course, same-route check, gap series
  -> render  (render.ts, pure) -> out/race.html with the Race JSON inlined
```

The types are the contract: [src/types.ts](src/types.ts). Change them on purpose, never in passing.

## Layout

```
src/types.ts    the contract
src/gpx.ts      pure: GPX text -> Run (lat, lon, ele, time, heart rate; distance by haversine)
src/race.ts     pure: position at t, stop removal, course snapping, route check, gap series
src/render.ts   pure: Race -> HTML string, inlines page.html and the data
src/page.html   the whole UI: MapLibre map, dots, camera, strip, controls; plain JS
src/cli.ts      npm run race -- data/turkey/*.gpx
test/           node:test on pure code with synthetic GPX, no network
```

Pure files import nothing from fs or the network. The CLI only reads, calls and writes.

## The race math

- Both runs start at t = 0 on the same clock. Position at t is linear interpolation.
- Stops longer than 10 s with no movement are removed from both runs the same way.
- Now's track is the course. Past is projected onto it, so distance means the same spot for both.
- The gap at course distance d is `past.timeAt(d) - now.timeAt(d)`. Positive means Now is ahead.
- Refuse reversed or different routes with one line saying which check failed.

## Map

- MapLibre GL from a pinned CDN URL. Keyless satellite imagery and elevation tiles.
- Before building on a tile source, read its terms. It must allow a public repo and a posted recording.
- Show the attribution the source requires.

## Getting the runs

- Ask Claude to pull activity streams with the Strava connector and write them as GPX into `data/` (gitignored).
- A Strava GPX export works too.
- To find a pair, ask Claude with the Strava connector for a close finish on the same route, about a year apart.
- No Strava OAuth in this app.

## Privacy

- GPX files hold home locations. `data/` and `out/` never get committed.
- No trimming. For a post, record a route that does not start at home.
- Test fixtures are synthetic tracks around a made-up origin. No real runs, dates or places in the repo.

## Stack

- Node 22 with built-in type stripping. TypeScript, no build step, no bundler.
- No npm runtime deps. MapLibre in the page is the only library. Parse GPX with plain string code.
- Ask before adding any dep. No framework, server, database or deploy.

## Demo

- Play live over wifi. Have a screen recording as backup.
- Have a second pair ready, ideally one where past-you wins.
- Preview the look with Bryce before calling it done.

## Working rules

- Smallest change that works. Fewer lines beat clever ones. No comments; names carry meaning.
- Start each fix with a failing test. Tests never hit the network.
- Run `npm test && npm run typecheck` before calling anything done.
- UI copy: short declarative sentences, no em dashes.
- Out of scope: commentary, accounts, uploads, cycling, mobile polish.
