import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { MetricsService } from './metrics.service';

@Injectable()
export class DbPingService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly metrics: MetricsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.ping(), 15_000);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async ping(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      this.metrics.dbPing.observe(await this.prisma.pingDatabase());
    } catch {
      this.metrics.dbPingFailures.inc();
    } finally {
      this.running = false;
    }
  }
}
