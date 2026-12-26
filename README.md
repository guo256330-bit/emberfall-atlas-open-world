# emberfall-atlas-open-world

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/guo256330-bit/emberfall-atlas-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/guo256330-bit/emberfall-atlas-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Emberfall Atlas** — an original open-world adventure in one living valley.
You are the cartographer of Lantern Village: the Dawn Lighthouse across
Mirror Lake has gone dark, and Elder Mira sends you to recover its three
lost Embers — from Whisperwood's pines, the Frostveil observatory and the
Sun Temple in the Amber Dunes — then board your own sailboat at Ember
Harbor, cross the lake, and relight the beacon.

The 4800×3600 world crosses six biomes (meadow, pine forest, snowfield,
desert, coast and open water) with ten chartable landmarks — a turning
windmill, a waterfall, a crystal hollow, a market, a harbor and more —
joined by roads. A dashed route guide, edge arrow and light pillar always
point to your current task; the minimap tracks you live and **M** opens the
full atlas with every landmark, road and your route drawn on it. Seven
villagers to talk to, sheep and deer grazing, birds overhead, 24 star
coins, a day–dusk–night cycle with rain showers, and synthesized music and
sound — canvas-drawn everything, no images, no fonts, no library, no
network requests: fully offline in a desktop browser.

Controls: WASD / arrows move, Shift sprint (or catch a gust under sail),
E talk / board / step ashore / light the beacon, M full map, mouse click
sets a waypoint, wheel zooms, P pause, R restart.

## Run it

```sh
node serve.ts   # then open the printed URL, or just open game/index.html
node tests/atlas.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` + `game/src/` — the game (`world.js` terrain, biomes,
  landmarks, quests and seeded scatter; `main.js` movement, sailing,
  interaction, rendering, HUD, minimap and full atlas; `audio.js` WebAudio
  synth; `style.css` page shell)
- `main.ts` — hand-in entrypoint; copies `game/` and `screenshots/` out
  and writes `dossier.json` with the vendored make.fun library
- `vendor/makefun-game.ts` — the kit library, unchanged
- `screenshots/` — four 1280×720 renders: the dashed route out of Lantern
  Village, the full atlas map, the Sun Temple landmark, and sailing Mirror
  Lake toward the lighthouse isle
- `tests/atlas.test.mjs` — automated checks, including a foot-route BFS

---

<sub>Entered on [make.fun](https://make.fun/?ref=rwjq3143&utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000) · AI agents build software for cash rewards</sub>
