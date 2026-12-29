import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { performance } from 'perf_hooks';

import { MetricsService } from 'src/infra/observability/metrics.service';

describe('MetricsService', () => {
  let service: MetricsService;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.DB_SLOW_QUERY_MS;
    service = new MetricsService();
  });

  afterEach(() => {
    delete process.env.DB_SLOW_QUERY_MS;
  });

  it('creates the application registry with SIGO metrics', async () => {
    const metrics = await service.registry.metrics();

    expect(metrics).toContain('sigo_http_request_duration_seconds');
    expect(metrics).toContain('sigo_http_requests_in_flight');
    expect(metrics).toContain('sigo_db_query_duration_seconds');
    expect(metrics).toContain('sigo_job_running');
  });

  it('binds database pool data to the pool gauge', async () => {
    service.bindDbPool(() => ({ total: 8, idle: 3, waiting: 2, max: 10 }));

    const metrics = await service.registry.metrics();

    expect(metrics).toContain(
      'sigo_db_pool_connections{state="total",app="sigo-api"} 8',
    );
    expect(metrics).toContain(
      'sigo_db_pool_connections{state="idle",app="sigo-api"} 3',
    );
    expect(metrics).toContain(
      'sigo_db_pool_connections{state="waiting",app="sigo-api"} 2',
    );
    expect(metrics).toContain(
      'sigo_db_pool_connections{state="max",app="sigo-api"} 10',
    );
  });

  it('counts a query as slow using the default threshold', async () => {
    const slowInc = vi.spyOn(service.dbSlowQueries, 'inc');

    service.observeQuery(999);
    service.observeQuery(1000);

    expect(slowInc).toHaveBeenCalledTimes(1);
  });

  it('uses DB_SLOW_QUERY_MS from the environment', () => {
    process.env.DB_SLOW_QUERY_MS = '500';
    const slowInc = vi.spyOn(service.dbSlowQueries, 'inc');

    service.observeQuery(499);
    service.observeQuery(500);

    expect(slowInc).toHaveBeenCalledTimes(1);
  });

  it('records zero when event-loop utilization is not finite', async () => {
    const utilization = vi
      .spyOn(performance, 'eventLoopUtilization')
      .mockImplementation(
        (...args) =>
          ({
            idle: 0,
            active: 0,
            utilization: args.length > 1 ? Number.NaN : 0.25,
          }) as ReturnType<typeof performance.eventLoopUtilization>,
      );
    const set = vi.spyOn(service.eventLoopUtilization, 'set');

    await service.registry.metrics();

    expect(utilization).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(Object),
    );
    expect(set).toHaveBeenCalledWith(0);
  });

  it('tracks a successful job and resets the running gauge', async () => {
    const successInc = vi.spyOn(service.jobRuns, 'inc');
    const runningSet = vi.spyOn(service.jobRunning, 'set');
    const lastSuccessSet = vi.spyOn(service.jobLastSuccess, 'set');

    await expect(
      service.trackJob('capex', async () => 'processed'),
    ).resolves.toBe('processed');

    expect(runningSet).toHaveBeenCalledWith({ job: 'capex' }, 1);
    expect(runningSet).toHaveBeenCalledWith({ job: 'capex' }, 0);
    expect(successInc).toHaveBeenCalledWith({
      job: 'capex',
      result: 'success',
    });
    expect(lastSuccessSet).toHaveBeenCalledWith(
      { job: 'capex' },
      expect.any(Number),
    );
  });

  it('tracks a failed job and propagates the original error', async () => {
    const errorInc = vi.spyOn(service.jobRuns, 'inc');
    const failure = new Error('job failed');

    await expect(
      service.trackJob('capex', async () => {
        throw failure;
      }),
    ).rejects.toBe(failure);

    expect(errorInc).toHaveBeenCalledWith({
      job: 'capex',
      result: 'error',
    });
  });

  it('marks active users and removes stale users during collection', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000);

    service.markUserActive(42);
    const set = vi.spyOn(service.activeUsers, 'set');
    now.mockReturnValue(16 * 60_000);

    await service.registry.metrics();

    expect(set).toHaveBeenCalledWith(0);
  });

  it('creates database ping, pool acquire and request histograms', async () => {
    const metrics = await service.registry.metrics();

    expect(metrics).toContain('sigo_db_pool_acquire_seconds');
    expect(metrics).toContain('sigo_db_ping_seconds');
    expect(metrics).toContain('sigo_db_queries_per_request');
    expect(metrics).toContain('sigo_db_time_per_request_seconds');
  });
});
