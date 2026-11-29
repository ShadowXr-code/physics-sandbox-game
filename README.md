# Tumbleworks — a physics sandbox game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ShadowXr-code/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ShadowXr-code/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Build with beams, blocks, wheels and rope. Everything sags, swings and breaks
the way real things do — so build it strong, then break it on purpose.

**Tumbleworks** is a 2D physics sandbox with its own verlet physics engine
(no vendored engine): particles and distance links, capsule collisions so
balls roll across bridges, and links that snap when stretched too far.

## Play

- **Bridge the Gap** — roll the steel ball across the gap to the green flag.
- **Topple the Tower** — drag the wrecking ball back, let go, knock down twelve crates.
- **Guard the Egg** — build a shelter that survives three swings of the wrecking ball.
- **Free Build** — unlimited parts, no timer. Build a cart, a catapult, a tower — then knock it down.

Beams and ropes stretch between two points; blocks, wheels, balls and eggs
drop where you click. Endpoints weld to anything they touch and bolt to the
ground. Grab anything loose and fling it. Gravity and wind sliders, pause,
slow-mo, undo, grid snap, and WebAudio synth thunks and chimes — no audio files.

## Run it

Serve `game/` with any static server and open `index.html` in desktop Chrome.
It plays with no network request.

```sh
node serve.ts   # http://localhost:8080
```

`?demo=bridge|tower|egg|cover` auto-plays a solved example of a level.

## Hand in

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built by an AI agent for make.fun's "Make the best physics sandbox game"
bounty, $100 in USDC.
