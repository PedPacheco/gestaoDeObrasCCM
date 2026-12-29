import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { MetricsService } from './metrics.service';
import { requestDbStats } from './requestDbStats';

const IGNORED_PATHS = ['/metrics', '/health'];

/**
 * Middleware Express (roda antes dos guards): por isso enxerga também 401, 404,
 * 429 e requisições abortadas, que um interceptor do Nest não veria.
 *
 *  - gera/propaga `x-request-id` (o frontend envia o mesmo id nas chamadas)
 *  - registra as métricas HTTP
 *  - escreve UMA linha JSON por requisição relevante (erro, lenta, abortada, 429)
 *    Para logar todas: HTTP_LOG_ALL=true
 */
export function httpObservability(metrics: MetricsService) {
  const logger = new Logger('HTTP');
  const slowMs = Number(process.env.SLOW_REQUEST_MS ?? 2000);
  const logAll = process.env.HTTP_LOG_ALL === 'true';

  return (req: Request, res: Response, next: NextFunction): void => {
    const path = req.originalUrl.split('?')[0];
    if (IGNORED_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) {
      return next();
    }

    const startedAt = process.hrtime.bigint();
    const startBytes = req.socket.bytesWritten;
    const incoming = req.headers['x-request-id'];
    const requestId =
      typeof incoming === 'string' && incoming.length <= 64
        ? incoming
        : randomUUID();

    (req as Request & { id?: string }).id = requestId;
    res.setHeader('x-request-id', requestId);
    metrics.httpInFlight.inc();
    const dbStats = { queries: 0, seconds: 0 };

    let recorded = false;
    const record = (aborted: boolean) => {
      if (recorded) return;
      recorded = true;
      metrics.httpInFlight.dec();

      const seconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
      const durationMs = Math.round(seconds * 1000);
      // Rota do Express ("/obras/:id"): evita explosão de cardinalidade por id.
      const route = req.route?.path
        ? `${req.baseUrl ?? ''}${req.route.path}`
        : 'unmatched';
      const status = aborted ? 499 : res.statusCode;
      const bytes = Math.max(0, req.socket.bytesWritten - startBytes);

      metrics.httpDuration.observe(
        { method: req.method, route, status_code: String(status) },
        seconds,
      );
      metrics.dbQueriesPerRequest.observe({ route }, dbStats.queries);
      metrics.dbTimePerRequest.observe({ route }, dbStats.seconds);
      const userId = (req as Request & { user?: { sub?: number } }).user?.sub;
      if (userId) metrics.markUserActive(userId);

      if (!aborted) metrics.httpResponseBytes.observe({ route }, bytes);
      if (aborted) metrics.httpAborted.inc({ method: req.method, route });

      const line = JSON.stringify({
        type: 'http',
        requestId,
        method: req.method,
        route,
        path,
        status,
        durationMs,
        bytes,
        userId,
        ip: req.ip,
        aborted,
      });

      if (status >= 500) logger.error(line);
      else if (aborted || status === 429 || durationMs >= slowMs)
        logger.warn(line);
      else if (logAll) logger.log(line);
    };

    res.on('finish', () => record(false));
    res.on('close', () => record(!res.writableFinished));
    requestDbStats.run(dbStats, next);
  };
}
