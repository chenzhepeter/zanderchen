// Real display intervals only. Simulation time is capped and can run several
// ticks per frame, so it cannot measure display throughput.
export function frameCounter() {
  let since = null, count = 0;
  return {
    reset() { since = null; count = 0; },
    sample(now) {
      if (since === null) { since = now; return null; }
      count++;
      const elapsed = now - since;
      if (elapsed < 500) return null;
      const rate = Math.round(1000 * count / elapsed);
      since = now;
      count = 0;
      return rate;
    },
  };
}

// A press and release can both happen between two fixed simulation steps.
export function primaryButton() {
  let held = false, pressed = false;
  return {
    press() { held = pressed = true; },
    release() { held = false; },
    reset() { held = pressed = false; },
    consume() {
      const down = held || pressed;
      pressed = false;
      return down;
    },
  };
}

// Only animate eye height and framing. The actual look direction continues
// to come from the most recent mouse event, even at high refresh rates.
export function firstPersonView(reduced) {
  let last, wasGrounded, speedY, drop, timeSinceLanding, sway, crouch;
  return {
    lift: 1.64, zoom: 0, landing: 0,
    reset() { last = null; this.zoom = this.landing = 0; },
    update(actor, dt, aiming) {
      if (actor !== last) {
        last = actor;
        wasGrounded = actor.grounded;
        speedY = drop = sway = timeSinceLanding = 0;
        crouch = Number(actor.crouch);
      }
      if (!wasGrounded && actor.grounded && speedY < -1.8) {
        drop = Math.min(1, -speedY / 6);
        timeSinceLanding = 0;
      }
      wasGrounded = actor.grounded;
      speedY = actor.vy || 0;
      timeSinceLanding += dt;
      const t = Math.min(1, timeSinceLanding / .24);
      this.landing = reduced ? 0 : drop * 6.75 * t * (1-t) ** 2;
      this.zoom += (Number(aiming) - this.zoom) * (1 - Math.exp(-dt * 16));
      crouch += (Number(actor.crouch) - crouch) * (1 - Math.exp(-dt * 20));
      const amplitude = actor.grounded === false ? 0 : Math.min(1, actor.stride / 7.5);
      sway += (amplitude - sway) * (1 - Math.exp(-dt * 18));
      const bob = reduced ? 0 : -.029 * sway * Math.cos(2 * actor.gaitPhase) * (1 - this.zoom * .76);
      this.lift = 1.64 - .49 * crouch + bob - .076 * this.landing;
    },
  };
}
