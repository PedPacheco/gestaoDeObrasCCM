import { Logger } from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import { WsException } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';

import type { CapexProgressPayload } from 'src/application/types';
import {
  extractTokenFromSocket,
  isPayloadExpired,
} from 'src/core/guards/wsAuth.util';
import { TipoUsuario } from 'src/domain/entities/user.entity';
import {
  CapexGateway,
  getUserId,
} from 'src/interface/gateway/capex/capex.gateway';
import type { JwtPayload } from 'src/interface/types';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
vi.mock('src/core/guards/wsAuth.util', () => ({
  extractTokenFromSocket: vi.fn(),
  isPayloadExpired: vi.fn(),
}));

const extractTokenMock = vi.mocked(extractTokenFromSocket);
const isPayloadExpiredMock = vi.mocked(isPayloadExpired);

// ---------------------------------------------------------------------------
// Constants (mirror the gateway values)
// ---------------------------------------------------------------------------
const FINISHED_TTL_MS = 10 * 60_000;
const IDLE_TTL_MS = 2 * 60 * 60_000;

const OWNER_ID = 1;
const JOB_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301'; // UUID v4
const OTHER_JOB_ID = '9b2d8f3a-1c4e-4a6b-8d2f-5e7a9c1b3d4f'; // UUID v4
const UUID_V1 = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
type ClientMock = {
  id: string;
  data: { user?: unknown };
  join: Mock;
  emit: Mock;
};

type ServerMock = { use: Mock; to: Mock };

type GatewayInternals = {
  server: ServerMock;
  jobCache: Map<
    string,
    { ownerId: string; finished: boolean; lastState?: unknown }
  >;
  scheduleCleanup(jobId: string, ms: number): void;
};

const makeUser = (overrides: Partial<JwtPayload> = {}): JwtPayload => ({
  sub: OWNER_ID,
  username: 'john',
  userType: TipoUsuario.INTERNO,
  isAdmin: false,
  editPermission: false,
  partnerId: 1,
  areaId: 8,
  ...overrides,
});

const makeClient = (options: { user?: unknown } = {}): ClientMock => ({
  id: 'socket-1',
  data: { user: 'user' in options ? options.user : makeUser() },
  join: vi.fn(),
  emit: vi.fn(),
});

/** Adjust the phase names to the ones used by CapexProgressPayload */
const progress = (phase: string, percentage: number): CapexProgressPayload =>
  ({
    phase,
    percentage,
    message: `${phase} ${percentage}%`,
  }) as unknown as CapexProgressPayload;

const expectWsError = (fn: () => unknown, message: string) => {
  expect(fn).toThrow(WsException);
  expect(fn).toThrow(message);
};

