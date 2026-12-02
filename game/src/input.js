// Keyboard and mouse input. Arrows or WASD drive, Space boosts, P pauses,
// R restarts, M mutes, Enter starts. Clicks land on the on-screen buttons.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    keys,
    clicked: null, // { x, y } in canvas CSS pixels, consumed by the game each frame
    pressed: new Set(), // keys pressed since last frame (edge-triggered)
  };
  const code = (e) => e.code;
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) state.pressed.add(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    state.clicked = { x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height };
  });
  return state;
}

export function readDrive(input) {
  const k = input.keys;
  const up = k.has('ArrowUp') || k.has('KeyW');
  const down = k.has('ArrowDown') || k.has('KeyS');
  const left = k.has('ArrowLeft') || k.has('KeyA');
  const right = k.has('ArrowRight') || k.has('KeyD');
  return {
    throttle: up ? 1 : (down ? -1 : 0),
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    boost: k.has('Space'),
  };
}

/** True once for a key pressed since the last frame, then cleared. */
export function wasPressed(input, ...codes) {
  for (const c of codes) {
    if (input.pressed.has(c)) return true;
  }
  return false;
}

export function endFrame(input) {
  input.pressed.clear();
  input.clicked = null;
}
