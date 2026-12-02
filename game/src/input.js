// Keyboard and pointer input. Held keys give the driving state; one-shot presses
// (confirm, pause, restart, mute) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const DRIFT = new Set(['Space']);
const NITRO = new Set(['ShiftLeft', 'ShiftRight']);
const CONFIRM = new Set(['Enter', 'NumpadEnter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);
const TRACK_KEYS = new Set(['Digit1', 'Digit2', 'Digit3']);

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, drift: false, nitro: false };
  let actions = 0;
  let trackPick = -1;
  const pointer = { x: 0, y: 0, clicked: false };

  function mark(set, value) {
    if (UP.has(set)) held.up = value;
    else if (DOWN.has(set)) held.down = value;
    else if (LEFT.has(set)) held.left = value;
    else if (RIGHT.has(set)) held.right = value;
    else if (DRIFT.has(set)) held.drift = value;
    else if (NITRO.has(set)) held.nitro = value;
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    if (UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) || DRIFT.has(code) || NITRO.has(code)) {
      mark(code, true);
      event.preventDefault();
    } else if (CONFIRM.has(code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (MUTE.has(code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (TRACK_KEYS.has(code)) {
      trackPick = Number(code.slice(-1)) - 1;
    } else {
      return;
    }
  });
  window.addEventListener('keyup', (event) => {
    mark(event.code, false);
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.drift = held.nitro = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    pointer.y = ((event.clientY - rect.top) / rect.height) * FIELD.height;
    pointer.clicked = true;
  });

  return {
    /** The driving state, read every physics step. */
    driving() {
      return { ...held };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A 1/2/3 track pick since the last call, or -1. */
    takeTrackPick() {
      const pick = trackPick;
      trackPick = -1;
      return pick;
    },
    /** A pointer click since the last call, in logical 1280x720 coordinates. */
    takeClick() {
      if (!pointer.clicked) return null;
      pointer.clicked = false;
      return { x: pointer.x, y: pointer.y };
    },
  };
}
