// Keyboard and mouse input. Held keys give continuous control; one-shot
// presses (gear, flaps, map, pause, reset, view, mission keys) are queued
// as flags and taken once by the loop, so a press between frames is never
// lost or counted twice. Mouse movement steers pitch and roll while the
// pointer is over the canvas; click (or Enter) confirms on menus.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GEAR = 4;
export const ACTION_FLAPS = 8;
export const ACTION_MAP = 16;
export const ACTION_RESET = 32;
export const ACTION_VIEW = 64;
export const ACTION_HELP = 128;

const THROTTLE_UP = new Set(['KeyW', 'ArrowUp']);
const THROTTLE_DOWN = new Set(['KeyS', 'ArrowDown']);
const TURN_LEFT = new Set(['KeyA', 'ArrowLeft']);
const TURN_RIGHT = new Set(['KeyD', 'ArrowRight']);
const ROLL_LEFT = new Set(['Comma', 'KeyQ']);
const ROLL_RIGHT = new Set(['Period', 'KeyE']);
const BRAKE = new Set(['Space']);
const BOOST = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let mouseX = 0, mouseY = 0, mouseActive = false, mouseDown = false;
  let missionKey = null;

  function onKeyDown(event) {
    const c = event.code;
    if (THROTTLE_UP.has(c) || THROTTLE_DOWN.has(c) || TURN_LEFT.has(c) || TURN_RIGHT.has(c)
      || ROLL_LEFT.has(c) || ROLL_RIGHT.has(c) || BRAKE.has(c) || BOOST.has(c)) {
      held.add(c); event.preventDefault();
    } else if (CONFIRM.has(c)) { if (!event.repeat) actions |= ACTION_CONFIRM; event.preventDefault(); }
    else if (PAUSE.has(c)) { if (!event.repeat) actions |= ACTION_PAUSE; event.preventDefault(); }
    else if (c === 'KeyG' && !event.repeat) actions |= ACTION_GEAR;
    else if (c === 'KeyF' && !event.repeat) actions |= ACTION_FLAPS;
    else if (c === 'KeyM' && !event.repeat) actions |= ACTION_MAP;
    else if (c === 'KeyR' && !event.repeat) actions |= ACTION_RESET;
    else if (c === 'KeyV' && !event.repeat) actions |= ACTION_VIEW;
    else if (c === 'KeyH' && !event.repeat) actions |= ACTION_HELP;
    else if ((c === 'Digit1' || c === 'Digit2' || c === 'Digit3') && !event.repeat) missionKey = c.slice(-1);
  }
  function onKeyUp(event) { held.delete(event.code); }
  function onBlur() { held.clear(); mouseActive = false; }
  function onMouseMove(event) {
    const r = canvas.getBoundingClientRect();
    mouseX = (event.clientX - r.left) / r.width - 0.5;
    mouseY = (event.clientY - r.top) / r.height - 0.5;
    mouseActive = true;
  }
  function onMouseDown() { mouseDown = true; actions |= ACTION_CONFIRM; }
  function onMouseUp() { mouseDown = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  const has = (set) => [...set].some((c) => held.has(c));
  return {
    /** Continuous control for this frame: throttle -1..1, turn, roll, pitch, brake, boost. */
    control() {
      const throttle = (has(THROTTLE_UP) ? 1 : 0) - (has(THROTTLE_DOWN) ? 1 : 0);
      const turn = (has(TURN_RIGHT) ? 1 : 0) - (has(TURN_LEFT) ? 1 : 0);
      const roll = (has(ROLL_RIGHT) ? 1 : 0) - (has(ROLL_LEFT) ? 1 : 0);
      // Mouse steers: sideways for roll, up/down for pitch. Fades out when
      // the mouse has not moved recently, so keyboard-only play still works.
      const pitch = mouseActive ? -mouseY * 1.6 : 0;
      const mouseRoll = mouseActive ? mouseX * 1.2 : 0;
      return {
        throttle, turn,
        roll: Math.max(-1, Math.min(1, roll + mouseRoll)),
        pitch: Math.max(-1, Math.min(1, pitch)),
        brake: has(BRAKE), boost: has(BOOST),
        mouseDown,
      };
    },
    takeActions() { const a = actions; actions = 0; return a; },
    takeMissionKey() { const k = missionKey; missionKey = null; return k; },
  };
}
