// Screenshot scenes behind ?shot=cover|takeoff|cockpit|land (with &seed=N).
// Each one plays the real rules forward from a fresh world, steered by a
// simple autopilot (aim at the next ring, throttle for speed, flare for
// landing), so the frame is what a short game really looks like and the
// same seed always gives the same frame. The boot code paints the staged
// scene twice and sets window.__shotReady.
import { STEP } from './config.js';
import { stepWorld, resetMission, SCREEN_PLAY } from './world.js';
import { nextRing } from './world.js';
function autopilot(world) {
  const p = world.plane;
  const ring = nextRing(world);
  let targetHeading = p.heading, targetAlt = 180, throttle = 0.8;
  if (ring) {
    targetHeading = (Math.atan2(ring.x - p.x, -(ring.z - p.z)) * 180 / Math.PI + 360) % 360;
    targetAlt = ring.y;
    const distToRing = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (distToRing < 400) throttle = 0.65;
  } else {
    const tx = 600, tz = 0;
    targetHeading = (Math.atan2(tx - p.x, -(tz - p.z)) * 180 / Math.PI + 360) % 360;
    const dFinal = Math.hypot(p.x - 100, p.z);
    targetAlt = Math.max(45, 30 + dFinal * 0.045);
    throttle = dFinal > 1500 ? 0.65 : 0.55;
  }
  if (p.onGround && ring) throttle = 1;
  const onStrip = Math.abs(p.x) < 600 && Math.abs(p.z) < 22;
  if (p.onGround && p.speed < 32 && !onStrip) {
    return { throttleSet: 1, turn: 0, roll: 0, pitch: 0.6, brake: false, boost: true };
  }
  const dh = ((targetHeading - p.heading + 540) % 360) - 180;
  const turnGain = ring ? 35 : 25;
  const turn = Math.max(-1, Math.min(1, dh / turnGain));
  const altErr = targetAlt - p.y;
  const pitch = Math.max(-0.4, Math.min(0.6, altErr / 160));
  const landing = !ring && Math.abs(p.z) < 200 && p.y < 90;
  return {
    throttleSet: throttle,
    turn, roll: 0,
    pitch: landing ? (p.y > 40 ? -0.15 : 0.05) : pitch,
    brake: landing && p.onGround,
    boost: false,
  };
}
function run(world, seconds, wantLanding) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const ctl = autopilot(world);
    if (wantLanding && !nextRing(world) && Math.hypot(world.plane.x, world.plane.z) < 900) {
      world.plane.gearDown = true;
      world.plane.flaps = 2;
    }
    stepWorld(world, ctl, STEP);
    if (world.screen !== SCREEN_PLAY) break;
  }
}
export function stageShot(name, world) {
  resetMission(world);
  world.view = name === 'cockpit' ? 'cockpit' : 'chase';
  if (name === 'takeoff') {
    run(world, 4, false);
  } else if (name === 'cockpit') {
    run(world, 26, false);
  } else if (name === 'land') {
    run(world, 420, true);
  } else {
    run(world, 34, false);
  }
  return world;
}
