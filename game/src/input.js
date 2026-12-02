// input.js — keyboard + mouse. Arrow keys / WASD drive, Space drifts,
// R restarts, P / Esc pauses. Mouse clicks are handled by the HUD buttons
// (car select, start, restart); this module only tracks keys and the
// pause/restart edges the loop polls each frame.

export function makeInput() {
  const keys = new Set();
  const input = {
    throttle: false, brake: false, steer: 0, drift: false,
    restartPressed: false, pausePressed: false,
  };

  function recompute() {
    input.throttle = keys.has('ArrowUp') || keys.has('KeyW');
    input.brake = keys.has('ArrowDown') || keys.has('KeyS');
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    input.steer = (left ? -1 : 0) + (right ? 1 : 0);
    input.drift = keys.has('Space');
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'KeyR' && !e.repeat) input.restartPressed = true;
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) input.pausePressed = true;
    keys.add(e.code);
    recompute();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    recompute();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    recompute();
  });
  return input;
}
