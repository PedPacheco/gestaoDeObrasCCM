import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from 'src/infra/generated/prisma/client';
import { instrumentPool } from '../observability/instrumentPool';

const logger = new Logger('PrismaPool');

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Pool explícito (em vez de deixar o adapter criar um com os padrões do `pg`).
 * Padrões do `pg`: max=10 e connectionTimeoutMillis=0 (espera para sempre por
 * uma conexão livre). Sob carga, as requisições ficavam penduradas sem erro.
 *
 * Variáveis (.env) — todas opcionais:
 *  DB_POOL_MAX                 (20)     conexões simultâneas por processo
 *  DB_POOL_IDLE_MS             (30000)  fecha conexão ociosa
 *  DB_POOL_ACQUIRE_TIMEOUT_MS  (10000)  máximo esperando conexão livre
 *  DB_STATEMENT_TIMEOUT_MS     (120000) o PostgreSQL cancela query mais longa
 *  DB_KEEPALIVE_DELAY_MS       (10000)  primeiro keepalive TCP numa conexão parada
 *  DB_TX_MAX_WAIT_MS           (10000)  espera para iniciar $transaction
 *  DB_TX_TIMEOUT_MS            (30000)  duração máxima de $transaction
 *  DB_SLOW_QUERY_MS            (1000)   limite para logar query lenta
 */
function createPool(connectionString: string): Pool {
  const pool = new Pool({
    connectionString,
    max: num(process.env.DB_POOL_MAX, 20),
    idleTimeoutMillis: num(process.env.DB_POOL_IDLE_MS, 30_000),
    connectionTimeoutMillis: num(
      process.env.DB_POOL_ACQUIRE_TIMEOUT_MS,
      10_000,
    ),
    statement_timeout: num(process.env.DB_STATEMENT_TIMEOUT_MS, 120_000),
    idle_in_transaction_session_timeout: 60_000,
    keepAlive: true,
    // Sem isto, o SO só envia o primeiro keepalive após ~2h; firewalls/VPNs
    // cortam a conexão bem antes.
    keepAliveInitialDelayMillis: num(process.env.DB_KEEPALIVE_DELAY_MS, 10_000),
    application_name: 'sigo-api',
  });

  // Conexões OCIOSAS: sem este listener, uma conexão derrubada (rede,
  // reinício do banco) emite 'error' sem tratamento e derruba o processo Node.
  pool.on('error', (error) =>
    logger.error(`Erro em conexão ociosa do pool: ${error.message}`),
  );

  // Conexões EM USO: o pool remove o seu listener enquanto a conexão está
  // emprestada (ex.: dentro de uma $transaction). Este listener fica
  // registado durante toda a vida da conexão e evita o uncaughtException.
  // A conexão com erro é descartada pelo pool quando for devolvida.
  pool.on('connect', (client) => {
    client.on('error', (error) =>
      logger.error(`Erro em conexão em uso: ${error.message}`),
    );
  });

  return pool;
}

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private readonly pool: Pool;
  private queryObserver?: (durationMs: number) => void;
  private acquireObserver?: (seconds: number) => void;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL não está definida');
    }

    const schema =
      new URL(connectionString).searchParams.get('schema') ?? 'public';

    // o observer é ligado depois, pelo ObservabilityModule
    const pool = instrumentPool(createPool(connectionString), (seconds) =>
      this.acquireObserver?.(seconds),
    );

    super({
      adapter: new PrismaPg(pool, {
        schema,
        disposeExternalPool: false, // o pool é encerrado em onModuleDestroy
        onPoolError: (error) =>
          logger.error(`Erro no pool do adapter: ${error.message}`),
      }),
      transactionOptions: {
        maxWait: num(process.env.DB_TX_MAX_WAIT_MS, 10_000),
        timeout: num(process.env.DB_TX_TIMEOUT_MS, 30_000),
      },
      log: [
        { emit: 'event', level: 'query' },
        { emit: 'stdout', level: 'warn' },
        { emit: 'stdout', level: 'error' },
      ],
    } as ConstructorParameters<typeof PrismaClient>[0]);

    this.pool = pool;
    this.subscribeToQueries();
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Prisma connected successfully');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
    this.logger.log('Prisma disconnected successfully');
  }

  /** Estado do pool, usado pelas métricas e pelo /health/ready. */
  getPoolStats() {
    return {
      total: this.pool.totalCount,
      idle: this.pool.idleCount,
      waiting: this.pool.waitingCount,
      max: this.pool.options.max ?? 10,
    };
  }

  setPoolAcquireObserver(observer: (seconds: number) => void): void {
    this.acquireObserver = observer;
  }

  /** Ida e volta ao banco em segundos, sem contar a espera do pool. */
  async pingDatabase(): Promise<number> {
    const client = await this.pool.connect();
    try {
      const start = process.hrtime.bigint();
      await client.query('SELECT 1');
      return Number(process.hrtime.bigint() - start) / 1e9;
    } finally {
      client.release();
    }
  }

  setQueryObserver(observer: (durationMs: number) => void): void {
    this.queryObserver = observer;
  }

  private subscribeToQueries(): void {
    const slowMs = num(process.env.DB_SLOW_QUERY_MS, 1000);
    const client = this as unknown as {
      $on?: (
        event: 'query',
        callback: (event: { query: string; duration: number }) => void,
      ) => void;
    };

    // Métricas de query são complementares: se esta versão do Prisma não expuser
    // o evento, a aplicação sobe normalmente, só sem esse dado.
    if (typeof client.$on !== 'function') {
      this.logger.warn(
        'Prisma sem suporte a $on("query"): métricas de query desativadas',
      );
      return;
    }

    try {
      client.$on('query', (event) => {
        this.queryObserver?.(event.duration);
        if (event.duration >= slowMs) {
          // Só o SQL (sem parâmetros): evita registrar dados de negócio nos logs.
          this.logger.warn(
            JSON.stringify({
              type: 'slow_query',
              durationMs: event.duration,
              query: event.query.slice(0, 500),
            }),
          );
        }
      });
    } catch (error) {
      this.logger.warn(
        `Não foi possível assinar eventos de query: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
