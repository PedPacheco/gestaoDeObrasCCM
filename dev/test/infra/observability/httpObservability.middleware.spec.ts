import { Logger } from '@nestjs/common';
import { EventEmitter } from 'events';
import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from 'vitest';

// Keep the class export and avoid loading prom-client
vi.mock('src/infra/observability/metrics.service', () => ({
  MetricsService: class MetricsService {},
}));

import { httpObservability } from 'src/infra/observability/httpObservability.middleware'; // ← ajuste

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const START_BYTES = 1000;

function createMetrics() {
  return {
    httpInFlight: { inc: vi.fn(), dec: vi.fn() },
    httpDuration: { observe: vi.fn() },
    httpResponseBytes: { observe: vi.fn() },
    httpAborted: { inc: vi.fn() },
    dbQueriesPerRequest: { observe: vi.fn() },
    dbTimePerRequest: { observe: vi.fn() },
    markUserActive: vi.fn(),
  };
}

class FakeResponse extends EventEmitter {
  statusCode = 200;
  writableFinished = false;
  setHeader = vi.fn();
}

interface FakeRequest {
  originalUrl: string;
  method: string;
  headers: Record<string, unknown>;
  socket: { bytesWritten: number };
  route?: { path?: string };
  baseUrl?: string;
  ip?: string;
  user?: { sub?: number };
  id?: string;
}

const createRequest = (overrides: Partial<FakeRequest> = {}): FakeRequest => ({
  originalUrl: '/obras/10?page=1',
  method: 'GET',
  headers: {},
  socket: { bytesWritten: START_BYTES },
  route: { path: '/:id' },
  baseUrl: '/obras',
  ip: '10.0.0.1',
  ...overrides,
});

// Controlled monotonic clock (nanoseconds)
let clock = BigInt(0);
const elapse = (ms: number) => {
  clock += BigInt(Math.round(ms * 1_000_000));
};

let metrics: ReturnType<typeof createMetrics>;
let logSpy: MockInstance;
let warnSpy: MockInstance;
let errorSpy: MockInstance;

function setup(overrides: Partial<FakeRequest> = {}) {
  const middleware = httpObservability(metrics as never);
  const req = createRequest(overrides);
  const res = new FakeResponse();
  const next = vi.fn();

  middleware(req as never, res as never, next);

  /** Simulates Express completing the response: 'finish' followed by 'close'. */
  const finish = ({
    status = 200,
    elapsedMs = 10,
    bytesWritten = START_BYTES + 500,
  } = {}) => {
    elapse(elapsedMs);
    req.socket.bytesWritten = bytesWritten;
    res.statusCode = status;
    res.writableFinished = true;
    res.emit('finish');
    res.emit('close');
  };

  /** Simulates the client closing the connection before the response ends. */
  const abort = ({ elapsedMs = 10 } = {}) => {
    elapse(elapsedMs);
    res.emit('close');
  };

  return { req, res, next, finish, abort };
}

const loggedLine = (spy: MockInstance) =>
  JSON.parse(spy.mock.calls[0][0] as string);

const originalEnv = { ...process.env };

