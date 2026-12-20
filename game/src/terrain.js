// Skyline Valley terrain: one deterministic height function, plus the
// features drawn on it — airport, city, lakes, a river, roads and fields.
// Everything the renderer and the physics need comes from here.
import { AIRPORT, WORLD_SEED } from './config.js';
import { fbm, noise2, createRandom } from './random.js';

const SEED = WORLD_SEED;

// A winding river: x as a function of z, from the northern mountains down
// to the lake in the south-west.
export function riverX(z) {
  return -1400 + Math.sin(z * 0.00045) * 420 + Math.sin(z * 0.0013) * 120;
}

export function terrainHeight(x, z) {
  // Base rolling valley.
  let h = 28 + fbm(x * 0.00045, z * 0.00045, SEED, 4) * 55;
  // Northern mountains rise steeply.
  const north = Math.max(0, (-z - 1600) / 1400);
  h += north * north * 420 + fbm(x * 0.0009, z * 0.0009, SEED + 7, 3) * 90 * north;
  // Gentle eastern hills.
  const east = Math.max(0, (x - 1900) / 1200);
  h += east * east * 130;
  // Flatten the airport apron and the lakeside strip so runways are level.
  h = flatten(h, x, z, AIRPORT.x, AIRPORT.z, 900, AIRPORT.groundY);
  h = flatten(h, x, z, -450, -2600, 420, 210);
  // Carve the river valley and the lake basin.
  const dRiver = Math.abs(x - riverX(z));
  if (dRiver < 260) h -= (1 - dRiver / 260) * 16;
  const dLake = Math.hypot(x + 1250, z + 950);
  if (dLake < 620) h -= (1 - dLake / 620) * 22;
  const dLake2 = Math.hypot(x + 950, z + 2950);
  if (dLake2 < 360) h -= (1 - dLake2 / 360) * 18;
  return h;
}

function flatten(h, x, z, cx, cz, radius, target) {
  const d = Math.hypot(x - cx, z - cz);
  if (d >= radius) return h;
  const t = 0.5 + 0.5 * Math.cos(Math.PI * (d / radius));
  return h * (1 - t) + target * t;
}

export function isWater(x, z) {
  if (isRunway(x, z) || isPickupStrip(x, z)) return false;
  if (Math.hypot(x + 1250, z + 950) < 560) return true;
  if (Math.hypot(x + 950, z + 2950) < 360) return true;
  return Math.abs(x - riverX(z)) < 55;
}

export function isRunway(x, z) {
  const dx = Math.abs(x - AIRPORT.x), dz = Math.abs(z - AIRPORT.z);
  return dx < AIRPORT.runwayLength / 2 && dz < AIRPORT.runwayWidth / 2;
}

export function isPickupStrip(x, z) {
  return Math.abs(x + 450) < 260 && Math.abs(z + 2600) < 15;
}

export function isRoad(x, z) {
  // East-west road through the city and airport, north-south road to the lake.
  if (Math.abs(z - 620) < 9 && x > -600 && x < 2400) return true;
  if (Math.abs(x - 1650) < 9 && z > -800 && z < 1400) return true;
  if (Math.abs(x + 1250) < 9 && z > -2600 && z < 200) return true;
  return false;
}

// Field patch id for colouring farmland: -1 when not farmland.
export function fieldId(x, z) {
  if (isWater(x, z) || isRunway(x, z) || isRoad(x, z)) return -1;
  if (Math.abs(z) < 300 && Math.abs(x) < 700) return -1; // airport grass
  const cx = Math.floor(x / 520), cz = Math.floor(z / 520);
  const n = noise2(cx * 1.7, cz * 1.7, SEED + 31);
  if (n < -0.35) return ((cx * 7 + cz * 13) % 3 + 3) % 3;
  return -1;
}

// City buildings: deterministic boxes near (1700, 700).
export function buildCity() {
  const rnd = createRandom(SEED + 55);
  const list = [];
  for (let i = 0; i < 46; i++) {
    const x = 1250 + rnd() * 950;
    const z = 350 + rnd() * 750;
    if (Math.abs(z - 620) < 40) continue;
    const w = 28 + rnd() * 42, d = 28 + rnd() * 42;
    const h = 18 + rnd() * rnd() * 90;
    list.push({ x, z, w, d, h, shade: 0.75 + rnd() * 0.25 });
  }
  return list;
}

// Trees: deterministic scatter, kept out of runways, roads and water.
export function buildTrees() {
  const rnd = createRandom(SEED + 91);
  const list = [];
  for (let i = 0; i < 420; i++) {
    const x = (rnd() - 0.5) * 5200;
    const z = (rnd() - 0.5) * 5200;
    if (isWater(x, z) || isRunway(x, z) || isRoad(x, z)) continue;
    if (Math.abs(z) < 260 && Math.abs(x) < 700) continue;
    const h = terrainHeight(x, z);
    if (h > 320) continue;
    list.push({ x, z, y: h, r: 7 + rnd() * 9, shade: 0.6 + rnd() * 0.4 });
  }
  return list;
}

// Clouds: big soft billboards drifting slowly.
export function buildClouds() {
  const rnd = createRandom(SEED + 13);
  const list = [];
  for (let i = 0; i < 26; i++) {
    list.push({
      x: (rnd() - 0.5) * 7000, z: (rnd() - 0.5) * 7000,
      y: 420 + rnd() * 260, r: 180 + rnd() * 260, speed: 3 + rnd() * 4,
    });
  }
  return list;
}
