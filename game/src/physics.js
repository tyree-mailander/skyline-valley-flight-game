// Flight physics for the Kestrel SV-1: lift, drag, stall, crosswind, fuel
// and damage, in fixed 1/60 s steps. The model is deliberately simple and
// honest — speed makes lift, slow flight sinks, and a hard hit hurts.
import { PLANE, AIRPORT } from './config.js';
import { terrainHeight, isRunway, isPickupStrip, isWater } from './terrain.js';

export const WIND = { x: 6, z: -2 }; // steady crosswind, m/s, from the west

export function createPlane() {
  return {
    x: -520, y: AIRPORT.groundY + 2.2, z: 0,
    heading: 90, pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    gearDown: true, flaps: 0, // flaps: 0, 1, 2
    fuel: 100, damage: 0,
    onGround: true, airborne: false,
    verticalSpeed: 0, stalled: false,
    propAngle: 0,
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function deg(rad) { return rad * 180 / Math.PI; }
function rad(deg) { return deg * Math.PI / 180; }

/**
 * Advance the plane one step. `ctl` is the pilot's input for this step:
 * throttle (-1..1 change, or absolute when set), turn (-1..1), roll (-1..1),
 * pitch (-1..1, mouse), brake, boost. Returns events: 'takeoff' | 'crash' |
 * 'landed' | 'water' | 'fuel-out' (strings, possibly several).
 */
export function stepPlane(p, ctl, dt) {
  const events = [];
  const wasGround = p.onGround;

  // --- throttle, fuel, thrust ---
  if (ctl.throttleSet !== undefined) p.throttle = clamp(ctl.throttleSet, 0, 1);
  else p.throttle = clamp(p.throttle + (ctl.throttle || 0) * dt * 0.55, 0, 1);
  if (p.throttle > 0 && p.fuel > 0) {
    p.fuel = Math.max(0, p.fuel - PLANE.fuelBurn * p.throttle * dt * (ctl.boost ? 1.6 : 1));
  }
  const engineOut = p.fuel <= 0;
  if (engineOut && !p._fuelEvent) { p._fuelEvent = true; events.push('fuel-out'); }
  const thrust = engineOut ? 0 : PLANE.thrust * p.throttle + (ctl.boost && !engineOut ? PLANE.boostThrust : 0);

  // --- attitude ---
  const targetRoll = clamp((ctl.roll || 0) * 55 + (ctl.turn || 0) * 28, -60, 60);
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 4.5);
  const pitchInput = ctl.pitch || 0;
  const pitchTarget = clamp(pitchInput * 24, -22, 30);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 3.2);
  // Bank turns the aircraft; a stalled wing barely turns.
  const stallFactor = p.stalled ? 0.25 : 1;
  p.heading = (p.heading + Math.sin(rad(p.roll)) * PLANE.turnFromBank * 55 * stallFactor * dt * (p.speed / 60 + 0.25) + 360) % 360;

  // --- speed: thrust minus drag (drag grows with speed squared, flaps, gear, brake) ---
  const flapDrag = p.flaps * PLANE.flapDrag;
  const gearDrag = p.gearDown ? PLANE.gearDrag : 0;
  const brakeDrag = ctl.brake ? PLANE.brakeDrag : 0;
  const drag = (PLANE.dragK + flapDrag + gearDrag + brakeDrag) * p.speed * p.speed;
  let accel = thrust - drag;
  if (p.onGround) accel -= 2.5; // rolling resistance
  p.speed = Math.max(0, p.speed + accel * dt);
  if (p.speed > PLANE.maxSpeed) p.speed = PLANE.maxSpeed;

  // --- lift and vertical motion ---
  const stallSpeed = p.flaps === 2 ? PLANE.stallFlaps : p.flaps === 1 ? 26 : PLANE.stallClean;
  const wasStalled = p.stalled;
  p.stalled = !p.onGround && p.speed < stallSpeed;
  if (p.stalled && !wasStalled) events.push('stall');
  const lift = p.onGround ? 0 : (p.speed / stallSpeed);
  let vs = p.speed * Math.sin(rad(p.pitch)) * PLANE.climbFactor;
  if (p.stalled) vs -= 14 * (1 - p.speed / stallSpeed); // stalled wing sinks
  if (!p.onGround && lift < 1 && p.pitch <= 0) vs -= (1 - lift) * 6;
  if (p.onGround && p.speed > stallSpeed * 1.05 && p.pitch > 2) {
    p.onGround = false; p.airborne = true; events.push('takeoff');
  }
  p.verticalSpeed = vs;

  // --- move, with crosswind drift ---
  const h = rad(p.heading);
  const fx = Math.sin(h), fz = -Math.cos(h);
  p.x += (fx * p.speed + WIND.x * (p.onGround ? 0.15 : 0.55)) * dt;
  p.z += (fz * p.speed + WIND.z * (p.onGround ? 0.15 : 0.55)) * dt;
  p.y += vs * dt;
  p.propAngle += (2 + p.throttle * 40) * dt;

  // --- ground / water contact ---
  const ground = terrainHeight(p.x, p.z);
  const gearHeight = 2.2;
  if (p.y <= ground + gearHeight) {
    p.y = ground + gearHeight;
    const onRunway = isRunway(p.x, p.z) || isPickupStrip(p.x, p.z);
    const sink = -vs;
    if (p.airborne) {
      // Touchdown: judge it.
      if (isWater(p.x, p.z)) { p.damage = 100; events.push('water'); }
      else if (!onRunway && sink > 8) { p.damage = 100; events.push('crash'); }
      else if (sink > 9 || (sink > 6 && !p.gearDown)) {
        p.damage = Math.min(100, p.damage + 55); events.push('hard-landing');
        if (p.damage >= 100) events.push('crash');
      } else if (p.speed > 55 && !onRunway) {
        p.damage = Math.min(100, p.damage + 30); events.push('rough-landing');
      } else {
        events.push('landed');
      }
      if (p.damage >= 100) p.speed *= 0.3;
    }
    p.onGround = true; p.airborne = false;
    if (p.speed < 1.5) { p.pitch = 0; p.roll = 0; }
    // Rolling: keep heading, bleed speed on grass.
    if (!onRunway && p.speed > 0) p.speed = Math.max(0, p.speed - 6 * dt);
    if (ctl.brake) p.speed = Math.max(0, p.speed - 9 * dt);
  } else if (wasGround && p.speed > stallSpeed && p.pitch > 1) {
    p.onGround = false; p.airborne = true;
  }
  if (p.y < ground + gearHeight) p.y = ground + gearHeight;
  return events;
}

export function speedKts(p) { return Math.round(p.speed * 1.944); }
export function altitudeFt(p) {
  const ground = terrainHeight(p.x, p.z);
  return Math.round((p.y - ground) * 3.281);
}
export { clamp, deg, rad };
