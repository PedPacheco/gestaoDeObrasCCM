import { Injectable } from '@nestjs/common';
import { performance } from 'perf_hooks';
import {
  collectDefaultMetrics,
  Counter,
  Gauge,
  Histogram,
  Registry,
} from 'prom-client';

export interface DbPoolStats {
  total: number;
  idle: number;
  waiting: number;
  max: number;
}

/**
 * Registro único de métricas do backend (formato Prometheus).
 *
 * Convenção: métricas próprias começam com `sigo_`; as métricas padrão do
 * Node (CPU, memória, event loop lag, GC) mantêm os nomes do prom-client.
 */
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  // ── HTTP ──────────────────────────────────────────────────────────────
  readonly httpDuration = new Histogram({
    name: 'sigo_http_request_duration_seconds',
    help: 'Duração das requisições HTTP',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [
      0.025, 0.05, 0.1, 0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 8, 10, 30, 60,
    ],
    registers: [this.registry],
  });

  readonly httpInFlight = new Gauge({
    name: 'sigo_http_requests_in_flight',
    help: 'Requisições HTTP em andamento',
    registers: [this.registry],
  });

  readonly httpResponseBytes = new Histogram({
    name: 'sigo_http_response_bytes',
    help: 'Bytes enviados por resposta (já comprimidos, incluindo cabeçalhos)',
    labelNames: ['route'] as const,
    buckets: [1e3, 1e4, 1e5, 5e5, 1e6, 5e6, 2e7],
    registers: [this.registry],
  });

  /** Cliente fechou a conexão antes da resposta terminar: sintoma típico de rede instável. */
  readonly httpAborted = new Counter({
    name: 'sigo_http_aborted_requests_total',
    help: 'Requisições abortadas pelo cliente antes de a resposta terminar',
    labelNames: ['method', 'route'] as const,
    registers: [this.registry],
  });

  // ── WebSocket ─────────────────────────────────────────────────────────
  readonly wsConnections = new Gauge({
    name: 'sigo_ws_connections',
    help: 'Conexões WebSocket abertas',
    labelNames: ['namespace'] as const,
    registers: [this.registry],
  });

  // ── Banco de dados ────────────────────────────────────────────────────
  readonly dbQueryDuration = new Histogram({
    name: 'sigo_db_query_duration_seconds',
    help: 'Duração das queries executadas pelo Prisma',
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [this.registry],
  });

  readonly dbSlowQueries = new Counter({
    name: 'sigo_db_slow_queries_total',
    help: 'Queries acima do limite DB_SLOW_QUERY_MS',
    registers: [this.registry],
  });

  private poolStatsProvider?: () => DbPoolStats;

  readonly dbPool = new Gauge({
    name: 'sigo_db_pool_connections',
    help: 'Conexões do pool do banco por estado (total, idle, waiting)',
    labelNames: ['state'] as const,
    registers: [this.registry],
    collect: () => {
      const stats = this.poolStatsProvider?.();
      if (!stats) return;
      this.dbPool.set({ state: 'total' }, stats.total);
      this.dbPool.set({ state: 'idle' }, stats.idle);
      this.dbPool.set({ state: 'waiting' }, stats.waiting);
      this.dbPool.set({ state: 'max' }, stats.max);
    },
  });

  readonly dbQueriesPerRequest = new Histogram({
    name: 'sigo_db_queries_per_request',
    help: 'Queries executadas por requisição',
    labelNames: ['route'] as const,
    buckets: [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000],
    registers: [this.registry],
  });

  readonly dbTimePerRequest = new Histogram({
    name: 'sigo_db_time_per_request_seconds',
    help: 'Soma do tempo das queries de cada requisição',
    labelNames: ['route'] as const,
    buckets: [0.005, 0.025, 0.1, 0.25, 0.5, 1, 1.5, 2, 3, 5, 10],
    registers: [this.registry],
  });

  readonly dbPoolAcquire = new Histogram({
    name: 'sigo_db_pool_acquire_seconds',
    help: 'Espera por uma conexão do pool',
    buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 5, 10],
    registers: [this.registry],
  });

  readonly dbPing = new Histogram({
    name: 'sigo_db_ping_seconds',
    help: 'Latência de um SELECT 1 entre API e banco',
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 3],
    registers: [this.registry],
  });

  readonly dbPingFailures = new Counter({
    name: 'sigo_db_ping_failures_total',
    help: 'Sondas ao banco que falharam',
    registers: [this.registry],
  });

  // ── Usuários ativos ──────────────────────────────────────────────────
  private readonly lastSeen = new Map<number, number>();

  readonly activeUsers = new Gauge({
    name: 'sigo_active_users',
    help: 'Usuários com requisição nos últimos 15 minutos',
    registers: [this.registry],
    collect: () => {
      const limit = Date.now() - 15 * 60_000;
      this.lastSeen.forEach((seenAt, id) => {
        if (seenAt < limit) this.lastSeen.delete(id);
      });
      this.activeUsers.set(this.lastSeen.size);
    },
  });

  // ── Jobs em segundo plano (CAPEX, schedulers...) ─────────────────────
  readonly jobRunning = new Gauge({
    name: 'sigo_job_running',
    help: '1 enquanto o job está em execução',
    labelNames: ['job'] as const,
    registers: [this.registry],
  });

  readonly jobRuns = new Counter({
    name: 'sigo_job_runs_total',
    help: 'Execuções de jobs por resultado',
    labelNames: ['job', 'result'] as const,
    registers: [this.registry],
  });

  readonly jobDuration = new Histogram({
    name: 'sigo_job_duration_seconds',
    help: 'Duração dos jobs',
    labelNames: ['job'] as const,
    buckets: [1, 5, 15, 30, 60, 120, 300, 600, 1800, 3600],
    registers: [this.registry],
  });

  readonly jobLastSuccess = new Gauge({
    name: 'sigo_job_last_success_timestamp_seconds',
    help: 'Horário (epoch) do último sucesso do job',
    labelNames: ['job'] as const,
    registers: [this.registry],
  });

  // ── Event loop (0 a 1): quanto do tempo o Node ficou ocupado ─────────
  private lastElu = performance.eventLoopUtilization();

  readonly eventLoopUtilization = new Gauge({
    name: 'sigo_event_loop_utilization_ratio',
    help: 'Utilização do event loop desde a última coleta (1 = saturado)',
    registers: [this.registry],
    collect: () => {
      const current = performance.eventLoopUtilization();
      const diff = performance.eventLoopUtilization(current, this.lastElu);
      this.lastElu = current;
      this.eventLoopUtilization.set(
        Number.isFinite(diff.utilization) ? diff.utilization : 0,
      );
    },
  });

  constructor() {
    this.registry.setDefaultLabels({ app: 'sigo-api' });
    collectDefaultMetrics({ register: this.registry });
  }

  bindDbPool(provider: () => DbPoolStats): void {
    this.poolStatsProvider = provider;
  }

  markUserActive(userId: number): void {
    this.lastSeen.set(userId, Date.now());
  }

  observeQuery(durationMs: number): void {
    this.dbQueryDuration.observe(durationMs / 1000);
    const slowMs = Number(process.env.DB_SLOW_QUERY_MS ?? 1000);
    if (durationMs >= slowMs) this.dbSlowQueries.inc();
  }

  /** Envolve um job para registrar execução, resultado e duração. */
  async trackJob<T>(job: string, fn: () => Promise<T>): Promise<T> {
    const end = this.jobDuration.startTimer({ job });
    this.jobRunning.set({ job }, 1);
    try {
      const result = await fn();
      this.jobRuns.inc({ job, result: 'success' });
      this.jobLastSuccess.set({ job }, Date.now() / 1000);
      return result;
    } catch (error) {
      this.jobRuns.inc({ job, result: 'error' });
      throw error;
    } finally {
      end();
      this.jobRunning.set({ job }, 0);
    }
  }
}
