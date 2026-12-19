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
  // Baseline: largest contiguous walkable landmass of the previous build, measured on the
  // old generator (js/worldgen.js at commit 8d543a4): 8.82 km² enclosed, inside a 1,600 km² window
  // (method and numbers in docs/WORLD_SCALE.md section 1). The request is ten times that.
  BASELINE_MAINLAND_KM2: 8.82,
  MAINLAND_MULTIPLE: 10,
  MAINLAND_LAND_KM2: 88.2,          // = BASELINE_MAINLAND_KM2 * MAINLAND_MULTIPLE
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
  // Mainland as a share of the Pacific Ocean (for the Endless Sea comparison).
  mainlandShareOfPacific: SCALE.MAINLAND_LAND_KM2 / SCALE.PACIFIC_KM2,
});
