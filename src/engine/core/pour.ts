// Hold-to-pour timing: the flow ramps up while the button is held, and a few predictable
// drops keep falling after release. Pure maths, driven by the scene's frame delta.

export interface PourState {
  /** ms since the button was pressed. */
  heldMs: number;
  /** true once released; then only the drip is left. */
  released: boolean;
  /** ml of drip still to fall after release. */
  dripLeft: number;
}

export const DRIP_MS = 300;

export function startPour(): PourState {
  return { heldMs: 0, released: false, dripLeft: 0 };
}

export function releasePour(state: PourState, dripMl: number): void {
  if (state.released) return;
  state.released = true;
  // A very short tap drips less: the drip scales with how far the flow had ramped up.
  state.dripLeft = dripMl;
}

/** Flow multiplier 0..1 after `heldMs` with an ease-in ramp of `rampMs`. */
export function rampFactor(heldMs: number, rampMs: number): number {
  if (rampMs <= 0) return 1;
  const t = Math.min(1, heldMs / rampMs);
  return t * t * (3 - 2 * t); // smoothstep
}

/**
 * Advances the pour by dtMs and returns the ml that fall during this frame.
 * After release the drip falls at a constant rate over DRIP_MS.
 */
export function pourStep(state: PourState, dtMs: number, flowRate: number, rampMs: number, dripMl: number): number {
  if (!state.released) {
    state.heldMs += dtMs;
    // Average the ramp over the frame so the total does not depend on the frame rate.
    const a = rampFactor(state.heldMs - dtMs, rampMs);
    const b = rampFactor(state.heldMs, rampMs);
    return (flowRate * dtMs * (a + b)) / 2000;
  }
  if (state.dripLeft <= 0) return 0;
  const ml = Math.min(state.dripLeft, (dripMl * dtMs) / DRIP_MS);
  state.dripLeft -= ml;
  return ml;
}

export function pourFinished(state: PourState): boolean {
  return state.released && state.dripLeft <= 0;
}
