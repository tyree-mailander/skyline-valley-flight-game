// Skyline Valley — tuning, palette and mission definitions in one place.
// All speeds in m/s, distances in metres, angles in degrees. The world is
// deterministic: the same seed always builds the same valley.
export const STEP = 1 / 60;
export const WORLD_SEED = 20261220;

export const PLANE = {
  name: 'Kestrel SV-1',
  // Take-off / stall speeds (clean vs full flaps), in m/s.
  stallClean: 30,
  stallFlaps: 23,
  maxSpeed: 95,
  cruiseSpeed: 62,
  thrust: 18,          // m/s^2 at full throttle, sea level
  boostThrust: 10,     // extra while Shift is held
  dragK: 0.0021,
  flapDrag: 0.003,
  brakeDrag: 0.004,
  rollRate: 95,        // deg/s at full roll input
  turnFromBank: 0.55,  // heading change per degree of bank
  pitchRate: 42,       // deg/s from mouse pitch
  climbFactor: 0.9,
  fuelCapacity: 100,   // percent
  fuelBurn: 0.14,      // %/s at full throttle
  gearDrag: 0.0012,
};

export const AIRPORT = {
  x: 0, z: 0, heading: 90, // runway runs east-west
  runwayLength: 1200, runwayWidth: 44,
  groundY: 24,
};

export const MISSIONS = [
  {
    id: 'hopper',
    key: '1',
    name: 'Island Hopper',
    short: 'Take off, fly 5 rings, land home',
    desc: 'Take off from Skyline Valley runway, fly the five golden rings in order, then land back on the runway. Gear down, slow and gentle — or it does not count.',
    timeLimit: 720,
    rings: [
      { x: 900, y: 160, z: -500, r: 55 },
      { x: 1700, y: 220, z: -1400, r: 55 },
      { x: 900, y: 300, z: -2200, r: 55 },
      { x: -600, y: 260, z: -1800, r: 55 },
      { x: -900, y: 170, z: -600, r: 55 },
    ],
    finish: { kind: 'land', x: 0, z: 0 },
  },
  {
    id: 'race',
    key: '2',
    name: 'Sunset Race',
    short: 'Six rings against the clock',
    desc: 'A timed race: six rings, low and fast, then land on the runway before the clock runs out. Speed helps; the hills do not forgive.',
    timeLimit: 360,
    rings: [
      { x: 800, y: 130, z: 600, r: 50 },
      { x: 1800, y: 180, z: 200, r: 50 },
      { x: 2200, y: 240, z: -1000, r: 50 },
      { x: 1200, y: 320, z: -2100, r: 50 },
      { x: -800, y: 240, z: -1600, r: 50 },
      { x: -1100, y: 150, z: 300, r: 50 },
    ],
    finish: { kind: 'land', x: 0, z: 0 },
  },
  {
    id: 'rescue',
    key: '3',
    name: 'Mountain Rescue',
    short: 'Land at the lake strip, bring them home',
    desc: 'Fly north to the mountain lake, land on the short lakeside strip to pick up the stranded hikers, then fly home and land on the main runway. Two landings, one tank of fuel.',
    timeLimit: 720,
    rings: [
      { x: 500, y: 200, z: -1200, r: 55 },
      { x: -200, y: 380, z: -1900, r: 55 },
    ],
    finish: { kind: 'land', x: 0, z: 0 },
    pickup: { x: -450, z: -2600, heading: 90, runwayLength: 520, runwayWidth: 30 },
  },
];

export const PALETTE = {
  skyTop: '#2f6fd0', skyMid: '#7fb2e8', skyLow: '#cfe6f7',
  sun: '#fff3c4', cloud: 'rgba(255,255,255,0.92)',
  grass: '#5da24a', grassDry: '#8aa84f', fieldA: '#a89a5a', fieldB: '#6f9a55',
  fieldC: '#9a8055', forest: '#2f6b2e', hill: '#6f8f57', rock: '#8d8578',
  snow: '#eef2f5', water: '#2f7fc4', river: '#3a8fd0', road: '#5a5a5e',
  runway: '#3c3f45', runwayLine: '#f5f5e8', taxi: '#4a4d52',
  city: '#9aa0a8', building: '#b8bcc4', buildingTop: '#d7dae0',
  plane: '#e8483f', planeTrim: '#f7f3e8', planeDark: '#33363b',
  ring: '#ffb400', ringNext: '#ffd94d',
  hud: '#eaf6ff', hudWarn: '#ff5340', hudGood: '#7dff9a', panel: 'rgba(10,18,28,0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'skyline-valley.best';
