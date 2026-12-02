# Meadow Ring GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/kidkid/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/kidkid/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An entry for the [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000) on make.fun.

A complete, original 2D top-down racing game: six cars, three laps around a winding
meadow circuit, played offline in a desktop browser from static files. No libraries, no
network requests, no images — every pixel is drawn on canvas.

## How to play

Serve the game and open it in desktop Chrome:

```sh
node serve.ts
# then open http://localhost:8080
```

- **Drive:** W / A / S / D or the arrow keys (up accelerates, down brakes, left/right steer)
- **Nitro:** Space — spend a canister you picked up on the track for a burst of speed
- **Pause:** P or Esc · **Restart race:** R · **Sound:** M
- **Mouse:** click to start, or to race again from the results screen

## The race

You start last on the grid (car 7, orange) against five rivals — Mara, Kip, Juno, Bex and
Otto — each with their own top speed, colour and silhouette. Corners shove your car
outward, so brake early for the hairpin or the grass and the wall will eat your speed.
Blue nitro cans sit on the racing line: collect one, then fire it on a straight. Dark oil
slicks do the opposite — hit one and you slide sideways. Rubber-banding keeps the pack
close for the whole race, and the rivals sometimes make mistakes of their own.

The HUD shows your lap (1/3), race time, current and best lap times, live position
(1st–6th), speed in km/h, nitro stock, and a minimap of the circuit with every car on it.
Cross the chequered line after lap 3 for the results screen: final position, total time,
best lap and every lap time.

The circuit is generated from a seed (`?seed=N` always rebuilds the same track), and the
simulation runs at a fixed 1/60 s step, so a race is the same race every time.

## Screenshots

`shots.json` lists the four staged scenes, all driven by the real rules with an
autopilot at the wheel (seed 7):

1. `1-start.jpg` — the title screen over the full circuit and the grid
2. `2-play.jpg` — lap 2, mid-pack, HUD, lap time, speed and position all on screen
3. `3-action.jpg` — a nitro overtake, flames out the back
4. `4-end.jpg` — the finish and the results screen

## Files

- `game/index.html` — the page, one canvas and the module entry point
- `game/src/main.js` — boot, the fixed-step loop, screens and sound events
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — the seeded random number generator
- `game/src/track.js` — the circuit: spline, arc lengths, curvature, racing line, scenery
- `game/src/world.js` — the race: cars, physics, laps, timing, nitro, oil, particles
- `game/src/input.js` — keyboard and pointer input
- `game/src/render.js` — all drawing: circuit, cars, HUD, minimap, panels
- `game/src/audio.js` — synthesised engine hum, beeps and jingles (WebAudio, no files)
- `game/src/shots.js` — the four staged screenshot scenes
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` with the vendored make.fun library
- `serve.ts` — a tiny static server for local play-testing

## License

MIT — see `LICENSE`.
