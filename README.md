# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ryukaa853/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ryukaa853/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**Tumbleworks** is an original 2D physics sandbox game built for make.fun's
"Make the best physics sandbox game" bounty ($100 shared by the top 50).
Build structures from beams, blocks, wheels, ropes, balls and anchors on a
deterministic Verlet physics engine — then smash them with bombs, a wrecking
ball or a catapult, and drive a motorised rover over the gap to the FINISH
flag. No build step, no network requests, no assets beyond the files under
`game/`; every sound is synthesised live with WebAudio.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — or open `game/index.html` straight from
the files. Desktop Chrome, keyboard + mouse.

## How to play

Pick a tool from the toolbar (keys `1`–`0`), then click or drag on the
canvas:

| Tool | What it does |
| --- | --- |
| Beam / Steel Beam | Drag to lay a beam — wood bends and snaps, steel holds |
| Block | Click to drop a braced square block |
| Wheel | Click to place a wheel (rover wheels are motorised) |
| Rope | Drag to string a rope that hangs, swings and goes slack |
| Ball | Click to drop a heavy wrecking ball |
| Anchor | Click to bolt a fixed anchor point to hang things from |
| Grab | Drag parts around with the mouse |
| Erase | Click a part to remove it |
| Bomb | Click to detonate an explosion that strains joints apart |

Controls: `Space` play/pause · `D` drive rovers · `F` fire the catapult ·
`C` clear · `M` mute · `R` reset the scene. Gravity and wind sliders live
in the control bar. Spawn ready-made structures — Tower, Bridge, Catapult,
Rover, Wrecking Ball, Ramp — with one click.

## Challenges

- **Bridge the Gap** — get 3 parts resting over the gap for 2 seconds.
- **Topple the Tower** — knock the tower flat and scatter its blocks.
- **Rover Run** — drive a rover past the FINISH flag.

Joints snap under strain (stress shows yellow, then red), explosions shake
the screen, and every collapse scores points.

## Physics

A hand-written Verlet engine (`game/src/physics.js`): particles with
position-based dynamics, distance constraints (rods resist stretch and
squash, ropes only stretch), breakable joints with per-material limits,
circle collision, motor torque on wheel hubs, and a fixed 1/60 s timestep
with a seeded RNG — the same scene replays identically.

## Layout

```
main.ts                  entry program: copies game/ + screenshots/ to /output, writes dossier.json
vendor/makefun-game.ts   kit library, unchanged
game/index.html          page
game/style.css           all styling
game/src/main.js         game loop, tools, input, challenges, score
game/src/physics.js      Verlet engine: particles, constraints, collisions
game/src/parts.js        buildable parts: beam, block, wheel, rope, ball, anchor
game/src/presets.js      ready-made structures: tower, bridge, catapult, rover, wrecking ball, ramp
game/src/renderer.js     canvas drawing: sky, ground, materials, stress, effects
game/src/audio.js        synthesised WebAudio sounds
game/src/ui.js           toolbar, controls, presets, challenges, help
screenshots/             4 real renders of the game, taken with Playwright
```

## Screenshots

1. `1-cover.png` — the full game: tower, bridge, rover, catapult, balls in
   motion, toolbar on screen.
2. `2-collapse.png` — the wrecking ball smashing the tower mid-collapse.
3. `3-flight.png` — the rover mid-flight over the gap.
4. `4-build.png` — a player's own crane-and-tower construction with the
   beam ghost showing the next piece.

<sub>Entered on [make.fun](https://make.fun/?ref=8tc4hwe6&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
