import { Logger } from '@nestjs/common';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
  type MockInstance,
} from 'vitest';

// ---------------------------------------------------------------------------
// Types for the fakes
// ---------------------------------------------------------------------------
interface FakePool {
  options: Record<string, unknown>;
  totalCount: number;
  idleCount: number;
  waitingCount: number;
  on: Mock;
  connect: Mock;
  query: Mock;
  end: Mock;
}

interface FakeAdapter {
  pool: unknown;
  options: {
    schema: string;
    disposeExternalPool: boolean;
    onPoolError: (error: Error) => void;
  };
}

interface FakeClientOptions {
  adapter: FakeAdapter;
  transactionOptions: { maxWait: number; timeout: number };
  log: Array<{ emit: string; level: string }>;
}

type QueryHandler = (event: { query: string; duration: number }) => void;

// ---------------------------------------------------------------------------
// Shared state between the module mocks and the tests
// ---------------------------------------------------------------------------
const mocks = vi.hoisted(() => ({
  pools: [] as FakePool[],
  adapters: [] as FakeAdapter[],
  clientOptions: [] as FakeClientOptions[],
  $connect: undefined as Mock | undefined,
  $disconnect: undefined as Mock | undefined,
  $on: undefined as Mock | undefined,
  acquireObserver: undefined as ((seconds: number) => void) | undefined,
}));

vi.mock('pg', () => ({
  Pool: class {
    options: Record<string, unknown>;
    totalCount = 5;
    idleCount = 3;
    waitingCount = 1;
    on = vi.fn();
    connect = vi.fn().mockResolvedValue({
      query: vi.fn().mockResolvedValue([]),
      release: vi.fn(),
    });
    query = vi.fn().mockResolvedValue([]);
    end = vi.fn().mockResolvedValue(undefined);

    constructor(config: Record<string, unknown>) {
      this.options = { ...config };
      mocks.pools.push(this);
    }
  },
}));

vi.mock('@prisma/adapter-pg', () => ({
  PrismaPg: class {
    constructor(
      public readonly pool: unknown,
      public readonly options: FakeAdapter['options'],
    ) {
      mocks.adapters.push(this);
    }
  },
}));

vi.mock('src/infra/observability/instrumentPool', () => ({
  instrumentPool: (pool: unknown, onAcquire: (seconds: number) => void) => {
    mocks.acquireObserver = onAcquire;
    return pool;
  },
}));

