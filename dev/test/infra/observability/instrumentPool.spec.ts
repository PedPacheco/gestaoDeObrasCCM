import { describe, expect, it, vi } from 'vitest';

import { instrumentPool } from 'src/infra/observability/instrumentPool';
import { requestDbStats } from 'src/infra/observability/requestDbStats';

describe('instrumentPool', () => {
  it('returns an already instrumented pool without double patching', () => {
    const first = instrumentPool(
      {
        connect: vi.fn(),
        query: vi.fn(),
      } as never,
      vi.fn(),
    );

    expect(instrumentPool(first, vi.fn())).toBe(first);
  });

  it('tracks pool.query calls inside request context', async () => {
    const query = vi.fn().mockResolvedValue([{ id: 1 }]);
    const pool = { connect: vi.fn(), query } as never;
    instrumentPool(pool, vi.fn());

    await requestDbStats.run({ queries: 0, seconds: 0 }, async () => {
      await (pool as any).query('SELECT 1');
    });

    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('runs pool queries when there is no request context', async () => {
    const result = [{ id: 1 }];
    const query = vi.fn().mockResolvedValue(result);
    const pool = { connect: vi.fn(), query } as never;
    instrumentPool(pool, vi.fn());

    await expect((pool as any).query('SELECT 1')).resolves.toEqual(result);

    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('does not track callback pool.query calls', () => {
    const query = vi.fn();
    const pool = { connect: vi.fn(), query } as never;
    instrumentPool(pool, vi.fn());
    const callback = vi.fn();

    (pool as any).query('SELECT 1', callback);

    expect(query).toHaveBeenCalledWith('SELECT 1', callback);
  });

  it('observes acquisition time and tracks transaction client queries', async () => {
    const release = vi.fn();
    const clientQuery = vi.fn().mockResolvedValue([{ id: 1 }]);
    const client = { query: clientQuery, release };
    const connect = vi.fn().mockResolvedValue(client);
    const pool = { connect, query: vi.fn() } as never;
    const onAcquire = vi.fn();
    instrumentPool(pool, onAcquire);

    await requestDbStats.run({ queries: 0, seconds: 0 }, async () => {
      const checkedOut = await (pool as any).connect();
      await checkedOut.query('SELECT 1');
      checkedOut.release();
    });

    expect(onAcquire).toHaveBeenCalledWith(expect.any(Number));
    expect(clientQuery).toHaveBeenCalledWith('SELECT 1');
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('supports callback-based client acquisition', () => {
    const client = { query: vi.fn(), release: vi.fn() };
    const connect = vi.fn((callback: (...args: any[]) => void) => {
      callback(null, client);
    });
    const pool = { connect, query: vi.fn() } as never;
    const onAcquire = vi.fn();
    const callback = vi.fn();
    instrumentPool(pool, onAcquire);

    (pool as any).connect(callback);

    expect(onAcquire).toHaveBeenCalledWith(expect.any(Number));
    expect(callback).toHaveBeenCalledWith(null, client);
  });

  it('does not track queries for released or already-patched clients', async () => {
    const clientQuery = vi.fn().mockResolvedValue([]);
    const client = { query: clientQuery, release: vi.fn() };
    const pool = {
      connect: vi.fn().mockResolvedValue(client),
      query: vi.fn(),
    } as never;
    instrumentPool(pool, vi.fn());

    const firstCheckout = await (pool as any).connect();
    firstCheckout.release();
    const secondCheckout = await (pool as any).connect();
    const stats = { queries: 0, seconds: 0 };

    await requestDbStats.run(stats, async () => {
      await secondCheckout.query('SELECT 1');
      secondCheckout.release();
      await secondCheckout.query('SELECT 2');
    });

    expect(stats.queries).toBe(1);
    expect(clientQuery).toHaveBeenCalledTimes(2);
  });

  it('bypasses tracking for callback and stream client queries', async () => {
    const clientQuery = vi.fn().mockResolvedValue([]);
    const client = { query: clientQuery, release: vi.fn() };
    const pool = {
      connect: vi.fn().mockResolvedValue(client),
      query: vi.fn(),
    } as never;
    instrumentPool(pool, vi.fn());
    const checkedOut = await (pool as any).connect();
    const stats = { queries: 0, seconds: 0 };
    const callback = vi.fn();
    const stream = { submit: vi.fn() };

    await requestDbStats.run(stats, async () => {
      await checkedOut.query('SELECT 1', callback);
      await checkedOut.query(stream);
    });

    expect(stats.queries).toBe(0);
    expect(clientQuery).toHaveBeenNthCalledWith(1, 'SELECT 1', callback);
    expect(clientQuery).toHaveBeenNthCalledWith(2, stream);
  });
});
