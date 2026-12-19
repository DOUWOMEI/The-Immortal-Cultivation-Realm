# The Immortal Cultivation Realm

A real-time 3D cultivation RPG built with Three.js. You start as a nameless village youth with a random origin, spiritual root, and golden finger, and rise through the training grounds toward the sect.

## Run
Download or clone the project, then double-click `index.html` to open it in a browser. No server or install is needed (Chrome, Edge, Firefox or Safari with WebGL 2).

If you prefer a local server: `python3 -m http.server 8000`, then visit http://localhost:8000

## Tests
Headless logic tests (formulas, scene reachability, quests, breakthroughs, sect tasks, saves, UE5 scaffold):
```
node tests/run.js
```

## Controls
| Key | Action |
|---|---|
| Mouse drag | Orbit the camera |
| Mouse wheel | Zoom |
| W A S D | Move |
| Shift | Sprint |
| J | Sword swing (turns to the nearest beast in range) |
| 1 | Fireball (costs mana, short cooldown) |
| E | Talk to an NPC, or use a portal |
| C | Character panel |
| Esc | Close dialogue or panel |

## Current Scope
- **Scenes:** 新手村 (village) and 练武场 (training ground), linked by a portal.
- **Combat:** beasts wander, aggro, chase, attack, drop items and stones, and respawn.
- **Quests:** the first quest (defeat wolves) is tracked on the HUD.
- **Dialogue:** the village chief and the training-ground portal are wired up; other NPCs and systems from the design archive are not yet ported to the 3D build.
- **Saves:** stored in browser local storage.

## Repository Layout
```
index.html           Entry point (3D game page)
js3d/main3d.js       Game loop, input, combat, AI, dialogue, HUD
js3d/scene3d.js      Procedural world, sky, props, characters, effects
js/data.js           Content data (realms, roots, skills, monsters, NPCs, quests, scenes)
js/engine.js         Engine layer (player state, combat formulas, cultivation, economy, saves)
vendor/three/        Vendored Three.js 0.170.0 (MIT)
tests/run.js         Headless logic tests
tools/               UE5 scaffold generator
UE5/                 Unreal Engine 5 project scaffold (separate track)
docs/                Design archive and team notes
```
