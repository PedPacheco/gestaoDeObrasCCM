import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DbPingService } from 'src/infra/observability/dbPing.service';

describe('DbPingService', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('schedules periodic pings and unrefs the interval', () => {
    const prisma = { pingDatabase: vi.fn().mockResolvedValue(0.01) };
    const metrics = {
      dbPing: { observe: vi.fn() },
      dbPingFailures: { inc: vi.fn() },
    };
    const service = new DbPingService(prisma as never, metrics as never);
    const setIntervalSpy = vi.spyOn(globalThis, 'setInterval');

    service.onModuleInit();

    expect(setIntervalSpy).toHaveBeenCalledWith(expect.any(Function), 15_000);
  });

  it('observes successful ping latency', async () => {
    const prisma = { pingDatabase: vi.fn().mockResolvedValue(0.125) };
    const metrics = {
      dbPing: { observe: vi.fn() },
      dbPingFailures: { inc: vi.fn() },
    };
    const service = new DbPingService(prisma as never, metrics as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(15_000);

    expect(metrics.dbPing.observe).toHaveBeenCalledWith(0.125);
    expect(metrics.dbPingFailures.inc).not.toHaveBeenCalled();
  });

  it('counts failed pings without throwing', async () => {
    const prisma = {
      pingDatabase: vi.fn().mockRejectedValue(new Error('timeout')),
    };
    const metrics = {
      dbPing: { observe: vi.fn() },
      dbPingFailures: { inc: vi.fn() },
    };
    const service = new DbPingService(prisma as never, metrics as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(15_000);

    expect(metrics.dbPingFailures.inc).toHaveBeenCalledTimes(1);
    expect(metrics.dbPing.observe).not.toHaveBeenCalled();
  });

  it('does not overlap ping executions', async () => {
    let resolvePing!: (value: number) => void;
    const prisma = {
      pingDatabase: vi.fn(
        () =>
          new Promise<number>((resolve) => {
            resolvePing = resolve;
          }),
      ),
    };
    const metrics = {
      dbPing: { observe: vi.fn() },
      dbPingFailures: { inc: vi.fn() },
    };
    const service = new DbPingService(prisma as never, metrics as never);

    service.onModuleInit();
    await vi.advanceTimersByTimeAsync(15_000);
    await vi.advanceTimersByTimeAsync(15_000);

    expect(prisma.pingDatabase).toHaveBeenCalledTimes(1);
    resolvePing(0.02);
  });

  it('clears the interval on module destroy', () => {
    const prisma = { pingDatabase: vi.fn() };
    const metrics = {
      dbPing: { observe: vi.fn() },
      dbPingFailures: { inc: vi.fn() },
    };
    const service = new DbPingService(prisma as never, metrics as never);
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    service.onModuleInit();
    service.onModuleDestroy();

    expect(clearIntervalSpy).toHaveBeenCalledTimes(1);
  });
});