vi.mock('src/infra/generated/prisma/client', () => ({
  PrismaClient: class {
    $connect = mocks.$connect;
    $disconnect = mocks.$disconnect;

    constructor(options: FakeClientOptions) {
      mocks.clientOptions.push(options);
      // undefined simulates a Prisma version without $on support
      (this as Record<string, unknown>).$on = mocks.$on;
    }
  },
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const DATABASE_URL = 'postgresql://user:pass@localhost:5432/sigo?schema=obras';

const DB_ENV_KEYS = [
  'DATABASE_URL',
  'DB_POOL_MAX',
  'DB_POOL_IDLE_MS',
  'DB_POOL_ACQUIRE_TIMEOUT_MS',
  'DB_STATEMENT_TIMEOUT_MS',
  'DB_TX_MAX_WAIT_MS',
  'DB_TX_TIMEOUT_MS',
  'DB_SLOW_QUERY_MS',
] as const;

const originalEnv = { ...process.env };

const lastPool = (): FakePool => mocks.pools[mocks.pools.length - 1];
const lastAdapter = (): FakeAdapter =>
  mocks.adapters[mocks.adapters.length - 1];
const lastClientOptions = (): FakeClientOptions =>
  mocks.clientOptions[mocks.clientOptions.length - 1];

function captureQueryHandler(): QueryHandler {
  expect(mocks.$on).toHaveBeenCalledWith('query', expect.any(Function));
  return mocks.$on!.mock.calls[0][1] as QueryHandler;
}

let logSpy: MockInstance;
let warnSpy: MockInstance;
let errorSpy: MockInstance;

beforeEach(() => {
  mocks.pools.length = 0;
  mocks.adapters.length = 0;
  mocks.clientOptions.length = 0;
  mocks.$connect = vi.fn().mockResolvedValue(undefined);
  mocks.$disconnect = vi.fn().mockResolvedValue(undefined);
  mocks.$on = vi.fn();
  mocks.acquireObserver = undefined;

  for (const key of DB_ENV_KEYS) delete process.env[key];
  process.env.DATABASE_URL = DATABASE_URL;

  logSpy = vi
    .spyOn(Logger.prototype, 'log')
    .mockImplementation(() => undefined);
  warnSpy = vi
    .spyOn(Logger.prototype, 'warn')
    .mockImplementation(() => undefined);
  errorSpy = vi
    .spyOn(Logger.prototype, 'error')
    .mockImplementation(() => undefined);
});

afterAll(() => {
  process.env = originalEnv;
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('PrismaService', () => {
  describe('constructor', () => {
    it('throws when DATABASE_URL is not defined', () => {
      delete process.env.DATABASE_URL;

      expect(() => new PrismaService()).toThrow(
        'DATABASE_URL não está definida',
      );
      expect(mocks.pools).toHaveLength(0);
    });

    it('creates the pg pool with safe defaults when no env vars are set', () => {
      new PrismaService();

      expect(lastPool().options).toEqual({
        connectionString: DATABASE_URL,
        max: 20,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        statement_timeout: 120_000,
        idle_in_transaction_session_timeout: 60_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
        application_name: 'sigo-api',
      });
    });

    it('applies pool settings from environment variables', () => {
      process.env.DB_POOL_MAX = '5';
      process.env.DB_POOL_IDLE_MS = '1000';
      process.env.DB_POOL_ACQUIRE_TIMEOUT_MS = '2000';
      process.env.DB_STATEMENT_TIMEOUT_MS = '3000';

      new PrismaService();

      expect(lastPool().options).toMatchObject({
        max: 5,
        idleTimeoutMillis: 1000,
        connectionTimeoutMillis: 2000,
        statement_timeout: 3000,
      });
    });

    it.each([
      ['non-numeric', 'abc'],
      ['zero', '0'],
      ['negative', '-5'],
    ])('falls back to defaults when env values are %s', (_label, value) => {
      for (const key of DB_ENV_KEYS) {
        if (key !== 'DATABASE_URL') process.env[key] = value;
      }

      new PrismaService();

      expect(lastPool().options).toMatchObject({
        max: 20,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        statement_timeout: 120_000,
      });
      expect(lastClientOptions().transactionOptions).toEqual({
        maxWait: 10_000,
        timeout: 30_000,
      });

      // Slow query threshold also falls back to 1000 ms
      captureQueryHandler()({ query: 'SELECT 1', duration: 1000 });
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('reads the schema from the DATABASE_URL query string', () => {
      new PrismaService();

      expect(lastAdapter().options.schema).toBe('obras');
    });

    it('falls back to the "public" schema when the URL has no schema param', () => {
      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/sigo';

      new PrismaService();

      expect(lastAdapter().options.schema).toBe('public');
    });

    it('hands the external pool to the adapter without letting it dispose the pool', () => {
      new PrismaService();

      expect(lastAdapter().pool).toBe(lastPool());
      expect(lastAdapter().options.disposeExternalPool).toBe(false);
      expect(lastClientOptions().adapter).toBe(lastAdapter());
    });

    it('uses default transaction options', () => {
      new PrismaService();

      expect(lastClientOptions().transactionOptions).toEqual({
        maxWait: 10_000,
        timeout: 30_000,
      });
    });

    it('applies transaction options from environment variables', () => {
      process.env.DB_TX_MAX_WAIT_MS = '4000';
      process.env.DB_TX_TIMEOUT_MS = '5000';

      new PrismaService();

      expect(lastClientOptions().transactionOptions).toEqual({
        maxWait: 4000,
        timeout: 5000,
      });
    });

    it('emits query logs as events and warnings/errors to stdout', () => {
      new PrismaService();

      expect(lastClientOptions().log).toEqual([
        { emit: 'event', level: 'query' },
        { emit: 'stdout', level: 'warn' },
        { emit: 'stdout', level: 'error' },
      ]);
    });
  });

  describe('pool error handling', () => {
    it('logs errors from idle pool connections instead of crashing the process', () => {
      new PrismaService();

      expect(lastPool().on).toHaveBeenCalledWith('error', expect.any(Function));
      const onError = lastPool().on.mock.calls[0][1] as (error: Error) => void;

      expect(() => onError(new Error('connection reset'))).not.toThrow();
      expect(errorSpy).toHaveBeenCalledWith(
        'Erro em conexão ociosa do pool: connection reset',
      );
    });

    it('logs errors reported by the adapter pool', () => {
      new PrismaService();

      lastAdapter().options.onPoolError(new Error('adapter failure'));

      expect(errorSpy).toHaveBeenCalledWith(
        'Erro no pool do adapter: adapter failure',
      );
    });
  });

  describe('lifecycle hooks', () => {
    it('connects to the database on module init', async () => {
      const service = new PrismaService();

      await service.onModuleInit();

      expect(mocks.$connect).toHaveBeenCalledTimes(1);
      expect(logSpy).toHaveBeenCalledWith('Prisma connected successfully');
    });

    it('propagates connection failures on module init', async () => {
      mocks.$connect = vi.fn().mockRejectedValue(new Error('database down'));
      const service = new PrismaService();

      await expect(service.onModuleInit()).rejects.toThrow('database down');
      expect(logSpy).not.toHaveBeenCalledWith('Prisma connected successfully');
    });

    it('disconnects Prisma before closing the pool on module destroy', async () => {
      const service = new PrismaService();
      const pool = lastPool();

      await service.onModuleDestroy();

      expect(mocks.$disconnect).toHaveBeenCalledTimes(1);
      expect(pool.end).toHaveBeenCalledTimes(1);
      expect(mocks.$disconnect!.mock.invocationCallOrder[0]).toBeLessThan(
        pool.end.mock.invocationCallOrder[0],
      );
      expect(logSpy).toHaveBeenCalledWith('Prisma disconnected successfully');
    });
  });

  describe('getPoolStats', () => {
    it('returns the current pool counters and the configured max', () => {
      const service = new PrismaService();

      expect(service.getPoolStats()).toEqual({
        total: 5,
        idle: 3,
        waiting: 1,
        max: 20,
      });
    });

    it('reports a max of 10 when the pool has no explicit max', () => {
      const service = new PrismaService();
      lastPool().options.max = undefined;

      expect(service.getPoolStats().max).toBe(10);
    });
  });

  describe('pool observations and database ping', () => {
    it('forwards pool acquisition durations to the registered observer', () => {
      const service = new PrismaService();
      const observer = vi.fn();
      service.setPoolAcquireObserver(observer);

      mocks.acquireObserver!(0.25);

      expect(observer).toHaveBeenCalledWith(0.25);
    });

    it('pings the database, executes SELECT 1 and releases the client', async () => {
      const service = new PrismaService();
      const pool = lastPool();
      const query = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
      const release = vi.fn();
      pool.connect.mockResolvedValue({ query, release });

      const seconds = await service.pingDatabase();

      expect(pool.connect).toHaveBeenCalled();
      expect(query).toHaveBeenCalledWith('SELECT 1');
      expect(release).toHaveBeenCalledTimes(1);
      expect(seconds).toBeGreaterThanOrEqual(0);
    });

    it('releases the ping client when SELECT 1 fails', async () => {
      const service = new PrismaService();
      const pool = lastPool();
      const query = vi
        .fn()
        .mockRejectedValue(new Error('database unavailable'));
      const release = vi.fn();
      pool.connect.mockResolvedValue({ query, release });

      await expect(service.pingDatabase()).rejects.toThrow(
        'database unavailable',
      );
      expect(release).toHaveBeenCalledTimes(1);
    });
  });

  describe('query subscription', () => {
    it('subscribes to query events on construction', () => {
      new PrismaService();

      expect(mocks.$on).toHaveBeenCalledTimes(1);
      expect(mocks.$on).toHaveBeenCalledWith('query', expect.any(Function));
    });

    it('forwards query durations to the registered observer', () => {
      const service = new PrismaService();
      const observer = vi.fn();
      service.setQueryObserver(observer);

      captureQueryHandler()({ query: 'SELECT 1', duration: 12 });

      expect(observer).toHaveBeenCalledWith(12);
    });

    it('handles query events safely when no observer is registered', () => {
      new PrismaService();

      expect(() =>
        captureQueryHandler()({ query: 'SELECT 1', duration: 12 }),
      ).not.toThrow();
    });

    it('does not log queries faster than the slow threshold', () => {
      new PrismaService();

      captureQueryHandler()({ query: 'SELECT 1', duration: 999 });

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('logs a structured slow_query warning when the duration reaches the threshold', () => {
      new PrismaService();

      captureQueryHandler()({
        query: 'SELECT * FROM notas_d5',
        duration: 1000,
      });

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(JSON.parse(warnSpy.mock.calls[0][0] as string)).toEqual({
        type: 'slow_query',
        durationMs: 1000,
        query: 'SELECT * FROM notas_d5',
      });
    });

    it('truncates the logged SQL to 500 characters', () => {
      new PrismaService();

      captureQueryHandler()({ query: 'x'.repeat(800), duration: 5000 });

      const payload = JSON.parse(warnSpy.mock.calls[0][0] as string);
      expect(payload.query).toHaveLength(500);
    });

    it('uses DB_SLOW_QUERY_MS as the slow query threshold', () => {
      process.env.DB_SLOW_QUERY_MS = '50';
      new PrismaService();
      const handler = captureQueryHandler();

      handler({ query: 'SELECT 1', duration: 49 });
      expect(warnSpy).not.toHaveBeenCalled();

      handler({ query: 'SELECT 1', duration: 50 });
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('warns and skips the subscription when $on is not available', () => {
      mocks.$on = undefined;

      expect(() => new PrismaService()).not.toThrow();
      expect(warnSpy).toHaveBeenCalledWith(
        'Prisma sem suporte a $on("query"): métricas de query desativadas',
      );
    });

    it('warns with the error message when subscribing throws an Error', () => {
      mocks.$on = vi.fn(() => {
        throw new Error('unsupported event');
      });

      expect(() => new PrismaService()).not.toThrow();
      expect(warnSpy).toHaveBeenCalledWith(
        'Não foi possível assinar eventos de query: unsupported event',
      );
    });

    it('warns with the stringified value when subscribing throws a non-Error', () => {
      mocks.$on = vi.fn(() => {
        throw 'raw failure';
      });

      expect(() => new PrismaService()).not.toThrow();
      expect(warnSpy).toHaveBeenCalledWith(
        'Não foi possível assinar eventos de query: raw failure',
      );
    });
  });
});
