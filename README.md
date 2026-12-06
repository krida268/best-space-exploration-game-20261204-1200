[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/krida268/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/krida268/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Starchart: The Unlit Reaches

A space exploration game for the browser. You captain the survey vessel SV Meridian into a dark sector of sixteen uncharted sites — verdant and volcanic worlds, a derelict waystation, a shattered asteroid choir, a comet, a pulsar, a wormhole road, a black hole, and, sealed at the far edge, the Heart of the Unlit.

Fly with real drift: thrust burns fuel, braking costs fuel too, and oxygen slips away with every sol. Your first world — the expedition's "first light" — is already in view from the entry beacon, with a lost fuel cache drifting on the road to it. The chart table plans your route leg by leg and prices every burn, the return margin warns you before a leg strands you, and every finished scan resolves the next uncharted neighbour's character — rich ore, breathable air, or a hazard waiting — so each discovery bends the leg after it. The sector pushes back, too: solar wind lends free speed, meteor drifts pay ore to the gentle and dent the hurried, and signal echoes resolve distant worlds. Scan a site to chart it, then spend what it offers — mine minerals, study for data, draw fuel caches, refuel, repair, replenish air — knowing every action passes time. Chart eight sites to unseal the Heart, then reach it and scan it to complete the expedition. Run dry, run out of air, or break the hull, and the Reaches keep you.

## Play offline

Serve the `game/` folder with any static file server and open it in a desktop browser:

```bash
cd game
python3 -m http.server 8080
```

Then visit `http://localhost:8080`. The game is plain static files with no build step and makes no network requests; all art is drawn in code and all sound is synthesised live.

## Controls

- Thrust: WASD or arrow keys
- Brake: Space or Shift
- Scan: hold E (or hold the mouse button) inside a site's scan ring
- Survey actions: click, or press 1–6
- Sector chart: M
- Pause: P or Esc
- Help: H
- Sound: N
- Restart after the expedition ends: R

## Handing in

`node main.ts` copies `game/` and `screenshots/` to the output directory (`MAKEFUN_OUTPUT_DIR`, or `/output` in the grader) and writes `dossier.json` with the kit's `buildDossier`.

Referral: https://make.fun/r/enzt809f
