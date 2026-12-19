# The Immortal Cultivation Realm

A random-start cultivation power-fantasy RPG. You are dropped into a cultivation world with a random name, origin, spiritual root, and golden finger, and you rise from a starter village to tribulation and ascension. Numbers, realms, story, and scenes come from the full UE5 development archive (`docs/ARCHIVE_UE5.md`).

## Run
The game is the real-time 3D version (Three.js, vendored in `vendor/three/`). ES modules need an HTTP server, so run it from the project directory:
```
python3 -m http.server 8000
```
Then visit http://localhost:8000 (3D). The original 2D side-scroller is kept at http://localhost:8000/index-2d.html.

## Tests
Headless logic tests (formulas, scene reachability, quests, breakthroughs, saves):
```
node tests/run.js
```
Optional browser smoke test (loads the page in jsdom and plays a scripted session; see the file header for setup):
```
node tests/smoke-jsdom.js
```

## Controls
| Key | Action |
|---|---|
| WASD | Move |
| J / Left mouse | Basic attack |
| Space | Dodge (invulnerability frames) |
| Tab | Lock onto nearest beast |
| 1–4 | Cast skills |
| E | Interact (NPCs, portals, gathering, tribulation, meditation); confirm in star map |
| G | Ground flight on the planet (Foundation Establishment and above) |
| R | Ascend into orbit from the planet (Golden Core and above) |
| N | Open the star map in orbit (Nascent Soul and above) |
| Arrow keys / WASD in star map | Move the cursor across the galaxy |
| Esc / B in star map; Esc / E in orbit | Back to orbit from the star map, or back to the planet from orbit |
| I / C / M / F | Inventory / Character / Map / Alchemy room |
| Esc | Pause / save |

## Main Quest (Seven Acts)
Village beasts → Join the sect → Sect tasks → Secret-realm dragon → Alchemy mastery → Sect tournament → Tribulation and ascension

## Core Systems
- **Realms:** 9 major realms with sub-stages; combat power from B:30 to 12,000,000 (archive formulas).
- **Spiritual roots:** single, dual, triple, quad, five-element, and chaos roots. Five-element generating bonus ×1.3, overcoming bonus ×1.45.
- **Golden fingers:** 8 possible traits, one randomly granted at start.
- **Karma and alignment:** kills and deeds shift the player toward righteous or demonic alignment.
- **Saves:** stored in browser local storage, autosaved every 2 seconds.
- **Mainland and Endless Sea:** one procedurally generated continent of about 1,000 km² (the GTA VI reference midpoint), with six provinces, surrounded by an unbounded sea. The world streams in 24×24-tile chunks from a fixed seed. Beasts spawn by biome. Sizes and sources are in `js/worldscale.js` and `docs/WORLD_SCALE.md`.
- **Nine-Heaven Star River:** a 64×64-sector galaxy in nine rings. Spiritual density rises toward the centre (×1.0 at the rim, ×2.2 at the centre), and experience gains scale with the current system's density.

## Repository Layout
```
index.html           Entry point (3D, Three.js)
index-2d.html        Original 2D version (kept for reference)
js3d/                3D game: scene builder (scene3d.js) and game loop (main3d.js)
vendor/three/        Vendored Three.js 0.170.0 (MIT)
css/style.css        UI styling
js/data.js           Content data (realms, roots, skills, monsters, NPCs, quests, scenes)
js/engine.js         Engine layer (event bus, player state, karma, cultivation, combat formulas, economy, saves)
js/world.js          World layer (scenes, entities, collision, input, rendering)
js/ui.js             UI layer (HUD, panels, dialogue, task board, tribulation sequence, sound)
js/worldscale.js    Real-world reference figures and the game's scale targets (single source)
js/worldgen.js      Seeded mainland coastline, terrain noise, and biome classification
js/planet.js        Planet scene: chunk streaming, beasts per biome, flight, ascent
js/cosmos.js        Galaxy generator, star systems, orbit view, star map, interstellar travel
js/icons.js         Icon map: AI-generated art in assets/art/icons (see CREDITS.md)
js/main.js           Startup and new-game flow
docs/TEAM.md         Specialist team charter and iron rules
docs/STAFFING.md     Phased staffing plan
docs/ARCHIVE_UE5.md  Full UE5 development archive (design reference)
UE5/                UE5 production scaffold (XiuXian.uproject, Source/, Config/, Content/); see UE5/README.md
tools/build_ue5_scaffold.py  Generates the UE5 scaffold from the archive
```

## Roadmap
- [x] MVP: starter village + training ground + experience-based leveling
- [x] Core loop: cave, market, alchemy room, inventory, saves
- [x] Payoff: breakthrough and tribulation presentation (prototype)
- [x] Mainland (1,000 km²) in an Endless Sea, with biomes, flight by realm, orbit, and star-map travel (prototype)
- [ ] Content expansion: secret realms, tournament, more scenes and monsters
- [x] UE5 project scaffold generated from the archive (not yet compiled in the editor)
- [ ] UE5 3A migration (Lumen / Nanite / World Partition)

## Icons and Credits
All icons are original AI-generated art in `assets/art/icons` (256 px). Source images are in `assets/art/src`. Each asset is logged in `docs/AIGeneration/ASSET_LOG.md`.

## License
See LICENSE.
