// Game state: screens, missions, rings, scoring, win and fail.
// The world owns the plane, the clock and the mission; the renderer only
// draws what the world says is there.
import { MISSIONS, PLANE, STEP } from './config.js';
import { createPlane, stepPlane } from './physics.js';
import { isRunway, isPickupStrip, terrainHeight } from './terrain.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

export function createWorld(missionIndex = 0) {
  const mission = MISSIONS[missionIndex];
  return {
    missionIndex,
    mission,
    plane: createPlane(),
    screen: SCREEN_TITLE,
    time: 0,
    ringIndex: 0,
    ringsDone: 0,
    score: 0,
    best: 0,
    message: '',
    messageUntil: 0,
    pickedUp: false,
    landedAtPickup: false,
    view: 'chase', // 'chase' | 'cockpit'
    showMap: false,
    showHelp: false,
    muted: false,
    stats: { takeoffs: 0, landings: 0, rings: 0, crashes: 0 },
    events: [],
  };
}

export function resetMission(world) {
  const mission = world.mission;
  world.plane = createPlane();
  world.time = 0; world.ringIndex = 0; world.ringsDone = 0;
  world.score = 0; world.pickedUp = false; world.landedAtPickup = false;
  world.screen = SCREEN_PLAY;
  world.message = mission.name + ' — throttle up with W, lift off past 60 kt';
  world.messageUntil = 6;
  world.events = [];
}

function say(world, text, seconds = 4) {
  world.message = text;
  world.messageUntil = world.time + seconds;
}

function ringReached(world, ring) {
  const p = world.plane;
  const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
  return d < ring.r;
}

function onRunway(p) { return isRunway(p.x, p.z); }
function onPickup(p) { return isPickupStrip(p.x, p.z); }

/** Advance the world one fixed step. Returns event strings from physics. */
export function stepWorld(world, ctl, dt = STEP) {
  if (world.screen !== SCREEN_PLAY) return [];
  world.time += dt;
  const events = stepPlane(world.plane, ctl, dt);
  const p = world.plane;
  const m = world.mission;

  for (const e of events) {
    if (e === 'takeoff') {
      // One bonus per real take-off, not one per bounce over a bump.
      if (world.time - (world.lastTakeoffAt || -99) > 15) {
        world.lastTakeoffAt = world.time;
        world.stats.takeoffs++; say(world, 'Airborne! Gear up with G when you are clear.'); world.score += 50;
      }
    }
    if (e === 'stall') say(world, 'STALL — nose down, add throttle!', 3);
    if (e === 'fuel-out') say(world, 'Fuel empty — glide to the runway!', 6);
    if (e === 'hard-landing') { world.stats.landings++; say(world, 'Hard landing! That one hurt the airframe.'); }
    if (e === 'rough-landing') say(world, 'Rough landing — next time use the runway.'); 
    if (e === 'water') { world.stats.crashes++; return fail(world, 'You ditched in the water. The Kestrel is a plane, not a boat.'); }
    if (e === 'crash') { world.stats.crashes++; return fail(world, 'Crashed. The valley wins this round.'); }
  }

  // Rings, in order.
  if (world.ringIndex < m.rings.length) {
    const ring = m.rings[world.ringIndex];
    if (ringReached(world, ring)) {
      world.ringIndex++; world.ringsDone++; world.stats.rings++;
      world.score += 100 + Math.round(p.speed);
      world.events.push('ring');
      say(world, `Ring ${world.ringsDone} of ${m.rings.length} — nice flying!`);
      if (world.ringIndex >= m.rings.length) say(world, 'All rings done — now land on the runway!', 5);
    }
  }

  // Rescue pickup: land on the lakeside strip after the rings.
  if (m.pickup && world.ringIndex >= m.rings.length && !world.pickedUp) {
    if (p.onGround && onPickup(p) && p.speed < 12) {
      world.pickedUp = true; world.landedAtPickup = true; world.stats.landings++;
      world.score += 200;
      say(world, 'Hikers aboard! Now fly home and land on the main runway.', 6);
    }
  }

  // Landing to finish: all rings done (and pickup done, if any), on the
  // runway, slow, gear down, gentle descent.
  if (world.ringIndex >= m.rings.length && (!m.pickup || world.pickedUp)) {
    if (p.onGround && onRunway(p) && p.speed < 45 && p.gearDown && p.damage < 100) {
      // Require a real touchdown, not just rolling along the runway at start.
      if (world.stats.takeoffs > 0 || world.time > 20) {
        world.stats.landings++;
        const timeBonus = Math.max(0, Math.round((m.timeLimit - world.time) * 2));
        world.score += 300 + timeBonus;
        return win(world, `Landed safely. Mission complete in ${fmtTime(world.time)} — score ${world.score}.`);
      }
    }
  }

  if (world.time > m.timeLimit) return fail(world, 'Out of time. The mission clock ran out.');
  if (p.damage >= 100) { world.stats.crashes++; return fail(world, 'Airframe destroyed.'); }
  if (p.fuel <= 0 && p.onGround && p.speed < 2 && world.ringIndex < m.rings.length) {
    return fail(world, 'Out of fuel, short of the target.');
  }
  return events;
}

function win(world, text) {
  world.screen = SCREEN_WIN;
  world.message = text;
  world.best = Math.max(world.best, world.score);
  world.events.push('win');
  return ['win'];
}

function fail(world, text) {
  world.screen = SCREEN_OVER;
  world.message = text;
  world.best = Math.max(world.best, world.score);
  world.events.push('crash');
  return ['fail'];
}

export function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function nextRing(world) {
  return world.ringIndex < world.mission.rings.length ? world.mission.rings[world.ringIndex] : null;
}

export function groundAt(x, z) { return terrainHeight(x, z); }