beforeEach(() => {
  delete process.env.SLOW_REQUEST_MS;
  delete process.env.HTTP_LOG_ALL;

  clock = BigInt(0);
  vi.spyOn(process.hrtime, 'bigint').mockImplementation(() => clock);

  metrics = createMetrics();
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
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('httpObservability', () => {
  describe('ignored paths', () => {
    it.each([
      '/metrics',
      '/health',
      '/health/ready',
      '/health/live?deep=1',
      '/metrics?x=1',
    ])('skips instrumentation for %s', (originalUrl) => {
      const { res, next } = setup({ originalUrl });

      expect(next).toHaveBeenCalledTimes(1);
      expect(res.setHeader).not.toHaveBeenCalled();
      expect(metrics.httpInFlight.inc).not.toHaveBeenCalled();
      expect(res.listenerCount('finish')).toBe(0);
      expect(res.listenerCount('close')).toBe(0);
    });

    it.each(['/metricsx', '/healthcheck', '/api/health'])(
      'instruments paths that only look like ignored ones (%s)',
      (originalUrl) => {
        setup({ originalUrl });

        expect(metrics.httpInFlight.inc).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe('request id', () => {
    it('reuses the incoming x-request-id header', () => {
      const { req, res } = setup({ headers: { 'x-request-id': 'front-123' } });

      expect(req.id).toBe('front-123');
      expect(res.setHeader).toHaveBeenCalledWith('x-request-id', 'front-123');
    });

    it('accepts an incoming id with exactly 64 characters', () => {
      const id = 'a'.repeat(64);
      const { req } = setup({ headers: { 'x-request-id': id } });

      expect(req.id).toBe(id);
    });

    it('generates a new UUID when the incoming id is longer than 64 characters', () => {
      const { req } = setup({ headers: { 'x-request-id': 'a'.repeat(65) } });

      expect(req.id).toMatch(UUID_REGEX);
    });

    it('generates a new UUID when the header is sent multiple times', () => {
      const { req } = setup({ headers: { 'x-request-id': ['a', 'b'] } });

      expect(req.id).toMatch(UUID_REGEX);
    });

    it('generates a new UUID when the header is missing', () => {
      const { req, res } = setup();

      expect(req.id).toMatch(UUID_REGEX);
      expect(res.setHeader).toHaveBeenCalledWith('x-request-id', req.id);
    });

    it('generates different ids for different requests', () => {
      const first = setup().req.id;
      const second = setup().req.id;

      expect(first).not.toBe(second);
    });
  });

  describe('request lifecycle', () => {
    it('registers the listeners and calls next synchronously', () => {
      const { res, next } = setup();

      expect(next).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
      expect(res.listenerCount('finish')).toBe(1);
      expect(res.listenerCount('close')).toBe(1);
    });

    it('increments in-flight requests on start and decrements once on completion', () => {
      const { finish } = setup();

      expect(metrics.httpInFlight.inc).toHaveBeenCalledTimes(1);
      expect(metrics.httpInFlight.dec).not.toHaveBeenCalled();

      finish();

      expect(metrics.httpInFlight.dec).toHaveBeenCalledTimes(1);
    });

    it('records each request only once even when both finish and close fire', () => {
      const { finish } = setup();

      finish();

      expect(metrics.httpDuration.observe).toHaveBeenCalledTimes(1);
      expect(metrics.httpResponseBytes.observe).toHaveBeenCalledTimes(1);
    });

    it('treats a close event after a finished response as a completed request', () => {
      const { res } = setup();

      elapse(10);
      res.statusCode = 204;
      res.writableFinished = true;
      res.emit('close');

      expect(metrics.httpAborted.inc).not.toHaveBeenCalled();
      expect(metrics.httpDuration.observe).toHaveBeenCalledWith(
        { method: 'GET', route: '/obras/:id', status_code: '204' },
        0.01,
      );
    });
  });

  describe('completed requests', () => {
    it('observes database query and time metrics for the request route', () => {
      const { finish } = setup();

      finish();

      expect(metrics.dbQueriesPerRequest.observe).toHaveBeenCalledWith(
        { route: '/obras/:id' },
        0,
      );
      expect(metrics.dbTimePerRequest.observe).toHaveBeenCalledWith(
        { route: '/obras/:id' },
        0,
      );
    });

    it('marks authenticated users as active', () => {
      const { finish } = setup({ user: { sub: 42 } });

      finish();

      expect(metrics.markUserActive).toHaveBeenCalledWith(42);
    });

    it('does not mark anonymous users as active', () => {
      const { finish } = setup();

      finish();

      expect(metrics.markUserActive).not.toHaveBeenCalled();
    });

    it('observes the duration in seconds with method, route and status labels', () => {
      const { finish } = setup();

      finish({ status: 201, elapsedMs: 150 });

      expect(metrics.httpDuration.observe).toHaveBeenCalledWith(
        { method: 'GET', route: '/obras/:id', status_code: '201' },
        0.15,
      );
    });

    it('observes the number of bytes written for the response', () => {
      const { finish } = setup();

      finish({ bytesWritten: START_BYTES + 2048 });

      expect(metrics.httpResponseBytes.observe).toHaveBeenCalledWith(
        { route: '/obras/:id' },
        2048,
      );
    });

    it('never reports a negative byte count', () => {
      const { finish } = setup();

      finish({ bytesWritten: START_BYTES - 100 });

      expect(metrics.httpResponseBytes.observe).toHaveBeenCalledWith(
        { route: '/obras/:id' },
        0,
      );
    });

    it('does not count completed requests as aborted', () => {
      const { finish } = setup();

      finish();

      expect(metrics.httpAborted.inc).not.toHaveBeenCalled();
    });
  });

  describe('route label', () => {
    it('combines the router base URL with the route pattern', () => {
      const { finish } = setup({
        baseUrl: '/api/obras',
        route: { path: '/:id/itens' },
      });

      finish();

      expect(metrics.httpResponseBytes.observe).toHaveBeenCalledWith(
        { route: '/api/obras/:id/itens' },
        expect.any(Number),
      );
    });

    it('uses only the route pattern when there is no base URL', () => {
      const { finish } = setup({
        baseUrl: undefined,
        route: { path: '/obras/:id' },
      });

      finish();

      expect(metrics.httpResponseBytes.observe).toHaveBeenCalledWith(
        { route: '/obras/:id' },
        expect.any(Number),
      );
    });

    it.each([
      ['no matched route', undefined],
      ['a route without path', {}],
    ])('uses "unmatched" when there is %s', (_label, route) => {
      const { finish } = setup({ route });

      finish({ status: 404 });

      expect(metrics.httpDuration.observe).toHaveBeenCalledWith(
        { method: 'GET', route: 'unmatched', status_code: '404' },
        expect.any(Number),
      );
    });
  });

  describe('aborted requests', () => {
    it('records the request with status 499 and counts it as aborted', () => {
      const { abort } = setup({ method: 'POST' });

      abort({ elapsedMs: 800 });

      expect(metrics.httpDuration.observe).toHaveBeenCalledWith(
        { method: 'POST', route: '/obras/:id', status_code: '499' },
        0.8,
      );
      expect(metrics.httpAborted.inc).toHaveBeenCalledWith({
        method: 'POST',
        route: '/obras/:id',
      });
      expect(metrics.httpInFlight.dec).toHaveBeenCalledTimes(1);
    });

    it('does not observe response bytes for aborted requests', () => {
      const { abort } = setup();

      abort();

      expect(metrics.httpResponseBytes.observe).not.toHaveBeenCalled();
    });

    it('logs a warning flagged as aborted', () => {
      const { abort } = setup();

      abort();

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(loggedLine(warnSpy)).toMatchObject({ status: 499, aborted: true });
    });

    it('ignores a finish event emitted after the abort', () => {
      const { res, abort } = setup();

      abort();
      res.emit('finish');

      expect(metrics.httpDuration.observe).toHaveBeenCalledTimes(1);
      expect(metrics.httpInFlight.dec).toHaveBeenCalledTimes(1);
    });
  });

  describe('logging', () => {
    it('writes a structured JSON line with the request details', () => {
      const { req, finish } = setup({
        method: 'PUT',
        headers: { 'x-request-id': 'req-1' },
        user: { sub: 42 },
        ip: '10.1.2.3',
      });

      finish({ status: 500, elapsedMs: 120, bytesWritten: START_BYTES + 300 });

      expect(loggedLine(errorSpy)).toEqual({
        type: 'http',
        requestId: req.id,
        method: 'PUT',
        route: '/obras/:id',
        path: '/obras/10',
        status: 500,
        durationMs: 120,
        bytes: 300,
        userId: 42,
        ip: '10.1.2.3',
        aborted: false,
      });
    });

    it('omits the user id for anonymous requests', () => {
      const { finish } = setup();

      finish({ status: 500 });

      expect(loggedLine(errorSpy)).not.toHaveProperty('userId');
    });

    it('omits the user id when the user has no subject', () => {
      const { finish } = setup({ user: {} });

      finish({ status: 500 });

      expect(loggedLine(errorSpy)).not.toHaveProperty('userId');
    });

    it('does not log fast successful requests by default', () => {
      const { finish } = setup();

      finish({ status: 200, elapsedMs: 50 });

      expect(logSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it.each([500, 502, 503])('logs status %i as an error', (status) => {
      const { finish } = setup();

      finish({ status });

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('logs rate-limited requests (429) as a warning', () => {
      const { finish } = setup();

      finish({ status: 429 });

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(loggedLine(warnSpy).status).toBe(429);
    });

    it.each([401, 404])(
      'does not log fast client errors such as %i',
      (status) => {
        const { finish } = setup();

        finish({ status });

        expect(warnSpy).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
      },
    );

    it('does not log a request just below the default 2000 ms threshold', () => {
      const { finish } = setup();

      finish({ elapsedMs: 1999 });

      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('logs a request reaching the default 2000 ms threshold as a warning', () => {
      const { finish } = setup();

      finish({ elapsedMs: 2000 });

      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(loggedLine(warnSpy).durationMs).toBe(2000);
    });

    it('uses SLOW_REQUEST_MS as the slow request threshold', () => {
      process.env.SLOW_REQUEST_MS = '500';
      const { finish } = setup();

      finish({ elapsedMs: 500 });

      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('reads the configuration when the middleware is created, not per request', () => {
      const { finish } = setup();
      process.env.SLOW_REQUEST_MS = '10';
      process.env.HTTP_LOG_ALL = 'true';

      finish({ elapsedMs: 50 });

      expect(warnSpy).not.toHaveBeenCalled();
      expect(logSpy).not.toHaveBeenCalled();
    });

    it('prefers the error level for slow server errors', () => {
      const { finish } = setup();

      finish({ status: 500, elapsedMs: 5000 });

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it('logs every request when HTTP_LOG_ALL is "true"', () => {
      process.env.HTTP_LOG_ALL = 'true';
      const { finish } = setup();

      finish({ status: 200, elapsedMs: 10 });

      expect(logSpy).toHaveBeenCalledTimes(1);
      expect(loggedLine(logSpy)).toMatchObject({ status: 200, aborted: false });
    });

    it('keeps the error level for server errors when HTTP_LOG_ALL is enabled', () => {
      process.env.HTTP_LOG_ALL = 'true';
      const { finish } = setup();

      finish({ status: 500 });

      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(logSpy).not.toHaveBeenCalled();
    });

    it.each(['1', 'TRUE', 'yes'])(
      'does not enable full logging for HTTP_LOG_ALL=%s',
      (value) => {
        process.env.HTTP_LOG_ALL = value;
        const { finish } = setup();

        finish();

        expect(logSpy).not.toHaveBeenCalled();
      },
    );
  });
});
