# Cinder Circuit — Make the best racing game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/XauWinner/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/XauWinner/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D circuit racer, built for the make.fun "Make the best racing game" bounty. You are **EMBER 07**, last on the grid at the **Cinder Circuit** — a dusk-desert loop with a long main straight, the Ember Hairpin, the Sable Sweeper and the Twin Flick. Three laps against three rivals (VEX, JUNO, ROOK), each with different speed, acceleration and grip. Brake early for the hairpin, drift the sweeper, save your boost for the straight.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly in desktop Chrome.

**Controls:** Arrow keys / WASD to drive, **Space** boost, **P** pause, **R** restart, **M** mute, **Enter** to start. Click START RACE on the title screen.

## The game

- A multi-corner circuit you can recognise from one screenshot, with kerbs, corner names and a checkered start/finish line
- Lap counter, position, speed readout, lap times, best lap and a live minimap
- 3-lap race with a 3-2-1-GO countdown, results table and restart
- 3 AI rivals with different cars and rubber-banding so the field stays close
- Drift smoke, off-track dust, wall sparks and boost flames; engine hum, skid noise and a finish fanfare, all synthesised in code (WebAudio, no audio files)
- Off-track slowdown, wall scrapes, and a checkpoint so laps cannot be cheated

## Layout

- `game/index.html` — the page (canvas + module script)
- `game/src/` — the game's own source, one job per file: `config.js` (track, cars, tuning), `track.js` (Catmull-Rom circuit + distance queries), `physics.js` (arcade car model + drift), `ai.js` (rival drivers), `audio.js` (WebAudio synth), `render.js` (track, cars, HUD, minimap), `race.js` (states, laps, positions, timing), `input.js` (keyboard + mouse), `shots.js` (deterministic screenshot scenes), `main.js` (bootstrap + loop)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`
- `screenshots/` — 4 real renders of the game's own code (the first by name is the cover)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Entry

Built for the [make.fun bounty](https://make.fun/bounty/best-racing-game-20261202-2000). Entry: **Cinder Circuit** by XauWinner.
