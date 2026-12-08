// Keyboard and mouse input: movement keys, action keys, pause, mute,
// and clickable on-screen buttons (start, restart, resume).

import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

export const KEY_UP = ['KeyW', 'ArrowUp'];
export const KEY_DOWN = ['KeyS', 'ArrowDown'];
export const KEY_LEFT = ['KeyA', 'ArrowLeft'];
export const KEY_RIGHT = ['KeyD', 'ArrowRight'];
export const KEY_SHOOT = ['Space'];
export const KEY_ACTION = ['ShiftLeft', 'ShiftRight', 'KeyX']; // pass / tackle / sprint
export const KEY_PAUSE = ['KeyP', 'Escape'];
export const KEY_MUTE = ['KeyM'];
export const KEY_START = ['Enter'];

/** Fresh input state, wired to a canvas element. */
export function createInput(canvas) {
  const input = {
    keys: new Set(), // codes currently held down
    pressed: new Set(), // codes pressed since the last frame (edge-triggered)
    mouse: { x: 0, y: 0, clicked: false, down: false },
    buttons: [], // { x, y, w, h, id } in canvas pixels, rebuilt every frame
    anyKey: false, // any key or click since the last frame (wakes the audio)
  };

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.add(event.code);
      input.anyKey = true;
    }
    input.keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };
  canvas.addEventListener('mousemove', (event) => {
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toCanvas(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    input.mouse.clicked = true;
    input.anyKey = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
  });

  return input;
}

/** True while any of the given key codes is held. */
export function keyDown(input, codes) {
  return codes.some((code) => input.keys.has(code));
}

/** True if any of the given key codes was pressed since the last frame. */
export function keyPressed(input, codes) {
  return codes.some((code) => input.pressed.has(code));
}

/** The movement vector from WASD / arrow keys, normalised. */
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (keyDown(input, KEY_LEFT)) x -= 1;
  if (keyDown(input, KEY_RIGHT)) x += 1;
  if (keyDown(input, KEY_UP)) y -= 1;
  if (keyDown(input, KEY_DOWN)) y += 1;
  const length = Math.hypot(x, y);
  if (length > 0) {
    x /= length;
    y /= length;
  }
  return { x, y };
}

/** Clear the per-frame edge state. Call once per frame, after reading input. */
export function endFrame(input) {
  input.pressed.clear();
  input.mouse.clicked = false;
  input.anyKey = false;
  input.buttons = [];
}

/** Register a clickable button for this frame; returns true when it was clicked. */
export function button(input, id, x, y, w, h) {
  input.buttons.push({ id, x, y, w, h });
  if (!input.mouse.clicked) return false;
  return (
    input.mouse.x >= x &&
    input.mouse.x <= x + w &&
    input.mouse.y >= y &&
    input.mouse.y <= y + h
  );
}

/** Was the canvas itself clicked (not on a button)? */
export function canvasClicked(input) {
  if (!input.mouse.clicked) return false;
  return !input.buttons.some(
    (b) => input.mouse.x >= b.x && input.mouse.x <= b.x + b.w && input.mouse.y >= b.y && input.mouse.y <= b.y + b.h,
  );
}
