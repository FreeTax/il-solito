import { describe, expect, it, vi } from 'vitest';
import { GameEvents } from '../src/engine/core/events';

describe('GameEvents', () => {
  it('delivers typed payloads, supports unsubscribe and catch-all listeners', () => {
    const bus = new GameEvents();
    const tip = vi.fn();
    const any = vi.fn();
    const off = bus.on('tip', tip);
    bus.onAny(any);
    bus.emit('tip', { cents: 40, totalCents: 90 });
    expect(tip).toHaveBeenCalledWith({ cents: 40, totalCents: 90 });
    expect(any).toHaveBeenCalledWith('tip', { cents: 40, totalCents: 90 });
    off();
    bus.emit('tip', { cents: 10, totalCents: 100 });
    expect(tip).toHaveBeenCalledTimes(1);
  });
  it('a failing listener does not stop the others', () => {
    const bus = new GameEvents();
    const ok = vi.fn();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    bus.on('ui:click', () => {
      throw new Error('boom');
    });
    bus.on('ui:click', ok);
    bus.emit('ui:click', {});
    expect(ok).toHaveBeenCalled();
    err.mockRestore();
  });
});
