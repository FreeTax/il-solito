import { describe, expect, it } from 'vitest';
import { DRIP_MS, pourFinished, pourStep, rampFactor, releasePour, startPour } from '../src/engine/core/pour';

function holdFor(ms: number, frame: number, flow = 20, ramp = 200, drip = 2) {
  const s = startPour();
  let total = 0;
  for (let t = 0; t < ms; t += frame) total += pourStep(s, frame, flow, ramp, drip);
  return { s, total };
}

describe('pour', () => {
  it('ramps up smoothly from 0 to 1', () => {
    expect(rampFactor(0, 200)).toBe(0);
    expect(rampFactor(100, 200)).toBeCloseTo(0.5);
    expect(rampFactor(400, 200)).toBe(1);
  });
  it('pours about flowRate ml/s once ramped, whatever the frame rate', () => {
    const a = holdFor(2000, 16).total;
    const b = holdFor(2000, 8).total;
    // 2 s at 20 ml/s minus half the ramp (0.1 s × 20 ml/s).
    expect(a).toBeCloseTo(38, 0);
    expect(Math.abs(a - b)).toBeLessThan(0.4);
  });
  it('drips a fixed amount after release, then finishes', () => {
    const { s } = holdFor(1000, 16);
    releasePour(s, 2);
    let drip = 0;
    for (let t = 0; t < DRIP_MS + 100; t += 16) drip += pourStep(s, 16, 20, 200, 2);
    expect(drip).toBeCloseTo(2);
    expect(pourFinished(s)).toBe(true);
  });
});
