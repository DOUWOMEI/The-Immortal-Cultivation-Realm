# The Immortal Cultivation Realm

A real-time 3D cultivation RPG built with Three.js. You begin in orbit above a planet modelled on Earth's continents, then descend to a starter village. You start as a nameless village youth with a random origin, spiritual root, and golden finger, and rise through the training grounds toward the sect.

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
| G | Descend from orbit to the village (from the planet view) |
| R | Ascend back to orbit (from the village) |
| Mouse drag | Orbit the camera (on the planet: rotate the globe) |
| Mouse wheel | Zoom |
| W A S D | Move |
| Shift | Sprint |
| Ctrl (hold) | Crouch (slow, low profile) |
| Space | Jump (about 1.6 m, physics-based landing) |
| J | Sword combo, three hits (turns to the nearest beast in range) |
| K | Kick |
| I | Punch (alternates right and left) |
| F | Pick up a loose object; press F again and hold to charge, release to throw |
| X | Dodge with brief invulnerability |
| Z | Lie down / get up (crawl slowly while prone) |
| Q | Head shake (gesture) |
| V | Sword flight on or off (Space climbs, Ctrl descends, ceiling 80 m) |
| B | Climb onto a nearby rock (walk off the edge to drop down) |
| L | From the Earth view: launch into space (free flight with Newtonian thrust) |
| T | Warp (×40) while in space |
| G | In space: land on 云岚星 (within 5 km of its surface, under 80 m/s), or return to the Earth view (within 300 km of Earth) |
| R | On 云岚星: lift off back into space |
| Tab | Lock on to the nearest beast |
| 1 | Fireball (costs mana, short cooldown) |
| E | Talk to an NPC, or use a portal |
| C | Character panel |
| Esc | Close dialogue or panel |

## Current Scope
- **Planet:** 6,371 km radius, Earth-style continents placed from real latitude and longitude, oceans, clouds and atmosphere. Relief is exaggerated ×15 so mountains are visible from orbit; continent shapes are approximate, not survey-accurate.
- **Scenes:** 新手村 (village) at the Zhengzhou position, and 练武场 (training ground), linked by a portal.
- **Art:** hero, monsters and spirit pines are AI-generated sprites (see `docs/AIGeneration/ASSET_LOG.md`, rights pending); terrain, sky, rocks and buildings are procedural.
- **Combat:** beasts wander, aggro, chase, telegraph attacks, drop items and stones, and respawn. Thrown objects deal impact damage from kinetic energy (½·mass·speed²); objects take damage too and break.
- **Physics:** gravity, jumps, landings and projectile motion are integrated per frame (`js3d/physics.js`, unit-tested in `tests/run.js`).
- **Climbing:** boulders up to about 2.6 m are climbable by mantling (B). Houses and trees are not yet climbable.
- **Space:** launch from orbit with L. Newtonian thrust (W/A/S/D, Space and Ctrl for radial up and down, Shift to boost, X to brake). Earth and the second world 云岚星 exert gravity and are hard surfaces. Landing on 云岚星 opens a grey wasteland area (rocks, craters, no monsters yet). It is a 20 × 20 km cratered plain with about 5 m of relief and rocks. The ground curves away from the landing point on a 2,500 km radius (about 0.8 m drop at 2 km, 5 m at 5 km, 23 m at 11 km).
- **Hit reactions:** the hero reacts by body part. Front hits lean the torso, heavy front hits snap the head, side hits flinch that arm, back hits arch the spine, and heavy low hits buckle that knee.
- **Monsters:** they are 2D sprites, so they cannot have limb animation. They react by direction instead: a side hit tilts the sprite toward the impact, a front hit recoils, and a back hit staggers it.
- **Planet terrain (done):** 云岚星's plain streams in 50 m chunks, keeping a 9 × 9 window (450 m) around the hero loaded. Rocks stream with their chunks, about one per chunk on average, so they load and unload as you move.
- **Monsters on 云岚星:** six wolves, boars, and snakes spawn around the landing point. They use the same fighting and hit reactions as elsewhere.
- **Day and night:** local scenes run a 600 s day. The sun, sky, and light follow it. Space and planet views keep the base sun.
- **Planetary rotation:** the planet's surface turns about its pole once per 600 s. The landing point's sunlight changes with the spin, so it has day and night. The stars stay fixed.
- **One clock:** a shared 600 s game day drives the local sun, the planet's spin, and the moon's spin. All bodies share one day length, which is a simplification.
- **Weather (model):** `js3d/weather.js` computes temperature, evaporation, cloud, rain, wind, thunder, and sandstorm from the sun, the water fraction, and the day clock. The 云岚星 area is dry, so it gets sandstorms and no rain. Tests check the causal rules (`node tests/run.js`).
- **Weather (in game):** a dust haze appears in sandstorms, verified in a browser. Rain particles and thunder flashes are wired but not yet checked visually.
- **Earthquakes:** 云岚星 has a fault. Stress builds until it ruptures, and the magnitude comes from the stress drop and fault area. A quake shakes the camera and shows its magnitude. Verified in a browser.
- **Tsunamis:** the model is in `js3d/geo.js` and tested. The game has no ocean area yet, so tsunamis don't occur in play.
- **Monster decisions:** each monster scores flee, return, hunt, rest, and wander from its health, energy, and distances. A badly hurt monster flees, and a hungry one hunts prey in reach.
- **Villager routine:** by day, villagers walk to their workplace. At night they sleep at home, or walk home if they are out. They flee nearby monsters.
- **Not yet built:** a full UI review (see `docs/ROADMAP.md`). Smoothness on real hardware still needs a browser check.
- **Quests:** the first quest (defeat wolves) is tracked on the HUD.
- **Dialogue:** the village chief and the training-ground portal are wired up; other NPCs and systems from the design archive are not yet ported to the 3D build.
- **Saves:** stored in browser local storage.

## Repository Layout
```
index.html           Entry point (3D game page; double-click to open)
js3d/main3d.js       Game loop, input, combat, AI, dialogue, HUD
js3d/scene3d.js      Procedural world, sky, props, sprite builders, effects
js3d/planet3d.js     Planet: terrain, oceans, clouds, atmosphere, stars
js3d/art.js          Embedded sprite art (data URIs, runs from file://)
assets/3d/art/       AI-generated art sources (transparent PNG)
docs/AIGeneration/   Asset log
js/data.js           Content data (realms, roots, skills, monsters, NPCs, quests, scenes)
js/engine.js         Engine layer (player state, combat formulas, cultivation, economy, saves)
vendor/three/        Vendored Three.js 0.170.0 (MIT)
tests/run.js         Headless logic tests
tools/               UE5 scaffold generator
UE5/                 Unreal Engine 5 project scaffold (separate track)
docs/                Design archive and team notes
```
