import { describe, expect, it, vi } from 'vitest';
import { GameEvents } from '../src/engine/core/events';
import { buildSummary } from '../src/engine/core/summary';
import type { CustomerOrder, OrderRecord } from '../src/engine/core/types';
import { readDaily } from '../src/services/dailyRecord';
import { connectGameEvents } from '../src/services/gameHooks';
import type { Services } from '../src/services';
import { createStorage } from '../src/services/storage';
import theme from '../src/themes/bar';

function fakeServices() {
  const storage = createStorage('test', null);
  const audio = { play: vi.fn(), start: vi.fn(), stop: vi.fn(), stopAll: vi.fn() };
  const analytics = { track: vi.fn() };
  return { services: { storage, audio, analytics } as unknown as Services, audio, analytics, storage };
}

const order: CustomerOrder = { index: 0, customerType: 'pensionato', items: ['caffe'], patienceSec: 30, arriveAtSec: 0.5, group: 0 };
const record: OrderRecord = { index: 0, items: ['caffe'], customerType: 'pensionato', outcome: 'perfect', accuracy: 1, tipCents: 50, reaction: 'happy', timeMs: 2000 };

describe('connectGameEvents', () => {
  it('plays loops and one-shots for game events', () => {
    const bus = new GameEvents();
    const { services, audio } = fakeServices();
    connectGameEvents(theme, services, bus);
    bus.emit('pour:start', { station: 'macchina', ingredient: 'espresso', sound: 'espresso' });
    bus.emit('pour:stop', { station: 'macchina', ingredient: 'espresso', sound: 'espresso' });
    bus.emit('drink:overflow', { container: 'tazzina', ingredient: 'espresso' });
    bus.emit('customer:reaction', { order, reaction: 'angry', timeout: true });
    bus.emit('tip', { cents: 50, totalCents: 50 });
    expect(audio.start).toHaveBeenCalledWith('espresso');
    expect(audio.stop).toHaveBeenCalledWith('espresso');
    expect(audio.play.mock.calls.map((c) => c[0])).toEqual(['overflow', 'angry', 'coin']);
  });

  it('saves daily progress after each customer and "done" at the end; free shifts are not saved', () => {
    const bus = new GameEvents();
    const { services, storage } = fakeServices();
    connectGameEvents(theme, services, bus);
    bus.emit('shift:progress', { mode: 'free', dateKey: '2026-12-02', records: [record] });
    expect(readDaily(storage, '2026-12-02')).toBeNull();
    bus.emit('shift:progress', { mode: 'daily', dateKey: '2026-12-02', records: [record] });
    expect(readDaily(storage, '2026-12-02')).toMatchObject({ status: 'started', summary: { complete: false, dayNumber: 2 } });
    const summary = buildSummary(theme, 'daily', '2026-12-02', 2, Array(10).fill(record), true);
    bus.emit('shift:end', { summary });
    expect(readDaily(storage, '2026-12-02')).toMatchObject({ status: 'done', summary: { complete: true, served: 10 } });
  });

  it('tracks analytics events', () => {
    const bus = new GameEvents();
    const { services, analytics } = fakeServices();
    connectGameEvents(theme, services, bus);
    bus.emit('shift:start', { mode: 'daily', dateKey: '2026-12-01', plan: [] });
    bus.emit('drink:served', { order, recipe: 'caffe', evaluation: { outcome: 'perfect', accuracy: 1, reasons: [], steps: [] } });
    bus.emit('order:done', { order, record });
    expect(analytics.track.mock.calls.map((c) => c[0].name)).toEqual(['shift_start', 'order_result']);
    expect(analytics.track.mock.calls[1][0]).toMatchObject({ items: ['caffe'], outcome: 'perfect', tipCents: 50 });
    expect(analytics.track.mock.calls[0][0]).toMatchObject({ mode: 'daily', dayNumber: 1 });
  });
});
