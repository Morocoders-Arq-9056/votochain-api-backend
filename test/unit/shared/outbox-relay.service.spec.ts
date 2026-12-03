import { Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OutboxRelayService } from '../../../src/shared/application/internal/outbox/outbox-relay.service.js';
import type { OutboxRecord } from '../../../src/shared/domain/repositories/outbox-store.js';

describe('Outbox recovery', () => {
  afterEach(() => vi.restoreAllMocks());

  it('leaves a failed event pending, delivers the rest of the batch and retries on the next pass', async () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const eventName = 'TestEvent';
    const occurredAt = new Date('2026-12-01T12:00:00Z');
    const first = {
      id: 'outbox-1',
      eventName,
      occurredAt,
      payload: { personId: { value: 'per-1' } },
    };
    const second = {
      id: 'outbox-2',
      eventName,
      occurredAt,
      payload: { personId: { value: 'per-2' } },
    };
    const pending = new Map<string, OutboxRecord>([
      [first.id, first],
      [second.id, second],
    ]);
    const markPublished = vi.fn(async (ids: string[]) => {
      for (const id of ids) pending.delete(id);
    });
    const events = new EventEmitter2();
    const listener = vi.fn().mockImplementationOnce(() => {
      throw new Error('listener unavailable');
    });
    events.on(eventName, listener);
    const relay = new OutboxRelayService(
      {
        stage: vi.fn(),
        findUnpublished: async () => [...pending.values()],
        markPublished,
      },
      events,
    );

    expect(await relay.dispatchUnpublished('startup')).toBe(1);
    expect(markPublished.mock.calls).toEqual([[[second.id]]]);
    expect(listener).toHaveBeenNthCalledWith(2, {
      ...second.payload,
      eventName,
      occurredAt,
    });

    expect(await relay.dispatchUnpublished('sweep')).toBe(1);
    expect(markPublished.mock.calls).toEqual([[[second.id]], [[first.id]]]);
    expect(listener).toHaveBeenNthCalledWith(3, {
      ...first.payload,
      eventName,
      occurredAt,
    });
    expect(await relay.dispatchUnpublished('sweep')).toBe(0);
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
