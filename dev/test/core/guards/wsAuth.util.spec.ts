import type { Socket } from 'socket.io';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Ajuste o caminho para a localização real do ficheiro
import {
  extractTokenFromSocket,
  isPayloadExpired,
} from 'src/core/guards/wsAuth.util';

const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.payload.assinatura';

const buildSocket = (handshake?: {
  auth?: Record<string, unknown>;
  headers?: Record<string, unknown>;
}) => ({ handshake }) as unknown as Socket;

describe('socketAuth.utils', () => {
  describe('extractTokenFromSocket', () => {
    describe('auth.token', () => {
      it('should return the token sent in auth.token', () => {
        expect(
          extractTokenFromSocket(buildSocket({ auth: { token: TOKEN } })),
        ).toBe(TOKEN);
      });

      it('should prefer auth.token over the Authorization header', () => {
        const socket = buildSocket({
          auth: { token: TOKEN },
          headers: { authorization: 'Bearer outro-token' },
        });

        expect(extractTokenFromSocket(socket)).toBe(TOKEN);
      });

      it('should also remove the Bearer prefix from auth.token', () => {
        expect(
          extractTokenFromSocket(
            buildSocket({ auth: { token: `Bearer ${TOKEN}` } }),
          ),
        ).toBe(TOKEN);
      });
    });

    describe('header Authorization', () => {
      it('should use the header when auth.token is not sent', () => {
        const socket = buildSocket({
          auth: {},
          headers: { authorization: `Bearer ${TOKEN}` },
        });

        expect(extractTokenFromSocket(socket)).toBe(TOKEN);
      });

      it.each([null, undefined])(
        'should use the header when auth.token is %s',
        (token) => {
          const socket = buildSocket({
            auth: { token },
            headers: { authorization: `Bearer ${TOKEN}` },
          });

          expect(extractTokenFromSocket(socket)).toBe(TOKEN);
        },
      );

      it('should use the header when there is no auth object', () => {
        const socket = buildSocket({
          headers: { authorization: `Bearer ${TOKEN}` },
        });

        expect(extractTokenFromSocket(socket)).toBe(TOKEN);
      });

      it.each([
        ['Bearer', `Bearer ${TOKEN}`],
        ['bearer', `bearer ${TOKEN}`],
        ['BEARER', `BEARER ${TOKEN}`],
        ['several spaces', `Bearer    ${TOKEN}`],
        ['a tab', `Bearer\t${TOKEN}`],
        ['spaces around', `  Bearer ${TOKEN}  `],
        ['no prefix', TOKEN],
      ])('should extract the token with %s', (_, authorization) => {
        // "spaces around": o trim é feito depois do replace, por isso o prefixo
        // só é removido se estiver no início (ver o resultado esperado abaixo)
        const result = extractTokenFromSocket(
          buildSocket({ headers: { authorization } }),
        );

        expect(result).toBe(
          authorization.startsWith(' ') ? `Bearer ${TOKEN}` : TOKEN,
        );
      });
    });

    describe('sem token', () => {
      it.each([
        ['there is no handshake', undefined],
        ['the handshake is empty', {}],
        ['auth and headers are empty', { auth: {}, headers: {} }],
      ])('should return undefined when %s', (_, handshake) => {
        expect(extractTokenFromSocket(buildSocket(handshake))).toBeUndefined();
      });

      it.each(['Bearer ', 'Bearer    ', '   ', ''])(
        'should return undefined when the header is "%s"',
        (authorization) => {
          expect(
            extractTokenFromSocket(buildSocket({ headers: { authorization } })),
          ).toBeUndefined();
        },
      );

      it('should return "Bearer" when the header has no token (comportamento atual)', () => {
        expect(
          extractTokenFromSocket(
            buildSocket({ headers: { authorization: 'Bearer' } }),
          ),
        ).toBe('Bearer');
      });

      it.each([
        ['a number', 123],
        ['an object', { value: TOKEN }],
        ['an array', [TOKEN]],
        ['a boolean', true],
      ])('should return undefined when auth.token is %s', (_, token) => {
        expect(
          extractTokenFromSocket(buildSocket({ auth: { token } })),
        ).toBeUndefined();
      });
    });

    describe('comportamento atual: ver nota 1', () => {
      it('should ignore a valid header when auth.token is an empty string', () => {
        const socket = buildSocket({
          auth: { token: '' },
          headers: { authorization: `Bearer ${TOKEN}` },
        });

        expect(extractTokenFromSocket(socket)).toBeUndefined();
      });

      it('should ignore a valid header when auth.token is not a string', () => {
        const socket = buildSocket({
          auth: { token: 123 },
          headers: { authorization: `Bearer ${TOKEN}` },
        });

        expect(extractTokenFromSocket(socket)).toBeUndefined();
      });
    });

    it('should return other schemes unchanged (comportamento atual: ver nota 3)', () => {
      const socket = buildSocket({
        headers: { authorization: 'Basic dXNlcjpzZW5oYQ==' },
      });

      expect(extractTokenFromSocket(socket)).toBe('Basic dXNlcjpzZW5oYQ==');
    });
  });

  describe('isPayloadExpired', () => {
    // Instante com milissegundos, para testar o arredondamento do exp (em segundos)
    const NOW = new Date('2026-11-30T12:00:00.500Z');
    const NOW_SECONDS = Math.floor(NOW.getTime() / 1000);

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it.each([
      ['in the future', NOW_SECONDS + 3600, false],
      ['1 second in the future', NOW_SECONDS + 1, false],
      ['in the current second', NOW_SECONDS, true],
      ['1 second ago', NOW_SECONDS - 1, true],
      ['long ago', NOW_SECONDS - 86_400, true],
      ['0 (epoch)', 0, true],
    ])('should handle exp %s', (_, exp, expected) => {
      expect(isPayloadExpired({ exp })).toBe(expected);
    });

    it('should become expired when the time passes, on the same payload', () => {
      const payload = { exp: NOW_SECONDS + 60 };
      expect(isPayloadExpired(payload)).toBe(false);

      vi.setSystemTime(new Date((NOW_SECONDS + 60) * 1000));

      expect(isPayloadExpired(payload)).toBe(true);
    });

    it.each([
      ['the payload is undefined', undefined],
      ['the payload has no exp', {}],
      ['exp is a string', { exp: String(NOW_SECONDS - 1) }],
      ['exp is null', { exp: null }],
      ['exp is NaN', { exp: NaN }],
    ])(
      'should return false when %s (comportamento atual: ver nota 2)',
      (_, payload) => {
        expect(isPayloadExpired(payload as { exp?: number } | undefined)).toBe(
          false,
        );
      },
    );

    it('should not mutate the payload', () => {
      const payload = { exp: NOW_SECONDS - 1 };

      isPayloadExpired(payload);

      expect(payload).toEqual({ exp: NOW_SECONDS - 1 });
    });
  });
});
