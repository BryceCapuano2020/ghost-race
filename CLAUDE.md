# ghost-race

Race your past self. Two or more runs of the same route, played back as a chase
on a full-screen 3D satellite map. For a build night demo, maybe a LinkedIn post and a public repo.
No deadline. The chase is the point. No LLM anywhere in the app.

## The output

One file, `out/race.html`. Open it in a browser with wifi. No server, no keys. Laptop, 16:9.

- The newest run is You, in coral. Every earlier run is a ghost. The CLI prints which file is You.
- Full-screen 3D satellite terrain. The route is colored by where You gained or lost time against the fastest ghost.
- Camera: C toggles between a chase cam and a slow orbit overview. Both stay centered on You.
- Drag rotates and tilts. Scroll or pinch zooms. No panning. The camera eases back after 4 idle seconds.
- Always shown: Gap, Time, Distance, play/pause, 30x 60x 120x, scrubber. Space plays and pauses.
- Toggles: elevation strip (on by default), live pace, heart rate (off by default).
- Pace averages the last 2 minutes of running and refreshes twice a second.
- Heart rate is offered when You and at least one ghost have it.
- Distance is in miles and pace is per mile.
- Figures sit label over number, like Strava or Garmin. Never inside a sentence.
- The clock runs until the last runner finishes. The camera pulls back to the overview.

With one ghost, the runners are Now and Past (grey), a Years toggle swaps in the years, and the finish shows the margin large.

With several ghosts, each has its own color and year label, with letters for a repeated year.
A leaderboard shows everyone in race order with each gap to You, and the finish shows the final standings.

## Flow

```
GPX files, two or more
  -> parse   (gpx.ts, pure)    -> Run each
  -> align   (race.ts, pure)   -> remove stops, snap ghosts to Your course, same-route check, gap series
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
src/cli.ts      npm run race -- data/*.gpx
test/           node:test on pure code with synthetic GPX, no network
```

Pure files import nothing from fs or the network. The CLI only reads, calls and writes.

## The race math

- Everyone starts at t = 0 and d = 0 from one shared start. A run that began earlier has its lead-in trimmed.
- Position at t is linear interpolation.
- GPS spikes are dropped. Stops are removed from every run the same way, and metres moved while stopped still cost time.
- Your track is the course. Each ghost is projected onto it, so distance means the same spot for everyone.
- Where a ghost leaves the course, its position is spread by its own distance until it rejoins.
- The gap at course distance d is `ghost.timeAt(d) - you.timeAt(d)`. Positive means You are ahead.
- A ghost is left out, with one line saying why, when it starts over 150 m away, differs in distance by over 5%,
  follows under 75% of the course or finishes under 95% of it.

## Map

- MapLibre GL from a pinned CDN URL. Keyless satellite imagery and elevation tiles.
- Imagery is USGS, which covers the US only. Elevation is AWS Terrain Tiles.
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
- Have a second pair ready, ideally one where a ghost wins.
- Preview the look with Bryce before calling it done.

## Working rules

- Smallest change that works. Fewer lines beat clever ones. No comments; names carry meaning.
- Start each fix with a failing test. Tests never hit the network.
- Run `npm test && npm run typecheck` before calling anything done.
- UI copy: short declarative sentences, no em dashes.
- Out of scope: commentary, accounts, uploads, cycling, mobile polish.

## Git

- One repo, one trunk. Short branches off `main`, squash merged through a pull request once CI passes.
- Never put real run data in the repo, commits or pull requests.