describe('CapexGateway', () => {
  let gateway: CapexGateway;
  let jwtService: { verifyAsync: Mock };
  let server: ServerMock;
  let roomEmit: Mock;
  let debugSpy: ReturnType<typeof vi.spyOn>;

  const internals = () => gateway as unknown as GatewayInternals;

  const join = (jobId: unknown, client: ClientMock) =>
    gateway.handleJoin(jobId, client as unknown as Socket);

  const hasJob = (jobId: string) => internals().jobCache.has(jobId);

  beforeEach(() => {
    vi.useFakeTimers();

    jwtService = { verifyAsync: vi.fn() };
    roomEmit = vi.fn();
    server = { use: vi.fn(), to: vi.fn(() => ({ emit: roomEmit })) };

    gateway = new CapexGateway(jwtService as unknown as JwtService);
    internals().server = server;

    isPayloadExpiredMock.mockReturnValue(false);
    debugSpy = vi
      .spyOn(Logger.prototype, 'debug')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    gateway.onModuleDestroy();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  // -------------------------------------------------------------------------
  // getUserId
  // -------------------------------------------------------------------------
  describe('getUserId', () => {
    const asPayload = (value: unknown) => value as JwtPayload;

    it.each([
      ['a positive integer sub', 42, '42'],
      ['sub 0 (falsy but a valid integer)', 0, '0'],
    ])(
      'should return the identifier as a string for %s',
      (_, sub, expected) => {
        expect(getUserId(asPayload({ sub }))).toBe(expected);
      },
    );

    it.each([
      ['an undefined user', undefined],
      ['a null user', null],
      ['a payload without sub', {}],
      ['a string sub', { sub: 'abc' }],
      ['a numeric string sub', { sub: '42' }],
      ['a decimal sub', { sub: 1.5 }],
      ['a NaN sub', { sub: Number.NaN }],
      ['a legacy payload with id but no sub', { id: 1 }],
    ])('should throw for %s', (_, user) => {
      expect(() => getUserId(asPayload(user))).toThrow(
        'JWT sem identificador de usuário',
      );
    });
  });

  // -------------------------------------------------------------------------
  // afterInit (connection authentication)
  // -------------------------------------------------------------------------
  describe('afterInit', () => {
    const runMiddleware = async () => {
      gateway.afterInit(server as unknown as Namespace);
      const [middleware] = server.use.mock.calls[0];
      const socket = { data: {} as { user?: unknown } };
      const next = vi.fn();

      await middleware(socket, next);

      return { socket, next };
    };

    it('should register an authentication middleware on the namespace', () => {
      gateway.afterInit(server as unknown as Namespace);

      expect(server.use).toHaveBeenCalledTimes(1);
      expect(server.use).toHaveBeenCalledWith(expect.any(Function));
    });

    it('should reject the connection when no token is provided', async () => {
      extractTokenMock.mockReturnValue(undefined as never);

      const { socket, next } = await runMiddleware();

      const [error] = next.mock.calls[0];
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('Não autorizado');
      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
      expect(socket.data.user).toBeUndefined();
    });

    it('should attach the verified payload to the socket and accept the connection', async () => {
      const payload = makeUser();
      extractTokenMock.mockReturnValue('valid-token' as never);
      jwtService.verifyAsync.mockResolvedValue(payload);

      const { socket, next } = await runMiddleware();

      expect(jwtService.verifyAsync).toHaveBeenCalledWith('valid-token');
      expect(socket.data.user).toBe(payload);
      expect(next).toHaveBeenCalledWith();
    });

    it('should reject the connection when the token is invalid or expired', async () => {
      extractTokenMock.mockReturnValue('expired-token' as never);
      jwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      const { socket, next } = await runMiddleware();

      const [error] = next.mock.calls[0];
      expect(error).toBeInstanceOf(Error);
      expect(error.message).toBe('Token inválido ou expirado');
      expect(socket.data.user).toBeUndefined();
    });
  });

  // -------------------------------------------------------------------------
  // Connection lifecycle
  // -------------------------------------------------------------------------
  describe('connection lifecycle', () => {
    it('should log at debug level when a client connects', () => {
      gateway.handleConnection(makeClient() as unknown as Socket);

      expect(debugSpy).toHaveBeenCalledWith('WS conectado: socket-1');
    });

    it('should log at debug level when a client disconnects', () => {
      gateway.handleDisconnect(makeClient() as unknown as Socket);

      expect(debugSpy).toHaveBeenCalledWith('WS desconectado: socket-1');
    });
  });

  // -------------------------------------------------------------------------
  // handleJoin
  // -------------------------------------------------------------------------
  describe('handleJoin', () => {
    beforeEach(() => {
      gateway.createEmitter(JOB_ID, OWNER_ID);
    });

    describe('session validation', () => {
      it('should reject when the socket has no authenticated user', () => {
        expectWsError(
          () => join(JOB_ID, makeClient({ user: undefined })),
          'Sessão expirada',
        );
        expect(isPayloadExpiredMock).not.toHaveBeenCalled();
      });

      it('should reject when the JWT has expired after the connection', () => {
        const user = makeUser();
        const client = makeClient();
        client.data.user = user;
        isPayloadExpiredMock.mockReturnValue(true);

        expectWsError(() => join(JOB_ID, client), 'Sessão expirada');
        expect(isPayloadExpiredMock).toHaveBeenCalledWith(user);
        expect(client.join).not.toHaveBeenCalled();
      });
    });

    describe('jobId validation', () => {
      it.each([
        ['a number', 123],
        ['null', null],
        ['undefined', undefined],
        ['an object', { jobId: JOB_ID }],
        ['an empty string', ''],
        ['a non-UUID string', 'not-a-uuid'],
        ['a UUID that is not v4', UUID_V1],
      ])('should reject %s', (_, jobId) => {
        expectWsError(() => join(jobId, makeClient()), 'jobId inválido');
      });

      it('should reject a valid jobId that is not registered', () => {
        expectWsError(
          () => join(OTHER_JOB_ID, makeClient()),
          'Job não encontrado ou expirado',
        );
      });
    });

    describe('authorization', () => {
      it('should accept the job owner', () => {
        const client = makeClient({ user: makeUser({ sub: OWNER_ID }) });

        expect(join(JOB_ID, client)).toEqual({ joined: JOB_ID });
        expect(client.join).toHaveBeenCalledWith(JOB_ID);
      });

      it('should accept the owner when the job was registered with a string id', () => {
        gateway.createEmitter(OTHER_JOB_ID, String(OWNER_ID));

        expect(join(OTHER_JOB_ID, makeClient())).toEqual({
          joined: OTHER_JOB_ID,
        });
      });

      it('should reject a non-admin user who is not the owner', () => {
        const client = makeClient({ user: makeUser({ sub: 2 }) });

        expectWsError(() => join(JOB_ID, client), 'Sem acesso a este job');
        expect(client.join).not.toHaveBeenCalled();
      });

      it('should accept an admin who is not the owner without reading the user id', () => {
        const admin = makeUser({ sub: undefined as never, isAdmin: true });
        const client = makeClient({ user: admin });

        expect(join(JOB_ID, client)).toEqual({ joined: JOB_ID });
        expect(client.join).toHaveBeenCalledWith(JOB_ID);
      });

      it('should throw when a non-admin payload has no valid sub', () => {
        const client = makeClient({ user: { id: OWNER_ID, isAdmin: false } });

        expect(() => join(JOB_ID, client)).toThrow(
          'JWT sem identificador de usuário',
        );
        expect(client.join).not.toHaveBeenCalled();
      });
    });

    describe('room join and replay', () => {
      it('should join the room, log at debug level and skip replay when there is no previous state', () => {
        const client = makeClient();

        const ack = join(JOB_ID, client);

        expect(client.join).toHaveBeenCalledWith(JOB_ID);
        expect(debugSpy).toHaveBeenCalledWith(
          `Client socket-1 entrou no room ${JOB_ID}`,
        );
        expect(client.emit).not.toHaveBeenCalled();
        expect(ack).toEqual({ joined: JOB_ID });
      });

      it('should immediately replay the last state when it exists', () => {
        gateway.emitProgress(JOB_ID, progress('processing', 40));
        const client = makeClient();

        join(JOB_ID, client);

        expect(client.emit).toHaveBeenCalledWith('capex:progress', {
          jobId: JOB_ID,
          ...progress('processing', 40),
        });
      });

      it('should accept a join after done (within the TTL) and replay the final state', () => {
        gateway.emitProgress(JOB_ID, progress('done', 100));
        vi.advanceTimersByTime(FINISHED_TTL_MS - 1);
        const client = makeClient();

        join(JOB_ID, client);

        expect(client.emit).toHaveBeenCalledWith(
          'capex:progress',
          expect.objectContaining({
            jobId: JOB_ID,
            phase: 'done',
            percentage: 100,
          }),
        );
      });
    });
  });

  // -------------------------------------------------------------------------
  // createEmitter
  // -------------------------------------------------------------------------
  describe('createEmitter', () => {
    it('should register the job with the stringified owner id as unfinished', () => {
      gateway.createEmitter(JOB_ID, OWNER_ID);

      expect(internals().jobCache.get(JOB_ID)).toMatchObject({
        ownerId: '1',
        finished: false,
      });
    });

    it('should return an emitter that broadcasts progress to the job room', () => {
      const emit = gateway.createEmitter(JOB_ID, OWNER_ID);

      emit(progress('processing', 10));

      expect(server.to).toHaveBeenCalledWith(JOB_ID);
      expect(roomEmit).toHaveBeenCalledWith('capex:progress', {
        jobId: JOB_ID,
        ...progress('processing', 10),
      });
    });

    it('should remove an idle job after the idle TTL', () => {
      gateway.createEmitter(JOB_ID, OWNER_ID);

      vi.advanceTimersByTime(IDLE_TTL_MS - 1);
      expect(hasJob(JOB_ID)).toBe(true);

      vi.advanceTimersByTime(1);
      expect(hasJob(JOB_ID)).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // emitProgress
  // -------------------------------------------------------------------------
  describe('emitProgress', () => {
    const lastEmitted = () => roomEmit.mock.calls.at(-1)?.[1];

    beforeEach(() => {
      gateway.createEmitter(JOB_ID, OWNER_ID);
    });

    it('should ignore events for an unknown job', () => {
      gateway.emitProgress(OTHER_JOB_ID, progress('processing', 50));

      expect(server.to).not.toHaveBeenCalled();
    });

    it('should broadcast the event with the jobId to the job room', () => {
      gateway.emitProgress(JOB_ID, progress('processing', 25));

      expect(server.to).toHaveBeenCalledWith(JOB_ID);
      expect(lastEmitted()).toEqual({
        jobId: JOB_ID,
        ...progress('processing', 25),
      });
    });

    it('should never let the percentage regress', () => {
      gateway.emitProgress(JOB_ID, progress('processing', 60));
      gateway.emitProgress(JOB_ID, progress('processing', 30));

      expect(lastEmitted()).toMatchObject({ percentage: 60 });
    });

    it('should cap the percentage at 100', () => {
      gateway.emitProgress(JOB_ID, progress('processing', 150));

      expect(lastEmitted()).toMatchObject({ percentage: 100 });
    });

    it('should keep the last percentage on error and mark the job as finished', () => {
      gateway.emitProgress(JOB_ID, progress('processing', 40));
      gateway.emitProgress(JOB_ID, progress('error', 90));

      expect(lastEmitted()).toMatchObject({ phase: 'error', percentage: 40 });
      expect(internals().jobCache.get(JOB_ID)?.finished).toBe(true);
    });

    it('should use 0% when an error is the first event', () => {
      gateway.emitProgress(JOB_ID, progress('error', 70));

      expect(lastEmitted()).toMatchObject({ phase: 'error', percentage: 0 });
    });

    it('should mark the job as finished on done', () => {
      gateway.emitProgress(JOB_ID, progress('done', 100));

      expect(lastEmitted()).toMatchObject({ phase: 'done', percentage: 100 });
      expect(internals().jobCache.get(JOB_ID)?.finished).toBe(true);
    });

    it.each(['done', 'error'])(
      'should ignore late or duplicated events after %s',
      (terminalPhase) => {
        gateway.emitProgress(JOB_ID, progress(terminalPhase, 100));
        gateway.emitProgress(JOB_ID, progress('processing', 50));

        expect(roomEmit).toHaveBeenCalledTimes(1);
      },
    );

    it('should remove a finished job after the finished TTL', () => {
      gateway.emitProgress(JOB_ID, progress('done', 100));

      vi.advanceTimersByTime(FINISHED_TTL_MS - 1);
      expect(hasJob(JOB_ID)).toBe(true);

      vi.advanceTimersByTime(1);
      expect(hasJob(JOB_ID)).toBe(false);
    });

    it('should restart the idle TTL on every progress event', () => {
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

      vi.advanceTimersByTime(IDLE_TTL_MS - 1_000);
      gateway.emitProgress(JOB_ID, progress('processing', 10));
      vi.advanceTimersByTime(2_000);

      expect(clearTimeoutSpy).toHaveBeenCalled();
      expect(hasJob(JOB_ID)).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // onModuleDestroy
  // -------------------------------------------------------------------------
  describe('onModuleDestroy', () => {
    it('should clear all cleanup timers and empty the cache', () => {
      gateway.createEmitter(JOB_ID, OWNER_ID);
      gateway.createEmitter(OTHER_JOB_ID, OWNER_ID);
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

      gateway.onModuleDestroy();

      expect(clearTimeoutSpy).toHaveBeenCalledTimes(2);
      expect(internals().jobCache.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('should make previously registered jobs unavailable for join', () => {
      gateway.createEmitter(JOB_ID, OWNER_ID);

      gateway.onModuleDestroy();

      expectWsError(
        () => join(JOB_ID, makeClient()),
        'Job não encontrado ou expirado',
      );
    });

    it('should not fail when there are no jobs', () => {
      expect(() => gateway.onModuleDestroy()).not.toThrow();
    });
  });

  // -------------------------------------------------------------------------
  // scheduleCleanup (private edge cases)
  // -------------------------------------------------------------------------
  describe('scheduleCleanup', () => {
    it('should do nothing for an unknown job', () => {
      internals().scheduleCleanup('unknown-job', 1_000);

      expect(vi.getTimerCount()).toBe(0);
    });

    it('should unref the timer so it does not keep the process alive', () => {
      const unref = vi.fn();
      vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => undefined);
      vi.spyOn(globalThis, 'setTimeout').mockReturnValue({ unref } as never);

      gateway.createEmitter(JOB_ID, OWNER_ID);

      expect(unref).toHaveBeenCalledTimes(1);
    });

    it('should not fail when the runtime timer has no unref method', () => {
      vi.spyOn(globalThis, 'clearTimeout').mockImplementation(() => undefined);
      vi.spyOn(globalThis, 'setTimeout').mockReturnValue(1 as never);

      expect(() => gateway.createEmitter(JOB_ID, OWNER_ID)).not.toThrow();
      expect(hasJob(JOB_ID)).toBe(true);
    });
  });
});
