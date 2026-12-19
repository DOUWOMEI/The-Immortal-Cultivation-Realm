# World Scale and Universe Design

## 1. Target versus what this build delivers

| Item | Target requested | This build |
|---|---|---|
| Mainland | 800–1,250 km² (GTA VI reference, ten times GTA VI's land), with the Endless Sea as a reference ocean | One bounded continent of 1,000 km² in an unbounded sea, six provinces (`js/worldgen.js`) |
| Ocean | Endless Sea, reference the real Pacific Ocean | Unbounded sea outside the coastline; deep water beyond a 2 % shelf (`wgBiome`) |
| Universe | Observable universe as the scale reference | Display figures only; procedural galaxy of 64 × 64 sectors (`js/cosmos.js`) |
| Flight | Fly off-planet at a set level | Ground flight at Foundation Establishment, orbit at Golden Core, galaxy map at Nascent Soul |
| Realism | Real figures shown; the galaxy map is stylized | Real scale figures in `js/worldscale.js`; galaxy map not to scale |

All size figures live in one file, `js/worldscale.js` (`SCALE`, `SCALE_DERIVED`). Tests read the same constants.

### 1.1 How the mainland target was set

**Decision (2026-12-19):** the mainland is **1,000 km²**, the midpoint of the 800–1,250 km² range.

- GTA VI reference: Rockstar says its map is about twice GTA V's. Community measurements put GTA V at about 76 km² total, about 48–50 km² of land, and GTA VI land at about 80–125 km². Ten times that gives 800–1,250 km².
- Earlier, the request asked for "ten times the current mainland". The current build was measured for comparison: the largest contiguous walkable landmass was **8.82 km²** (sampled with a 4-neighbour flood fill in a 1,600 km² window, commit `8d543a4`). The 1,000 km² target is therefore about **113×** the current build. The GTA reading was chosen deliberately, and it is what this document records.
- Generated continent: 999.3 km², within 0.1 % of target, measured on the biome function. The coastline radius is about 17.7 km.
- Production note: this is a design target. Walking across the continent at the current speed (about 62 m/s in-world) takes roughly 10 minutes. The UE5 build should set travel pacing and authored content density against the real area.

### 1.2 Reference figures

| Figure | Value | Source |
|---|---|---|
| Earth surface | 510.07 million km² | [Wikipedia, Earth](https://en.wikipedia.org/wiki/Earth) |
| Earth land | 148.94 million km² (29.2 %) | Wikipedia, Earth |
| Pacific Ocean | 165.25 million km² (about 32 % of Earth's surface, larger than all land) | [Wikipedia, Pacific Ocean](https://en.wikipedia.org/wiki/Pacific_Ocean); [Britannica](https://www.britannica.com/place/Pacific-Ocean) |
| Milky Way | About 100,000 light-years across (disc; estimates range from about 87,400 to 200,000) | Simple Wikipedia, EBSCO, Astronomy Trek (2024) |
| Observable universe | About 93 billion light-years across | [ScienceInsights](https://scienceinsights.org/how-much-of-the-universe-can-we-see/), [SpaceDaily](https://spacedaily.com/t-universe-13-8-billion-years-93-billion-light-years-46-5/) |
| Galaxies in the observable universe | About 2 trillion (±0.7 trillion) | [World of Physics](https://world-of-physics.com/blog/how-many-galaxies-are-in-the-universe/) (Conselice et al., 2016) |

Scale comparisons, computed in `SCALE_DERIVED`:

- The mainland (1,000 km²) is about 0.00067 % of Earth's land.
- The Pacific Ocean is about 165,000 times the mainland's area.
- The observable universe is about 9.3 × 10⁵ Milky Ways across (93 billion ÷ 100,000 ly).

## 2. Scale ladder (in-game)

| Layer | In-game representation | Real-world reference |
|---|---|---|
| Ground tile | 1 tile = 10 m (24 px) | Human-scale movement |
| Chunk | 24 × 24 tiles (240 m) | Streaming unit |
| Mainland | One continent, 1,000 km², six provinces, coast drawn from a seeded curve | Continent scale, curvature not modeled |
| Endless Sea | Unbounded water beyond the coast; 2 % shelf, then deep water | Pacific-scale ocean (reference only) |
| Orbit | Stylized planet disk with the same terrain sampled | Low Earth orbit at a few hundred km |
| Sector | 1 sector = one cell of the galaxy map | Abstract |
| Galaxy | 64 × 64 sectors; density falls off from the centre | Disk galaxy, stylized |
| Observable universe | Display figures only | Diameter about 93 billion light-years; about 2 trillion galaxies (2016 estimate, ±0.7 trillion) |

Sources for the observable-universe figures: [ScienceInsights](https://scienceinsights.org/how-much-of-the-universe-can-we-see/), [World of Physics](https://world-of-physics.com/blog/how-many-galaxies-are-in-the-universe/) (Conselice et al., 2016), [SpaceDaily](https://spacedaily.com/t-universe-13-8-billion-years-93-billion-light-years-46-5/).

## 3. Cultivation universe: Nine-Heaven Star River

The galaxy is divided into nine concentric realms, mirroring the nine major realms in the design archive.

- **Centre (Tribulation Transcendence realm)**: the most spiritual region. Spiritual density multiplier 2.2×.
- **Rim (Qi Refining realm)**: the thinnest spiritual density, 1.0×.
- Intermediate rings step through Foundation Establishment, Golden Core, Nascent Soul, Spirit Transformation, Void Refinement, Body Integration, and Mahayana.

Inspiration from astronomy: the galactic habitable zone (planets far enough from the core to avoid radiation, close enough to have heavy elements), and the observable universe's observer-centred view. The home planet is placed in the Golden Core ring.

## 4. Progression and flight

| Realm | Ability |
|---|---|
| Foundation Establishment | Ground flight: fly over land and water on the planet (press G) |
| Golden Core | Ascent: climb from the planet into orbit (press R on the surface) |
| Nascent Soul | Star-map travel: travel between star systems (press N in orbit) |

Travel costs spirit stones (fuel). Systems in denser spiritual rings multiply experience gained there.

## 5. Determinism and persistence

All terrain, beasts, and star systems come from seeds. The same seed always produces the same world, so saves only store the player's position and progress, not the world. Chunks are streamed in and out; a beast killed inside a chunk respawns when that chunk is loaded again.

## 6. Known limits (honest)

- The world is a flat 2D plane with one continent. Curvature and a true 3D sphere need the UE5 build (World Partition, PCG).
- The mainland is 1,000 km² in the browser build. The UE5 build should author it at full scale.
- Province names are provisional translations of the archive's six provinces. The Eastern Sea province is a land sector here, while the archive describes it as an archipelago.
- Orbit view is a stylized projection, not a physically accurate globe.
- Authored content (towns, quests, NPCs) covers only the original scenes; the planet is procedural terrain plus beasts.
- The galaxy is 64 × 64 sectors, not a full galaxy.

## 7. Terrain tuning (as built)

Terrain is generated by `js/worldgen.js` from a fixed seed (`PLANET_SEED = 20261219`).

- **Coastline** sets water and beaches. The coast is a closed curve, `radius(θ) = R · shape(θ)`, with three harmonics and about ±3 % noise jitter. R is solved at load time so the area equals `SCALE.MAINLAND_LAND_KM2`.
- **Shelf and beach**: a 3 % band inside the coast is beach. A 2 % band outside is shallow ocean, and beyond that is deep water.
- **Inland** uses value noise for elevation and moisture. Lakes are the lowest 2 % of inland elevation.

Inland thresholds are in the table `WG`. They were set from measured quantiles of inland noise (median elevation 0.50), not from the old planet's 55 % water.

| Parameter | Value | Meaning |
|---|---|---|
| `WG_LAKE_LEVEL` | 0.25 | Inland elevation below this is a lake (about 2 % of inland tiles) |
| `WG.mountainLevel` | 0.745 | Inland elevation above this is mountain |
| `WG.snowLevel` | 0.80 | Inland elevation above this is snow |
| `WG.forestMoisture` | 0.555 | Moisture above this on land is forest |
| `WG.dryMoisture` | 0.42 | Moisture below this on land is wasteland |
| `WG_COAST_HARMONICS` | 3 terms | Coastline shape: order, amplitude, phase |
| `WG_SHORE` / `WG_SHELF` | 0.03 / 0.02 | Beach band (inside) and shallow shelf (outside), as fractions of the coastal radius |

**Measured biome shares of the mainland** (4-tile step sample over the land, 999 km²):

| Biome | Share of land |
|---|---|
| Grassland | 33.6 % |
| Wasteland | 25.9 % |
| Forest | 31.4 % |
| Beach | 5.9 % |
| Mountain | 1.4 % |
| Inland lake | 1.4 % |
| Snow | 0.4 % |

About 97 % of mainland tiles are walkable. Provinces range from about 9 % (central) to 21 % (northern and western) of the land.

**Earlier figures were wrong.** The previous version of this section said "about 59 % water". That was measured on the old unbounded planet and does not describe the mainland. The thresholds are now measured against the mainland and the old figures are removed.

Tests in `tests/run.js` check that the mainland area matches the target within 3 %, that the sea surrounds it on every bearing, that deep water continues far from the coast, that there are six provinces, and that deep water is never walkable.
