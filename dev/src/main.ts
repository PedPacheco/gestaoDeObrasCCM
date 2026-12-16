import helmet from 'helmet';

import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from './app.module';

import { Logger } from '@nestjs/common';
import compression from 'compression';
import { SocketIoAdapter } from './core/adapters/socketIo.adapter';
import { getAllowedOrigins } from './core/config/cors.config';
import { httpObservability } from './infra/observability/httpObservability.middleware';
import { MetricsService } from './infra/observability/metrics.service';

const logger = new Logger('Bootstrap');

// Erros que escapam de qualquer try/catch: registra e, no caso de exceção
// não tratada, encerra para o Windows reiniciar o serviço (estado incerto).
process.on('unhandledRejection', (reason) => {
  logger.error(
    `unhandledRejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
  );
});
process.on('uncaughtException', (error) => {
  logger.error(`uncaughtException: ${error.stack ?? error.message}`);
  setTimeout(() => process.exit(1), 500).unref();
});

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });

  // Executa onModuleDestroy (fecha o pool, limpa timers do gateway) quando o
  // serviço recebe sinal de parada.
  app.enableShutdownHooks();

  // Primeiro da fila: enxerga todas as respostas, inclusive 401/404/429.
  app.use(httpObservability(app.get(MetricsService)));

  app.use(helmet());
  app.use(compression({ threshold: 1024 }));

  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', { limit: '5mb', extended: true });

  // Mesma lista de origens para HTTP e WebSocket (CORS_ORIGINS).
  app.enableCors({
    origin: getAllowedOrigins(),
    credentials: true,
  });
  app.useWebSocketAdapter(new SocketIoAdapter(app));

  await app.listen(process.env.PORT, '0.0.0.0');

  // O padrão do Node (5 s) é menor que o tempo que o cliente HTTP mantém a
  // conexão aberta: gera "socket hang up"/ECONNRESET esporádicos entre o Next e a API.
  const server = app.getHttpServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;

  logger.log(`API ouvindo na porta ${process.env.PORT}`);
}
bootstrap();
