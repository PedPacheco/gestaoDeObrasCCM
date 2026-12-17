import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * Protege /metrics sem depender do JWT dos usuários.
 *  - METRICS_TOKEN definido  → exige `Authorization: Bearer <token>`
 *  - METRICS_TOKEN ausente   → só aceita conexões vindas da própria máquina
 */
@Injectable()
export class MetricsAccessGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const expected = process.env.METRICS_TOKEN;

    if (expected) {
      const header = req.headers.authorization ?? '';
      const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
      const a = Buffer.from(provided);
      const b = Buffer.from(expected);
      if (a.length === b.length && timingSafeEqual(a, b)) return true;
      throw new ForbiddenException();
    }

    if (LOOPBACK.has(req.socket.remoteAddress ?? '')) return true;
    throw new ForbiddenException();
  }
}
