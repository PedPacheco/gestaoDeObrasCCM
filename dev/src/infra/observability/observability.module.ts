import { Global, Module, OnModuleInit } from '@nestjs/common';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { DbPingService } from './dbPing.service';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { MetricsAccessGuard } from './metricsAccess.guard';

@Global()
@Module({
  controllers: [MetricsController, HealthController],
  providers: [MetricsService, MetricsAccessGuard, DbPingService],
  exports: [MetricsService],
})
export class ObservabilityModule implements OnModuleInit {
  constructor(
    private readonly metrics: MetricsService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit(): void {
    this.prisma.setPoolAcquireObserver((seconds) =>
      this.metrics.dbPoolAcquire.observe(seconds),
    );
    this.metrics.bindDbPool(() => this.prisma.getPoolStats());
    this.prisma.setQueryObserver((durationMs) =>
      this.metrics.observeQuery(durationMs),
    );
  }
}
