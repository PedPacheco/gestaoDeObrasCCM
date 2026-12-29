import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';

import { MetricsAccessGuard } from 'src/infra/observability/metricsAccess.guard';

const createContext = (authorization?: string, remoteAddress = '127.0.0.1') =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({
        headers: authorization ? { authorization } : {},
        socket: { remoteAddress },
      }),
    }),
  }) as ExecutionContext;

describe('MetricsAccessGuard', () => {
  const guard = new MetricsAccessGuard();

  afterEach(() => {
    delete process.env.METRICS_TOKEN;
  });

  it('allows loopback access when no metrics token is configured', () => {
    delete process.env.METRICS_TOKEN;

    expect(guard.canActivate(createContext())).toBe(true);
  });

  it.each(['::1', '::ffff:127.0.0.1', '127.0.0.1'])(
    'allows loopback address %s',
    (remoteAddress) => {
      expect(guard.canActivate(createContext(undefined, remoteAddress))).toBe(
        true,
      );
    },
  );

  it('rejects non-loopback access when no metrics token is configured', () => {
    delete process.env.METRICS_TOKEN;

    expect(() =>
      guard.canActivate(createContext(undefined, '10.0.0.8')),
    ).toThrow(ForbiddenException);
  });

  it('rejects access when the remote address is missing', () => {
    delete process.env.METRICS_TOKEN;
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {}, socket: {} }),
      }),
    } as ExecutionContext;

    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows the exact bearer token', () => {
    process.env.METRICS_TOKEN = 'monitoring-secret';

    expect(
      guard.canActivate(
        createContext('Bearer monitoring-secret', '10.0.0.8'),
      ),
    ).toBe(true);
  });

  it('rejects a missing token when METRICS_TOKEN is configured', () => {
    process.env.METRICS_TOKEN = 'monitoring-secret';

    expect(() =>
      guard.canActivate(createContext(undefined, '127.0.0.1')),
    ).toThrow(ForbiddenException);
  });

  it('rejects malformed and mismatched authorization', () => {
    process.env.METRICS_TOKEN = 'monitoring-secret';

    expect(() =>
      guard.canActivate(createContext('monitoring-secret')),
    ).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(createContext('Bearer different')),
    ).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(createContext('Bearer MONITORING-SECRET')),
    ).toThrow(ForbiddenException);
  });
});