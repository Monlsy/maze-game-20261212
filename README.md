# maze-game-20261212

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Monlsy/maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Monlsy/maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

Lantern Maze is a 2D canvas maze game built for make.fun's "Make the best maze game" bounty. You carry a lantern through five dark, procedurally generated mazes: the light reaches only a few cells ahead, the map fills in as you explore, and a glowing teal portal marks the way out. Keys open locked doors, embers score points, torches widen your light, and spike traps cost a heart and five seconds. Three hearts per level; clear all five levels to win, and your best run time is saved.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. There is no build step: `game/` is plain static files, all art is drawn procedurally on canvas, and all sound is synthesized with WebAudio — the game makes zero network requests.

## Controls

- WASD or arrow keys — step cell by cell (smooth tweened movement)
- Click a cell — walk the shortest route there
- N — new maze · R — restart level · M — sound on/off · H — help · P — pause
- Space / Enter — start, continue to the next level, play again

## How it is built

- `game/src/config.js` — tuning numbers, palette and layout
- `game/src/random.js` — seeded RNG (mulberry32) so `?seed=N` replays a maze
- `game/src/maze.js` — recursive-backtracker generator, BFS and cheapest-path search
- `game/src/levels.js` — the five level definitions
- `game/src/world.js` — level state: movement, keys, doors, traps, pickups, win/lose
- `game/src/input.js` — keyboard and mouse input
- `game/src/audio.js` — synthesized sound effects
- `game/src/render.js` — canvas drawing, lantern lighting and screens
- `game/src/minimap.js` — the explored-map panel
- `game/src/shots.js` — staged screenshot scenes (real play, autopilot-driven)
- `game/src/main.js` — game loop and screen state machine

Screenshots are staged with `?shot=start|play|mid|end&seed=1`, each one playing the real rules forward from a fresh world with the autopilot, so the same seed always gives the same frame.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
