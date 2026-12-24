# Roadmap and honest status

This file records what is built, what is only partly built, and what is not built.
Update it when a phase is finished and tested. Do not mark a feature done without a test.

## Status

| Area | Status | Notes |
|---|---|---|
| Hero movement, jump, crouch, prone, head shake | Built, tested headless | Physics core in `js3d/physics.js` |
| Kick, punch, combo, dodge, fireball | Built, tested headless | Balance not playtested |
| Pick up and throw (force sets damage) | Built, tested headless | |
| Climbing (mantle onto rocks and house roofs) | Built, tested headless | |
| Sword flight | Built, tested headless | 80 m ceiling |
| Per-part hit reactions (hero) | Built, tested headless | Seven zones |
| Monster hit reactions | Built, tested headless | Sprite tilt only; sprites have no limbs |
| Space flight, planet launch, return | Built, tested headless | Newtonian thrust |
| 云岚星 landing and lift-off | Built, tested headless | |
| 云岚星 terrain: 20 km plain, curved ground, streamed chunks, rocks | Built, tested headless | Hash-generated craters |
| 云岚星 monsters | Built, tested headless | Wolves, boars, snakes |
| Smoothness on real hardware | **Not verified** | All tests ran headless at about 2 fps |
| Day-night cycle | Built, tested headless | One shared 600 s clock drives the local sun, the planet's spin, and the moon's spin. Bodies share one day length, which is a simplification |
| Planetary rotation | Built, tested headless | 600 s per turn; surface spins about its pole, stars stay fixed |
| Weather model (rain, cloud, wind, thunder, sandstorm) | Built, unit-tested | `js3d/weather.js`. Causal chain, no random switches. Constants are tuned, not measured against real climate |
| Weather in local scenes | Partly built | Sandstorm haze verified in a browser on 云岚星. Rain particles and thunder flashes are wired but not yet checked visually |
| Earthquake model | Built, unit-tested | `js3d/geo.js`. Stress builds on a fault and releases at its strength; magnitude from stress drop and area (Hanks-Kanamori) |
| Earthquakes in game | Built, browser-verified | 云岚星 has a fault. A quake fires about every 3 game minutes, shakes the camera, and shows its magnitude. Epicentre is fixed at 3 km east |
| Tsunami model | Built, unit-tested | Triggered by undersea Mw ≥ 7. Speed √(gh), 1/√r decay, Green's law shoaling. Simplification: initial wave is half the sea-floor slip |
| Tsunami in game | Not built | The game has no ocean area yet |
| Monster decisions (utility AI) | Built, partly browser-verified | `js3d/npc.js`. Flee when hurt, return to territory, hunt when hungry, rest, wander. Flee verified in browser |
| Villager routine | Built, partly browser-verified | Day: walk to work. Night: sleep at home or walk home. Flee from nearby monsters. Day-to-work verified; the walk home was only unit-tested |
| NPC dialog | Unchanged | Dialog choices are as before |
| UI layout review | Not reviewed | Needs a real browser check; headless screenshots cannot show Chinese text |

## Phases, in order

1. **Day-night cycle and planetary rotation.** Sun direction driven by a clock, with
   lighting and sky following it. Rotation rate comes from a stated day length.
2. **Weather from causes.** Humidity from evaporation over water, temperature from
   the sun angle, and altitude. Rain forms when humidity saturates; wind comes from pressure
   differences. Storms follow from these state variables, not from a random switch.
3. **Geophysical events.** Earthquakes from fault stress, tsunamis from a sea-floor
   displacement, sandstorms from wind over dry ground. Each needs a stated trigger.
4. **NPC decisions.** Each NPC type gets a behaviour list: needs, goals, and what it
   does when they are met or blocked.
5. **UI review.** Layout checked at 1280×720 and 1920×1080 in a real browser.

## Verification rule

Each phase ends with a headless test, a unit test where the logic is pure, and a
README update. Anything that is not verified stays marked as not verified.
