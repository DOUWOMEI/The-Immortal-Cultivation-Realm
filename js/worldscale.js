/* ============================================================
   World scale: one source of truth for every size in the game.
   Real-world references are cited in docs/WORLD_SCALE.md (section 1).
   Game targets are design decisions, stated as numbers so they can be changed in one place.
   ============================================================ */
'use strict';

const SCALE = Object.freeze({
  /* ---- Real-world references ---- */
  EARTH_RADIUS_KM: 6371,            // mean radius
  EARTH_SURFACE_KM2: 510072000,     // total surface
  EARTH_LAND_KM2: 148940000,        // land surface
  PACIFIC_KM2: 165250000,           // Pacific Ocean: the real-world reference for the Endless Sea
  MILKY_WAY_DIAM_LY: 100000,        // galactic disc, about 100,000 light-years across
  OBSERVABLE_DIAM_LY: 93e9,         // observable universe, about 93 billion light-years across
  OBSERVABLE_GALAXIES: 2e12,        // about 2 trillion galaxies (Conselice et al., 2016; ±0.7 trillion)
  OBSERVABLE_GALAXIES_ERR: 0.7e12,

  /* ---- Game targets ---- */
  TILE_M: 10,                       // one tile is 10 metres in-world
  // Mainland target (decision: GTA VI reference, midpoint of the 800–1,250 km² range that
  // docs/WORLD_SCALE.md derives from GTA VI's 80–125 km² land estimates, times ten).
  MAINLAND_LAND_KM2: 1000,
  // Measured on the previous build (js/worldgen.js at commit 8d543a4): the largest contiguous
  // walkable landmass was 8.82 km² inside a 1,600 km² window. Kept for comparison only.
  PREVIOUS_MAINLAND_KM2: 8.82,
  GALAXY_GRID: 64,                  // star map is 64 × 64 sectors across one galaxy
});

/* Derived figures. Everything here is computed, never typed in twice. */
const SCALE_DERIVED = Object.freeze({
  // Mainland land area as a share of Earth's land, and its size against the Pacific.
  mainlandShareOfEarthLand: SCALE.MAINLAND_LAND_KM2 / SCALE.EARTH_LAND_KM2,
  pacificOverMainland: SCALE.PACIFIC_KM2 / SCALE.MAINLAND_LAND_KM2,
  // Light-years per star-map sector, so the 64-sector map spans one real galaxy.
  lyPerSector: SCALE.MILKY_WAY_DIAM_LY / SCALE.GALAXY_GRID,
  // How many Milky Ways fit side by side across the observable universe.
  milkyWaysAcrossUniverse: SCALE.OBSERVABLE_DIAM_LY / SCALE.MILKY_WAY_DIAM_LY,
  // Mainland relative to the previous build's measured landmass.
  mainlandVsPrevious: SCALE.MAINLAND_LAND_KM2 / SCALE.PREVIOUS_MAINLAND_KM2,
  // Mainland as a share of the Pacific Ocean (for the Endless Sea comparison).
  mainlandShareOfPacific: SCALE.MAINLAND_LAND_KM2 / SCALE.PACIFIC_KM2,
});
