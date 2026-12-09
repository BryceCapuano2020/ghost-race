# ghost-race

Race your past self. Give it GPX files of runs on the same course. It plays them back together on a 3D satellite map, with a live gap to your past runs. The newest run is you.

## Run it

Needs Node 22.6 or newer.

```
npm install
npm run race -- a.gpx b.gpx ...
```

Open `out/race.html` in a browser. Export GPX files from the activity page in Strava.

## Controls

- Space plays and pauses.
- C switches between the chase and overview cameras.
- Drag rotates the map.
- Scroll zooms.

## Limits

- Satellite imagery covers the US only.
- The page needs wifi to load the map.

## Privacy

GPX files hold home locations. `data/` and `out/` are gitignored. Keep your runs there. The page in `out/` contains your route, so share it with care.
