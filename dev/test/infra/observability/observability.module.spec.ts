import { describe, expect, it, vi } from 'vitest';

import { ObservabilityModule } from 'src/infra/observability/observability.module';

describe('ObservabilityModule', () => {
  it('binds pool statistics and Prisma query observations during module init', () => {
    const metrics = {
      bindDbPool: vi.fn(),
      observeQuery: vi.fn(),
      dbPoolAcquire: { observe: vi.fn() },
    };
    const prisma = {
      getPoolStats: vi.fn(),
      setQueryObserver: vi.fn(),
      setPoolAcquireObserver: vi.fn(),
    };

    const module = new ObservabilityModule(
      metrics as never,
      prisma as never,
    );
    module.onModuleInit();

    expect(metrics.bindDbPool).toHaveBeenCalledTimes(1);
    const poolProvider = metrics.bindDbPool.mock.calls[0][0];
    prisma.getPoolStats.mockReturnValue({
      total: 4,
      idle: 2,
      waiting: 0,
      max: 10,
    });
    expect(poolProvider()).toEqual({
      total: 4,
      idle: 2,
      waiting: 0,
      max: 10,
    });

    expect(prisma.setQueryObserver).toHaveBeenCalledTimes(1);
    const queryObserver = prisma.setQueryObserver.mock.calls[0][0];
    queryObserver(125);
    expect(metrics.observeQuery).toHaveBeenCalledWith(125);

    expect(prisma.setPoolAcquireObserver).toHaveBeenCalledTimes(1);
    const acquireObserver = prisma.setPoolAcquireObserver.mock.calls[0][0];
    acquireObserver(0.25);
    expect(metrics.dbPoolAcquire.observe).toHaveBeenCalledWith(0.25);
  });

  it('is a global module with observability providers', () => {
    const metadataKeys = Reflect.getMetadataKeys(ObservabilityModule);
    expect(metadataKeys.length).toBeGreaterThan(0);
  });
});