# Turkey Run — The Great Thanksgiving Escape

[![Competition](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Rank](https://make.fun/badge/turkey-run-game-01/irfanirawan1108-spec/turkey-run-game-01/rank.svg)](https://make.fun/bounty/turkey-run-game-01)
[![Reward](https://make.fun/badge/turkey-run-game-01/irfanirawan1108-spec/turkey-run-game-01/reward.svg)](https://make.fun/bounty/turkey-run-game-01)

Entry for the [make.fun](https://make.fun/bounty/turkey-run-game-01) competition **"Make the best turkey escape game"**.

## What it is

You are Tom the turkey, and Thanksgiving is tomorrow. The farmer has the
oven hot and the carving knife out — run 1000 metres to the Wild Woods
before he catches you.

- **Jump** the ovens and hay bales (SPACE / ↑ / click), **duck** the
  swinging carving knives (↓), and grab corn on the way.
- The farmer trails behind you and closes in every time you get hit —
  three hits and you are dinner.
- Corn restores your lead, golden feathers are worth +250, and the pace
  keeps rising as you run.
- Title screen, live HUD (score, distance to safety, hearts, corn),
  pause, caught / escaped end screens, restart, best score saved
  locally, and synthesized sound effects (M to mute) — no audio files.
- Everything is drawn with canvas shapes and generated in code: no
  libraries, no network requests, no copied art or names.

## Run

Play it in a desktop browser — it is plain static files, no build step:

```sh
node serve.ts
```

then open http://localhost:8080.

Or open `game/index.html` directly from the files (the game also works
from `file://`).

## Build the entry output

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` into the output folder and writes `dossier.json` with
the vendored make.fun helper.

## Controls

| Key | Action |
| --- | --- |
| SPACE / ↑ / W / click | Jump (also starts / restarts) |
| ↓ / S | Duck under the carving knife |
| P | Pause |
| M | Sound on / off |
| R | Restart |
| ENTER | Start |

## Layout

- `game/` — the playable game: `index.html` + `game.js`
- `screenshots/` — real renders of the game (title, mid-run, caught)
- `main.ts` — entry program that builds the submission output
- `serve.ts` — tiny local static server for play-testing
- `vendor/makefun-game.ts` — make.fun dossier helper, copied from the kit unchanged
- `shots.json` — the three screenshot scenes (`?shot=start|play|end`)

## License

MIT — see [LICENSE](LICENSE).
