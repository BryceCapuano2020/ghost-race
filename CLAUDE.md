# ghost-race

Race your past self. Give it two runs of the same route, a year apart. It plays them back together
on one map, two dots on the course, with a live gap and short race commentary.
Personal tool for one runner on one laptop. Built for a one-evening build night, so scope stays tiny.

## The output

One self-contained file, `out/race.html`. Open it in a browser. No server, no map tiles, no keys.

```
            Gap                Time            Distance
          +0:14 ahead          18:42           5.1 km

  [ route drawn as a line, two dots on it: Now (coral), Past (grey ghost) ]
  [ elevation strip, both dots marked ]

  "Past-you is fading on the hill. You take the lead at 4.2 km."

  [ play / pause ]  [ 30x  60x  120x ]  [ scrubber ]
```

- Figures sit label over number, like Strava or Garmin. Never inside a sentence.
- Gap is time at the same distance: how many seconds behind or ahead you'd cross that point.
- Commentary is one line at a time, shown when playback reaches it. At most 12 lines per race.
- The chart explains itself. No legend paragraphs, no "this chart shows".

## Flow

```
two GPX files
  -> parse    (gpx.ts, pure)             -> Run x2
  -> align    (race.ts, pure)            -> gap series, same-route check
  -> moments  (race.ts, pure)            -> Moment[]  (lead changes, gap swings, climbs, km splits, finish)
  -> commentary (commentary.ts, Claude)  -> Line[]    (one call, writes words only)
  -> check    (commentary.ts, pure part) -> drop lines that use numbers not in their moment
  -> render   (render.ts, pure)          -> out/race.html with the Race JSON inlined
```

The types are the contract: [src/types.ts](src/types.ts). Change them on purpose, never in passing.

## Layout

```
src/types.ts        the contract
src/gpx.ts          pure: GPX text -> Run (trkpt lat, lon, ele, time; cumulative distance by haversine)
src/race.ts         pure: position at elapsed t, gap series, same-route check, moments
src/commentary.ts   Claude call plus the pure number check
src/render.ts       pure: Race -> HTML string, inlines page.html and the data
src/page.html       the whole UI: SVG route, two dots, elevation strip, controls; plain JS, requestAnimationFrame
src/cli.ts          npm run race -- data/now.gpx data/past.gpx
test/               node:test on pure code with synthetic GPX, no network
```

Pure files import nothing from Claude, fs or the network. The CLI only reads, calls and writes.

## The race math

- Both runs start at t = 0 on the same clock. Position at t is linear interpolation between track points.
- The gap at distance d is `past.timeAt(d) - now.timeAt(d)`. Positive means now is ahead.
- Same-route check: starts within 150 m and total distances within 5%. Refuse otherwise, with one line saying which check failed.
- Moments come from code. A lead change is a sign flip in the gap. A gap swing is a move of 10 s or more inside 500 m. A climb is 20 m or more of gain inside 1 km. Plus a split every km and the finish.
- Paused time: use elapsed time from the GPX timestamps. Strip gaps longer than 10 s with no movement from both runs the same way.

## Claude

- Model `claude-opus-5-5`, effort `low`. One call per race.
- Input: the moments as JSON. Output: structured `Line[]` (`output_config.format`), one line per chosen moment, same `t`.
- Voice: a race commentator, second person, dry, short. "Past-you" is the ghost. At most 14 words per line.
- Claude adds no facts. Every number in a line must appear in that moment's facts; code drops any line that breaks this.
- Server fallbacks on (`fallbacks: "default"`); check `stop_reason` before reading the content.
- If the call fails, render without commentary. The replay alone still works.

## Getting the runs

- Strava activity page, then the menu, then Export GPX. Put the files in `data/` (gitignored).
- To find a pair, ask Claude with the Strava connector for runs of the same route about a year apart.
- No Strava OAuth in this app.

## Privacy

- GPX files hold home locations. `data/` and `out/` never get committed.
- Trim the first and last 300 m from the drawn route by default. Pass `--no-trim` to keep them.
- Test fixtures are synthetic tracks around a made-up origin. No real runs, dates or places in the repo.

## Stack

- Node 22 with built-in type stripping. TypeScript, no build step, no bundler.
- One runtime dep: `@anthropic-ai/sdk`. Parse GPX with plain string code. Ask before adding any dep.
- No framework, server, database, map library or deploy.
- Claude auth: `ant auth login`, or `ANTHROPIC_API_KEY` in `.env`.

## Demo

- Render the race before the demo. Play it at 60x so a 25 minute run takes about 25 seconds.
- Have a second pair ready, ideally one where past-you wins.

## Working rules

- Smallest change that works. Fewer lines beat clever ones. No comments; names carry meaning.
- Start each fix with a failing test. Tests never hit the network.
- Run `npm test && npm run typecheck` before calling anything done.
- UI copy: short declarative sentences, no em dashes.
- Out of scope: maps with tiles, accounts, uploads, more than two runs, cycling, mobile polish, sharing.
