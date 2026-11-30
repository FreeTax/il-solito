import { describe, expect, it } from 'vitest';
import { formatCountdown } from '../src/engine/ui/formatCountdown';

describe('menu countdown', () => {
  it('formats hh:mm:ss, rounding up to the next second', () => {
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(1)).toBe('00:00:01');
    expect(formatCountdown(3_600_000)).toBe('01:00:00');
    expect(formatCountdown((23 * 3600 + 59 * 60 + 59) * 1000)).toBe('23:59:59');
    expect(formatCountdown(-5)).toBe('00:00:00');
  });
});
