# The Immortal Cultivation Realm — Core Team Charter

The project is organized around specialist ownership and iron rules. Each lead is accountable for delivery and sign-off in their domain.

| Role | Scope | Key Deliverables | Code / Files |
|---|---|---|---|
| Executive Producer | Scope, milestones, four-phase roadmap | Phase sign-off, trade-off decisions | This file, README |
| Lead Systems Designer | Realm power, roots, golden fingers, karma, economy values | Balance tables and formulas | `js/data.js` |
| Combat Lead | Damage formulas, five-element interactions, skills, monster AI | Combat feel, balance | `js/world.js`, `js/engine.js` |
| Level Designer | Layouts for 10 scenes, portals, monster placement | Scene flow and pacing | `js/data.js` (SCENES) |
| Narrative / Quest Designer | Seven-act main quest, sect tasks, NPC dialogue | Story and quest flow | `js/data.js` (QUESTS, NPCS) |
| Engine Architect | Event bus, saves, state management | Bus channels, save schema | `js/engine.js` |
| UI / UX Engineer | HUD, panels, dialogue, tribulation sequence | Readability and input flow | `js/ui.js`, `css/style.css` |
| Technical Artist | Quality color scale, effects, presentation timing | Quality colors, particles, tribulation flash | `css/style.css`, `js/world.js` |
| Audio Designer | Procedural sound (current), then final music and SFX | Combat, level-up, and failure sounds | `js/ui.js` (sfx) |
| QA | Feature regression, balance regression, save compatibility | Test checklist | `docs/QA.md` (planned) |
| Localization | Simplified Chinese first, centralized strings | No hard-coded English player text | All player-visible text |
| Asset Pipeline | External asset intake, source records, naming rules | Source notes and credits | `docs/ARCHIVE_UE5.md` |

## Iron Rules (from the development archive)
1. No clipping: no visible object may pass through another.
2. Visible means collidable: decor, NPCs, and monsters all take part in collision (currently circle and rectangle colliders).
3. Player-visible text is Simplified Chinese; code identifiers are English.
4. External assets are renamed to Chinese on intake, archived in Chinese-named folders, and their source is recorded in the source-notes file and `CREDITS.md` (the source-notes filename follows the Chinese asset naming rule).

## Current Scope
- The current deliverable is a playable prototype: HTML5 + Canvas in the browser, single-player, offline. Numbers and story come from the full UE5 development archive.
- A full 3A version must be built in Unreal Engine 5.9 (C++20 + Blueprint, Lumen, Nanite, World Partition, PCG, Chaos physics). See the baseline and roadmap in `docs/ARCHIVE_UE5.md`.
