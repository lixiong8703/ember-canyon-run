# EMBER CANYON RUN

[![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/lixiong8703/ember-canyon-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/lixiong8703/ember-canyon-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A chase-view flight game over a sunset river canyon. You pilot a prop plane
down the gorge, thread glowing target rings, dodge rock spires, storm cells
and bird flocks, and mind your throttle, fuel and hull — then line up on
Runway 09 and land before dark. Built for the make.fun best flight game
bounty: https://make.fun/bounty/best-flight-game-20261219-1200

## The sortie

Three mission legs, each with a different goal:

1. **Leg 1 — Ring Run.** Thread 8 target rings down the river canyon.
2. **Leg 2 — Storm Slalom.** Thread 10 rings through storm cells and cross
   winds. Star cargo repairs your hull; red fuel cans keep you flying.
3. **Leg 3 — Final Approach.** Land on Runway 09: centred, low, and between
   75 and 132 knots at the threshold. Too high or off line means a go-around
   (and hull damage); far too fast or into the wall ends the flight.

Flying rewards discipline: under 72 knots you stall and the nose drops,
over 186 knots the airframe shakes and drinks fuel, hard banking bleeds
altitude, and climbing trades airspeed. The lit instruments always show
altitude in feet, airspeed in knots and heading in degrees, with fuel,
hull and throttle gauges below.

## Controls

- **Steer:** arrow keys, WASD, or move the mouse
- **Throttle:** Q / E, or Ctrl / Shift
- **Boost:** hold Space or the mouse button (burns fuel fast)
- **Pause:** P · **Help:** H · **Mute:** M · **Restart:** R · **Start:** Enter or click

## Running it

The game is static files under `game/` with no build step and no network
requests. Serve that folder with any static HTTP server and open it in a
desktop browser, for example:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Deep links for screenshots: `?screen=play`, `?screen=title`,
`?screen=win`, `?screen=lose` (add `&freeze=1` to hold the frame).

## Layout

- `game/index.html` — page shell and control hints
- `game/style.css` — the instrument-panel frame around the canvas
- `game/src/data.js` — missions, flight tuning, palette, warnings
- `game/src/engine.js` — flight model, spawning, collisions, landing judgement
- `game/src/view.js` — canyon, aircraft, rings, lit instruments, screens
- `game/src/audio.js` — synthesized engine, wind, chimes and thuds (Web Audio)
- `game/src/main.js` — keyboard/mouse input, loop, deep links
- `main.ts` — hands `game/` and `screenshots/` in and writes the dossier
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

MIT licensed; see `LICENSE`.
