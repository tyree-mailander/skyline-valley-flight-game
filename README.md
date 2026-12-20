# Skyline Valley

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/tyree-mailander/skyline-valley-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/tyree-mailander/skyline-valley-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Built for the [make.fun bounty “Make the best flight game”](https://make.fun/bounty/best-flight-game-20261219-1200).

A little flight game: fly the Kestrel SV-1 over a valley of hills,
lakes, a river, roads, fields and a city. Take off, chase the golden
rings, and bring her home.

## Play

```sh
node serve.ts
# open http://localhost:8080 in desktop Chrome
```

No build step, no network: everything the game loads is a file under
`game/`.

## Controls

| Key | Action |
| --- | --- |
| W / S or ↑ / ↓ | Throttle up / down |
| A / D or ← / → | Turn |
| Q / E or , / . | Roll |
| Mouse | Steer — sideways rolls, up/down pitches |
| Space | Brake |
| Shift | Boost |
| G | Landing gear |
| F | Flaps (up / 1 / full) |
| V | Cockpit / chase view |
| M | Map |
| H | Help |
| R | Restart mission |
| P / Esc | Pause |

## Missions

1. **Island Hopper** — take off, fly 5 rings, land back on the runway.
2. **Sunset Race** — 6 rings against the clock, then land.
3. **Mountain Rescue** — fly north, land on the lakeside strip to pick
   up the stranded hikers, then fly home and land.

Landings count when you are on the runway, gear down, slow and gentle.
Crash, ditch in the water, run out of fuel or time, and the mission
fails. Watch the stall warning: below stall speed the wing stops
flying.

## Screenshots

`?shot=cover|takeoff|cockpit|land&seed=1` stages a scene from a real
game (autopilot flies the rules forward) and sets `window.__shotReady`
when painted. The four JPEGs in `screenshots/` were taken that way in
headless Chromium.

## License

MIT — see LICENSE.
