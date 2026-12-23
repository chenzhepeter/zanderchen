// CSS pixels, independent of the WebGL drawing buffer and resolution scaling.
const EDGE = 10;

function edgeSpeed(position, size, delta, previous) {
  if (position < 0 || position >= size) return 0;
  if (!delta) return previous;
  // Even a small movement back toward the centre stops the turn immediately.
  const gap = delta < 0 ? position : Math.max(0, size - 1 - position);
  return Math.sign(delta) * Math.max(0, 1 - gap / EDGE);
}

function rotate(player, dx, dy, sensitivity, aim) {
  const scale = .00202 * sensitivity / 100 * (aim ? .7 : 1);
  player.yaw += dx * scale;
  player.pitch = Math.max(-1.38, Math.min(1.38, player.pitch - dy * scale));
}

export function mouseLook() {
  let x = null, y = null, horizontal = 0, vertical = 0;
  let width = 0, height = 0;
  function reset() {
    x = y = null;
    horizontal = vertical = 0;
  }
  return {
    reset,
    resize(w, h) {
      width = w;
      height = h;
      reset();
    },
    move(player, event, locked, sensitivity, aim) {
      if (locked) {
        if (x !== null) reset();
        rotate(player, event.movementX || 0, event.movementY || 0, sensitivity, aim);
        return;
      }
      const dx = x === null ? 0 : event.clientX - x;
      const dy = y === null ? 0 : event.clientY - y;
      x = event.clientX;
      y = event.clientY;
      // The first sample after a respawn may already be at the boundary.
      // Use its direction without applying a jump from the old cursor position.
      horizontal = edgeSpeed(x, width, dx || event.movementX, horizontal);
      vertical = edgeSpeed(y, height, dy || event.movementY, vertical);
      rotate(player, dx, dy, sensitivity, aim);
    },
    // At the screen boundary the OS can stop delivering mousemove entirely.
    // Continue only the axes the player pushed against the edge.
    step(player, dt, sensitivity, aim) {
      if (horizontal || vertical) rotate(player, horizontal * 1000 * dt, vertical * 600 * dt, sensitivity, aim);
    },
  };
}

// Some browsers report failure via pointerlockerror, others also reject a
// Promise. Give a fresh user gesture one standard retry without prompting
// at every shot. L is always an explicit retry.
export function mouseCapture() {
  let pending = null, manual = false, raw = true;
  function reset() {
    if (pending) clearTimeout(pending.timer);
    pending = null;
    manual = false;
  }
  function failed(attempt) {
    if (!attempt || attempt !== pending) return;
    reset();
    manual = attempt.retry;
    raw = false;
  }
  return {
    get manual() { return manual; },
    reset,
    error() {
      // For promise-based requests the event may belong to a previous
      // unsupported raw request, even while the normal request is pending.
      if (!pending?.promise) failed(pending);
    },
    async request(canvas, retry = false) {
      if (pending || !canvas.requestPointerLock) return;
      const attempt = pending = { retry };
      // Some embedded browsers expose the API but send neither event.
      // Allow another attempt even after an unanswered request.
      attempt.timer = setTimeout(() => failed(attempt), 1500);
      try {
        if (raw) {
          try {
            attempt.promise = canvas.requestPointerLock({unadjustedMovement:true});
            await attempt.promise;
            return;
          } catch (error) {
            if (pending !== attempt) return;
            if (error.name !== 'NotSupportedError' && error.name !== 'TypeError') throw error;
            raw = false;
          }
        }
        attempt.promise = canvas.requestPointerLock();
        await attempt.promise;
      } catch {
        failed(attempt);
      }
      // Only pointerlockchange confirms a lock for both void and Promise APIs.
    },
  };
}
