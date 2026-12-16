import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Keep the class exports: SWC decorator metadata and @UseGuards read them at runtime
vi.mock('src/infra/observability/metrics.service', () => ({
  MetricsService: class MetricsService {},
}));

vi.mock('src/infra/observability/metricsAccess.guard', () => ({
  MetricsAccessGuard: class MetricsAccessGuard {},
}));

import { MetricsController } from 'src/infra/observability/metrics.controller'; // ← ajuste
import { MetricsAccessGuard } from 'src/infra/observability/metricsAccess.guard'; // ← ajuste

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const PROMETHEUS_CONTENT_TYPE = 'text/plain; version=0.0.4; charset=utf-8';
const METRICS_PAYLOAD = [
  '# HELP sigo_http_requests_in_flight Pedidos HTTP em curso',
  '# TYPE sigo_http_requests_in_flight gauge',
  'sigo_http_requests_in_flight{app="sigo-api"} 3',
].join('\n');

const registry = {
  contentType: PROMETHEUS_CONTENT_TYPE,
  metrics: vi.fn(),
};

function createResponse() {
  const res = { set: vi.fn(), send: vi.fn() };
  res.set.mockReturnValue(res);
  res.send.mockReturnValue(res);
  return res;
}

let controller: MetricsController;
let res: ReturnType<typeof createResponse>;

const scrape = () => controller.scrape(res as never);

beforeEach(() => {
  registry.contentType = PROMETHEUS_CONTENT_TYPE;
  registry.metrics.mockReset().mockResolvedValue(METRICS_PAYLOAD);

  controller = new MetricsController({ registry } as never);
  res = createResponse();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('MetricsController', () => {
  describe('route metadata', () => {
    const handler = MetricsController.prototype.scrape;

    it('is mounted under the /metrics path', () => {
      expect(Reflect.getMetadata(PATH_METADATA, MetricsController)).toBe(
        'metrics',
      );
    });

    it('exposes scrape as a GET on the controller root', () => {
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('/');
      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
        RequestMethod.GET,
      );
    });

    it('protects the endpoint with the MetricsAccessGuard', () => {
      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([
        MetricsAccessGuard,
      ]);
    });

    it('skips rate limiting so Prometheus scrapes are never throttled', () => {
      const skipKeys = Reflect.getMetadataKeys(handler).filter(
        (key): key is string =>
          typeof key === 'string' && key.startsWith('THROTTLER:SKIP'),
      );

      expect(skipKeys.length).toBeGreaterThan(0);
      expect(
        skipKeys.every((key) => Reflect.getMetadata(key, handler) === true),
      ).toBe(true);
    });
  });

  describe('scrape', () => {
    it('responds with the Prometheus content type', async () => {
      await scrape();

      expect(res.set).toHaveBeenCalledTimes(1);
      expect(res.set).toHaveBeenCalledWith(
        'Content-Type',
        PROMETHEUS_CONTENT_TYPE,
      );
    });

    it('uses the content type provided by the registry', async () => {
      registry.contentType =
        'application/openmetrics-text; version=1.0.0; charset=utf-8';

      await scrape();

      expect(res.set).toHaveBeenCalledWith(
        'Content-Type',
        'application/openmetrics-text; version=1.0.0; charset=utf-8',
      );
    });

    it('sends the serialized metrics from the registry', async () => {
      await scrape();

      expect(registry.metrics).toHaveBeenCalledTimes(1);
      expect(res.send).toHaveBeenCalledTimes(1);
      expect(res.send).toHaveBeenCalledWith(METRICS_PAYLOAD);
    });

    it('sets the content type before sending the body', async () => {
      await scrape();

      expect(res.set.mock.invocationCallOrder[0]).toBeLessThan(
        res.send.mock.invocationCallOrder[0],
      );
    });

    it('waits for the registry to serialize the metrics before sending', async () => {
      let release!: (value: string) => void;
      registry.metrics.mockReturnValue(
        new Promise<string>((resolve) => (release = resolve)),
      );

      const pending = scrape();
      await Promise.resolve();

      expect(res.send).not.toHaveBeenCalled();

      release(METRICS_PAYLOAD);
      await pending;

      expect(res.send).toHaveBeenCalledWith(METRICS_PAYLOAD);
    });

    it('sends an empty body when the registry has no metrics', async () => {
      registry.metrics.mockResolvedValue('');

      await scrape();

      expect(res.send).toHaveBeenCalledWith('');
    });

    it('resolves without returning a value because the response is handled manually', async () => {
      await expect(scrape()).resolves.toBeUndefined();
    });

    it('propagates registry failures without sending a response', async () => {
      registry.metrics.mockRejectedValue(new Error('collect failed'));

      await expect(scrape()).rejects.toThrow('collect failed');
      expect(res.send).not.toHaveBeenCalled();
    });
  });
});
