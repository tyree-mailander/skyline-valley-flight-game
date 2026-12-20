// Skyline Valley — boot and the one loop: input every frame, the world
// advances in fixed 1/60 s steps, the renderer paints what is there.
// Screens: title, play, paused, game over, win.
// ?seed=N fixes the world (terrain is already deterministic).
// ?shot=cover|takeoff|cockpit|land stages that scene instead of running
// the loop, paints it twice and sets window.__shotReady for a screenshot.
import { STEP, MISSIONS, BEST_KEY } from './config.js';
import { createWorld, resetMission, stepWorld, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WIN } from './world.js';
import { createRenderer } from './render.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_GEAR, ACTION_FLAPS, ACTION_MAP, ACTION_RESET, ACTION_VIEW, ACTION_HELP } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1');

const world = createWorld(0);
try { world.best = Number(localStorage.getItem(BEST_KEY) || '0') || 0; } catch { world.best = 0; }
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let last = performance.now();
let acc = 0;
let elapsed = 0;
let warnAt = 0;

function saveBest() {
  try { localStorage.setItem(BEST_KEY, String(world.best)); } catch { /* private mode */ }
}

function startMission(index) {
  world.missionIndex = index;
  world.mission = MISSIONS[index];
  audio.stopMusic();
  audio.unlock(); audio.click();
  resetMission(world);
  statusEl.textContent = `${world.mission.name}: ${world.mission.short}`;
}

function toTitle() {
  world.screen = SCREEN_TITLE;
  audio.startMusic();
  saveBest();
}

function handleActions(actions) {
  if (actions & ACTION_PAUSE) {
    if (world.screen === SCREEN_PLAY) { world.screen = SCREEN_PAUSED; }
    else if (world.screen === SCREEN_PAUSED) { world.screen = SCREEN_PLAY; }
    else if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) { toTitle(); }
    return;
  }
  if (actions & ACTION_CONFIRM) {
    audio.unlock(); audio.click();
    if (world.screen === SCREEN_TITLE) startMission(world.missionIndex);
    else if (world.screen === SCREEN_OVER || world.screen === SCREEN_WIN) startMission(world.missionIndex);
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  const p = world.plane;
  if (actions & ACTION_GEAR) { p.gearDown = !p.gearDown; audio.click(); }
  if (actions & ACTION_FLAPS) { p.flaps = (p.flaps + 1) % 3; audio.click(); }
  if (actions & ACTION_MAP) world.showMap = !world.showMap;
  if (actions & ACTION_VIEW) world.view = world.view === 'chase' ? 'cockpit' : 'chase';
  if (actions & ACTION_HELP) world.showHelp = !world.showHelp;
  if (actions & ACTION_RESET) { resetMission(world); }
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  elapsed += dt;

  // Mission keys on the title screen.
  const mk = input.takeMissionKey();
  if (mk && world.screen === SCREEN_TITLE) {
    const i = Number(mk) - 1;
    if (i >= 0 && i < MISSIONS.length) { world.missionIndex = i; world.mission = MISSIONS[i]; audio.click(); }
  }

  handleActions(input.takeActions());

  if (world.screen === SCREEN_PLAY) {
    const ctl = input.control();
    acc += dt;
    while (acc >= STEP) {
      const before = world.screen;
      stepWorld(world, ctl, STEP);
      acc -= STEP;
      if (world.screen !== before) {
        // Mission ended inside the step.
        if (world.screen === SCREEN_WIN) audio.win();
        if (world.screen === SCREEN_OVER) audio.crash();
        saveBest();
        break;
      }
      // Ring chime.
      if (world.events.includes('ring')) { audio.ring(); world.events.length = 0; }
    }
    const p = world.plane;
    audio.update(p.throttle, p.speed, p.stalled);
    if (p.stalled && !p.onGround && now - warnAt > 900) { audio.warn(); warnAt = now; }
    if (p.fuel <= 0 && p.onGround && p.speed < 2) { /* handled by world */ }
  }

  renderer.draw(world, elapsed);
  statusEl.textContent = world.screen === SCREEN_PLAY
    ? `${world.mission.name}: ${world.ringsDone} of ${world.mission.rings.length} rings, ${Math.round(p_speed())} kt`
    : statusEl.textContent;
  requestAnimationFrame(frame);
}

function p_speed() { return world.plane.speed * 1.944; }

// ---- screenshot mode ----
if (shotName) {
  world.missionIndex = 0;
  world.mission = MISSIONS[0];
  stageShot(shotName, world);
  // Paint twice, then signal readiness (the harness waits for this flag).
  renderer.draw(world, 12);
  renderer.draw(world, 12);
  window.__shotReady = true;
  document.title = `Skyline Valley — ${shotName}`;
} else {
  audio.startMusic();
  requestAnimationFrame(frame);
}
