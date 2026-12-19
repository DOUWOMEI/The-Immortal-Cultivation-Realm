# World Scale and Universe Design

## 1. Target versus what this build delivers

| Item | Target requested | This build |
|---|---|---|
| Planet surface | Endless land and oceans on one planet | Procedural, unbounded terrain (seeded, chunk-streamed), 2D top-down |
| Land area | About 10× GTA VI | Not authored. Unbounded procedural world; content density is the limit |
| Flight | Fly off-planet at a set level | Ground flight at 筑基 (Foundation), orbit at 金丹 (Core), galaxy map at 元婴 (Nascent Soul) |
| Universe | Full universe with a cultivation realm | Procedural galaxy of star systems, with a cultivation core and rim |
| Realism | Observable-universe inspiration | Real scale figures shown; the galaxy map is a stylized model, not to scale |

**Reference figures (for GTA VI comparison).** Rockstar has said the GTA VI map is about twice GTA V's. Community measurements of GTA V put it at about 76 km² total, roughly 48–50 km² of land. Measurements of GTA VI vary widely; land estimates range from about 80 to 125 km². A 10× target therefore means roughly 800–1,250 km² of land. The procedural planet is unbounded, but authored content (cities, towns, quests) is what the footprint is measured by, and that is the limit of this build.

## 2. Scale ladder (in-game)

| Layer | In-game representation | Real-world reference |
|---|---|---|
| Ground tile | 1 tile = 10 m (24 px) | Human-scale movement |
| Chunk | 24 × 24 tiles (240 m) | Streaming unit |
| Planet | Infinite terrain plane; oceans cover roughly half the generated area | Earth-like surface, curvature not modeled |
| Orbit | Stylized planet disk with the same terrain sampled | Low Earth orbit at a few hundred km |
| Sector | 1 sector = one cell of the galaxy map | Abstract |
| Galaxy | 64 × 64 sectors; density falls off from the centre | Disk galaxy, stylized |
| Observable universe | Display figures only | Diameter about 93 billion light-years; about 2 trillion galaxies (2016 estimate, ±0.7 trillion) |

Sources for the observable-universe figures: [ScienceInsights](https://scienceinsights.org/how-much-of-the-universe-can-we-see/), [World of Physics](https://world-of-physics.com/blog/how-many-galaxies-are-in-the-universe/) (Conselice et al., 2016), [SpaceDaily](https://spacedaily.com/t-universe-13-8-billion-years-93-billion-light-years-46-5/).

## 3. Cultivation universe: 九天星河

The galaxy is divided into nine concentric realms, mirroring the nine major realms in the design archive.

- **Centre (渡劫界)**: the most spiritual region. Spiritual density multiplier 2.2×.
- **Rim (练气界)**: the thinnest spiritual density, 1.0×.
- Intermediate rings step through 筑基, 金丹, 元婴, 化神, 炼虚, 合体, 大乘.

Inspiration from astronomy: the galactic habitable zone (planets far enough from the core to avoid radiation, close enough to have heavy elements), and the observable universe's observer-centred view. The home planet is placed in the 金丹 ring.

## 4. Progression and flight

| Realm | Ability |
|---|---|
| 筑基 (Foundation) | 御器飞行: fly over land and water on the planet (press G) |
| 金丹 (Core) | 升空: climb from the planet into orbit (press R on the surface) |
| 元婴 (Nascent Soul) | 星图航行: travel between star systems (press N in orbit) |

Travel costs spirit stones (fuel). Systems in denser spiritual rings multiply experience gained there.

## 5. Determinism and persistence

All terrain, beasts, and star systems come from seeds. The same seed always produces the same world, so saves only store the player's position and progress, not the world. Chunks are streamed in and out; a beast killed inside a chunk respawns when that chunk is loaded again.

## 6. Known limits (honest)

- The planet is a flat plane in 2D. Curvature and a true 3D sphere need the UE5 build (World Partition, PCG).
- Orbit view is a stylized projection, not a physically accurate globe.
- Authored content (towns, quests, NPCs) covers only the original scenes; the planet is procedural terrain plus beasts.
- The galaxy is 64 × 64 sectors, not a full galaxy.
