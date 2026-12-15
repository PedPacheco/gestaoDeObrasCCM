import { PATH_METADATA } from '@nestjs/common/constants';
import { HealthController } from 'src/infra/observability/health.controller';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Keep the PrismaService export: SWC emits decorator metadata that reads it at runtime
vi.mock('src/infra/prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const MB = 1024 * 1024;
const NOW = new Date('2026-01-01T00:00:00Z');
const POOL_STATS = { total: 5, idle: 3, waiting: 0, max: 20 };

const prisma = {
  $queryRaw: vi.fn(),
  getPoolStats: vi.fn(),
};

function createResponse() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  return res;
}

let controller: HealthController;
let res: ReturnType<typeof createResponse>;

const ready = () => controller.ready(res as never);
const body = () => res.json.mock.calls[0][0];

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });

  prisma.$queryRaw.mockReset().mockResolvedValue([{ '?column?': 1 }]);
  prisma.getPoolStats.mockReset().mockReturnValue(POOL_STATS);

  vi.spyOn(process, 'uptime').mockReturnValue(3600.4);
  vi.spyOn(process, 'memoryUsage').mockReturnValue({
    rss: 150.4 * MB,
    heapUsed: 80.6 * MB,
    heapTotal: 0,
    external: 0,
    arrayBuffers: 0,
  } as NodeJS.MemoryUsage);

  controller = new HealthController(prisma as never);
  res = createResponse();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('HealthController', () => {
  describe('routing', () => {
    it('is mounted under the /health path', () => {
      expect(Reflect.getMetadata(PATH_METADATA, HealthController)).toBe(
        'health',
      );
    });

    it.each(['live', 'ready'] as const)('exposes the "%s" route', (method) => {
      expect(
        Reflect.getMetadata(PATH_METADATA, HealthController.prototype[method]),
      ).toBe(method);
    });
  });

  describe('live', () => {
    it('returns ok with the process uptime rounded to seconds', () => {
      expect(controller.live()).toEqual({ status: 'ok', uptimeSec: 3600 });
    });

    it('rounds half seconds up', () => {
      vi.mocked(process.uptime).mockReturnValue(59.5);

      expect(controller.live().uptimeSec).toBe(60);
    });

    it('does not touch the database or the pool', () => {
      controller.live();

      expect(prisma.$queryRaw).not.toHaveBeenCalled();
      expect(prisma.getPoolStats).not.toHaveBeenCalled();
    });
  });

  describe('ready', () => {
    describe('when the database responds', () => {
      it('responds 200 with the full health report', async () => {
        await expect(ready()).resolves.toBeUndefined();

        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledTimes(1);
        expect(body()).toEqual({
          status: 'ok',
          uptimeSec: 3600,
          db: { ok: true, latencyMs: 0, error: undefined },
          pool: POOL_STATS,
          memoryMb: { rss: 150, heapUsed: 81 },
        });
      });

      it('checks the database with a SELECT 1 query', async () => {
        await ready();

        expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
        const [strings] = prisma.$queryRaw.mock.calls[0];
        expect(Array.from(strings as TemplateStringsArray).join('')).toBe(
          'SELECT 1',
        );
      });

      it('reports the database latency in milliseconds', async () => {
        prisma.$queryRaw.mockImplementation(async () => {
          vi.advanceTimersByTime(25);
          return [];
        });

        await ready();

        expect(body().db.latencyMs).toBe(25);
      });

      it('succeeds when the database answers just before the timeout', async () => {
        prisma.$queryRaw.mockImplementation(
          () => new Promise((resolve) => setTimeout(() => resolve([]), 2999)),
        );

        const pending = ready();
        await vi.advanceTimersByTimeAsync(2999);
        await pending;

        expect(res.status).toHaveBeenCalledWith(200);
        expect(body().db).toEqual({
          ok: true,
          latencyMs: 2999,
          error: undefined,
        });
      });
    });

    describe('when the database fails', () => {
      it('responds 503 with a degraded status and the error message', async () => {
        prisma.$queryRaw.mockRejectedValue(new Error('connection refused'));

        await ready();

        expect(res.status).toHaveBeenCalledWith(503);
        expect(body()).toEqual({
          status: 'degraded',
          uptimeSec: 3600,
          db: { ok: false, latencyMs: 0, error: 'connection refused' },
          pool: POOL_STATS,
          memoryMb: { rss: 150, heapUsed: 81 },
        });
      });

      it('stringifies non-Error rejections', async () => {
        prisma.$queryRaw.mockRejectedValue('raw failure');

        await ready();

        expect(res.status).toHaveBeenCalledWith(503);
        expect(body().db.error).toBe('raw failure');
      });

      it('still reports pool stats so pool saturation can be diagnosed', async () => {
        prisma.getPoolStats.mockReturnValue({
          total: 20,
          idle: 0,
          waiting: 7,
          max: 20,
        });
        prisma.$queryRaw.mockRejectedValue(new Error('pool timeout'));

        await ready();

        expect(body().pool).toEqual({
          total: 20,
          idle: 0,
          waiting: 7,
          max: 20,
        });
      });
    });

    describe('when the database hangs', () => {
      beforeEach(() => {
        prisma.$queryRaw.mockReturnValue(new Promise(() => undefined));
      });

      it('does not respond before the 3-second timeout', async () => {
        void ready();
        await vi.advanceTimersByTimeAsync(2999);

        expect(res.status).not.toHaveBeenCalled();
        expect(res.json).not.toHaveBeenCalled();
      });

      it('responds 503 with a timeout error after 3 seconds', async () => {
        const pending = ready();
        await vi.advanceTimersByTimeAsync(3000);
        await pending;

        expect(res.status).toHaveBeenCalledWith(503);
        expect(body().status).toBe('degraded');
        expect(body().db).toEqual({
          ok: false,
          latencyMs: 3000,
          error: 'timeout',
        });
      });
    });
  });
});
