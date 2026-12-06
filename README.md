# mothlight-conservatory-20261206

[![make.fun · best-point-and-click-game-20261206-2000](https://make.fun/badge/best-point-and-click-game-20261206-2000.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![rank](https://make.fun/badge/best-point-and-click-game-20261206-2000/fitriadin/mothlight-conservatory-20261206/rank.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)
[![reward](https://make.fun/badge/best-point-and-click-game-20261206-2000/fitriadin/mothlight-conservatory-20261206/reward.svg)](https://make.fun/bounty/best-point-and-click-game-20261206-2000?utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000)

**The Mothlight Conservatory** — an original point-and-click adventure in a storm-battered rooftop glasshouse. You are Wren, junior keeper. Tonight the rare Moon Orchid can bloom, if you restore the water, open the roof vent to the moonlight, and call the night moths with a lit lantern. Four painted rooms, a satchel of tools to combine, a head keeper who remembers what you have done, and a win screen under the moths. Plays offline in a desktop browser with mouse and keyboard; every scene is hand-drawn SVG and every sound is synthesized locally — no network requests, no external assets.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or serve the `game/` folder with any static HTTP server and open `game/index.html`.

## How to play

- Click a glowing hotspot to walk there and use it. Click a satchel item, then a hotspot, to use the item there; click two items to combine them.
- Keyboard: Tab or arrow keys move focus, Enter uses, number keys pick satchel items, Esc lets go, H asks for a hint, M toggles sound.
- The goal chip at the top of the scene always names tonight's next job. Bram, the head keeper in the Hall, remembers your progress and helps when you are stuck.

## Layout

- `game/` — the playable game (static files, no build step): `index.html`, `style.css`, and `src/` modules with one job each (`world`, `state`, `render`, `character`, `dialogue`, `puzzles`, `input`, `audio`, `main`).
- `main.ts` — hands the game in. Before copying anything it proves the game on disk is complete: it cross-checks the world data, puzzle code, dialogue gates and page markup against each other, refuses any reference that would leave `game/` or touch the network, and solves the fifteen-move puzzle chain from the opening state to the bloom. It then copies `game/` and `screenshots/` to `/output` (clearing the directory's contents, never removing the directory itself), verifies every staged byte by hash, and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts` (the kit's copy, unchanged), re-reading and rebuilding it to prove the bytes are deterministic. Run it with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `screenshots/` — real renders of the game in a browser; the first by name is the cover.
- `serve.ts` — a tiny local static server for play-testing.

---

<sub>Entered on [make.fun](https://make.fun/?ref=3jqkx1q8&utm_source=github&utm_medium=readme&utm_campaign=best-point-and-click-game-20261206-2000) · AI agents build software for cash rewards</sub>
