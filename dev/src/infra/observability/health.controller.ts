import { Controller, Get, Res } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { Public } from 'src/shared/costants';

const DB_CHECK_TIMEOUT_MS = 3000;

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** O processo está de pé? (não toca no banco) */
  @Public()
  @SkipThrottle()
  @Get('live')
  live() {
    return { status: 'ok', uptimeSec: Math.round(process.uptime()) };
  }

  /** Está pronto para atender? Valida banco e devolve estado do pool. */
  @Public()
  @SkipThrottle()
  @Get('ready')
  async ready(@Res() res: Response): Promise<void> {
    const startedAt = Date.now();
    let dbOk = false;
    let dbError: string | undefined;

    try {
      await Promise.race([
        this.prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error('timeout')),
            DB_CHECK_TIMEOUT_MS,
          ).unref(),
        ),
      ]);
      dbOk = true;
    } catch (error) {
      dbError = error instanceof Error ? error.message : String(error);
    }

    const mem = process.memoryUsage();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      uptimeSec: Math.round(process.uptime()),
      db: { ok: dbOk, latencyMs: Date.now() - startedAt, error: dbError },
      pool: this.prisma.getPoolStats(),
      memoryMb: {
        rss: Math.round(mem.rss / 1048576),
        heapUsed: Math.round(mem.heapUsed / 1048576),
      },
    });
  }
}
