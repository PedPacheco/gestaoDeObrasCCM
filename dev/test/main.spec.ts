const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  listen: vi.fn(),
  enableShutdownHooks: vi.fn(),
  use: vi.fn(),
  useBodyParser: vi.fn(),
  enableCors: vi.fn(),
  useWebSocketAdapter: vi.fn(),
  get: vi.fn(),
  getHttpServer: vi.fn(),
  loggerError: vi.fn(),
  loggerLog: vi.fn(),
  observability: vi.fn(),
  metrics: vi.fn(),
}));

vi.mock('@nestjs/core', () => ({
  NestFactory: { create: mocks.create },
}));

vi.mock('@nestjs/common', () => ({
  Logger: class {
    error = mocks.loggerError;
    log = mocks.loggerLog;
  },
}));

vi.mock('src/app.module', () => ({
  AppModule: class AppModule {},
}));

vi.mock('helmet', () => ({
  default: vi.fn(() => 'helmet-middleware'),
}));

vi.mock('compression', () => ({
  default: vi.fn(() => 'compression-middleware'),
}));

vi.mock('src/core/adapters/socketIo.adapter', () => ({
  SocketIoAdapter: class SocketIoAdapter {},
}));

vi.mock('src/core/config/cors.config', () => ({
  getAllowedOrigins: vi.fn(() => ['https://app.example.com']),
}));

vi.mock('src/infra/observability/httpObservability.middleware', () => ({
  httpObservability: mocks.observability,
}));

vi.mock('src/infra/observability/metrics.service', () => ({
  MetricsService: class MetricsService {},
}));

describe('main bootstrap', () => {
  let processOnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.resetModules();

    processOnSpy = vi.spyOn(process, 'on').mockImplementation(() => process);

    const app = {
      enableShutdownHooks: mocks.enableShutdownHooks,
      use: mocks.use,
      useBodyParser: mocks.useBodyParser,
      enableCors: mocks.enableCors,
      useWebSocketAdapter: mocks.useWebSocketAdapter,
      listen: mocks.listen,
      get: mocks.get,
      getHttpServer: mocks.getHttpServer,
    };

    mocks.create.mockResolvedValue(app);
    mocks.listen.mockResolvedValue(undefined);
    mocks.get.mockReturnValue(mocks.metrics());
    mocks.getHttpServer.mockReturnValue({
      keepAliveTimeout: 0,
      headersTimeout: 0,
    });
    mocks.observability.mockReturnValue('observability-middleware');
  });

  afterEach(() => {
    processOnSpy.mockRestore();
  });

  it('configures and starts the Nest application', async () => {
    process.env.PORT = '3001';

    await import('../src/main.js');

    await vi.waitFor(() => {
      expect(mocks.create).toHaveBeenCalledWith(expect.any(Function), {
        bufferLogs: true,
      });
    });
    expect(mocks.enableShutdownHooks).toHaveBeenCalled();
    expect(mocks.use).toHaveBeenCalledWith('observability-middleware');
    expect(mocks.use).toHaveBeenCalledWith('helmet-middleware');
    expect(mocks.use).toHaveBeenCalledWith('compression-middleware');
    expect(mocks.useBodyParser).toHaveBeenCalledWith('json', { limit: '5mb' });
    expect(mocks.useBodyParser).toHaveBeenCalledWith('urlencoded', {
      limit: '5mb',
      extended: true,
    });
    expect(mocks.enableCors).toHaveBeenCalledWith({
      origin: ['https://app.example.com'],
      credentials: true,
    });
    expect(mocks.useWebSocketAdapter).toHaveBeenCalledWith(expect.any(Object));
    expect(mocks.listen).toHaveBeenCalledWith('3001', '0.0.0.0');
    expect(mocks.loggerLog).toHaveBeenCalledWith('API ouvindo na porta 3001');

    const server = mocks.getHttpServer.mock.results[0]?.value;
    expect(server.keepAliveTimeout).toBe(65_000);
    expect(server.headersTimeout).toBe(66_000);
  });

  it('registers handlers for unhandled rejections and uncaught exceptions', async () => {
    await import('../src/main.js');

    await vi.waitFor(() => {
      expect(processOnSpy).toHaveBeenCalledWith(
        'unhandledRejection',
        expect.any(Function),
      );
      expect(processOnSpy).toHaveBeenCalledWith(
        'uncaughtException',
        expect.any(Function),
      );
    });

    const unhandled = processOnSpy.mock.calls.find(
      ([event]) => event === 'unhandledRejection',
    )?.[1] as (reason: unknown) => void;
    unhandled(new Error('database failure'));
    unhandled('plain failure');
    expect(mocks.loggerError).toHaveBeenCalledWith(
      expect.stringContaining('database failure'),
    );
    expect(mocks.loggerError).toHaveBeenCalledWith(
      expect.stringContaining('plain failure'),
    );

    vi.useFakeTimers();
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation((() => undefined) as never);
    const uncaught = processOnSpy.mock.calls.find(
      ([event]) => event === 'uncaughtException',
    )?.[1] as (error: Error) => void;
    uncaught(new Error('fatal'));
    const errorWithoutStack = new Error('fallback message');
    errorWithoutStack.stack = undefined;
    unhandled(errorWithoutStack);
    uncaught(errorWithoutStack);

    expect(mocks.loggerError).toHaveBeenCalledWith(
      expect.stringContaining('fatal'),
    );
    expect(mocks.loggerError).toHaveBeenCalledWith(
      'unhandledRejection: fallback message',
    );
    expect(mocks.loggerError).toHaveBeenCalledWith(
      'uncaughtException: fallback message',
    );
    vi.runAllTimers();
    expect(exitSpy).toHaveBeenCalledWith(1);

    exitSpy.mockRestore();
    vi.useRealTimers();
  });
});
