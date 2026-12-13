# Emberline Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/m668689/emberline-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/m668689/emberline-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that plays offline in a desktop browser from its own files. Three wardens hold the Ashen Meadow against five ash-spawn on a 12×9 grid split by a river — one bridge, one funnel, one last ember.

Entry for the make.fun competition **best-turn-based-tactics-game-20261213-1600** (prize pool $100, top 50 share it). Built in a single agent session after the competition opened, 2026-12-14.

## How to play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit http://localhost:8080). No network, no build step, no assets — every sound is a WebAudio blip, every sprite a canvas drawing.

- **Click a warden** to select it. Blue tiles are its move range; red-ringed foes are in weapon range.
- **Click a blue tile** to move, **click a foe** to strike (the panel previews damage and hit chance first), **click a hurt ally** with the Mendicant to mend them.
- **Space** (or the End Turn button) ends your turn; the ash-spawn advance, then a new round begins.
- **Esc** deselects, **M** mutes, **R** restarts, **P** pauses.

Win by defeating all five ash-spawn. Lose if all three wardens fall.

## The wardens

| Warden | Move | Range | HP | Damage | Notes |
| --- | --- | --- | --- | --- | --- |
| Vanguard — Blade of the Emberline | 4 | 1 | 12 | 4 | The line-holder. Best on the bridge. |
| Ranger — Ashen Bow | 3 | 3 | 10 | 3 | Shoots over the river from three tiles away. |
| Mendicant — Ember Mendicant | 3 | 1 | 10 | 2 | Weak strike, mends an adjacent ally for 4. |

## The ash-spawn

| Foe | Move | Range | HP | Damage |
| --- | --- | --- | --- | --- |
| Husk ×2 | 3 | 1 | 7 | 2 |
| Spitter ×2 | 2 | 3 | 5 | 1 |
| Brute ×1 | 2 | 1 | 14 | 4 |

## Rules that matter

- **Terrain:** forest shelters (+1 defence, −15% to be hit), the river blocks movement — cross at the bridge — rubble blocks movement.
- **Combat:** damage is the weapon's damage ±1 on a seeded roll, minus 1 when the defender stands in forest. Hit chance is 100% up close, −15% into forest, −5% per tile beyond the first. A miss always says why (forest cover, a long shot).
- **Turns:** each warden moves and acts once per round; then the ash-spawn advance. The turn-order bar shows every living unit.
- **Enemy AI:** deterministic — each foe walks toward the nearest warden (breadth-first), then strikes the weakest warden in range; ties break on the seeded stream.
- **Determinism:** `?seed=N` fixes the battle. The same seed always replays the same game, the same autopilot and the same screenshots. `?selftest=1` plays a whole battle with the autopilot in the page and reports the result in `window.__selftest` and the document title.

## Balance note

The roster was playtested, not just written down. The first build's 5-vs-3 damage race ran 15 vs 9 a round and the autopilot lost 10/10; the numbers in the table above are the tuned result (wardens hardier, Husks and the Brute a point softer, Spitter cinders chipping for 1, the mend raised to 4), plus two extra forest tiles on the defensive line. The autopilot now wins 19/20 seeds, usually losing one warden — winnable with good play, punishing without it.

## Files

- `game/index.html` — the page; `game/src/` — one job per file: `config.js` (board, terrain, units), `random.js` (seeded RNG), `world.js` (rules), `ai.js` (enemy AI + autopilot), `render.js` (canvas), `input.js`, `audio.js` (WebAudio), `shots.js` (screenshot staging), `main.js` (boot + loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — four real renders of the game's own code (start, mid-battle, damage preview, victory), staged by the autopilot from seed 7.
- `shots.json` — the four screenshot scenes and their URLs.
- `vendor/makefun-game.ts` — the kit's copy, unchanged.
- `serve.ts` — a tiny static server for local play (`node serve.ts`).

## License

MIT. The names, art, sounds and map are original — nothing is copied from any commercial game.
