import { Reflector } from '@nestjs/core';
import { ThrottlerGuard } from '@nestjs/throttler';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SigoThrottlerGuard } from 'src/core/guards/sigoThrottler.guard'; // ← ajuste

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const CLIENT_IP = '10.0.0.15';
const VALID_TOKEN = 'valid.jwt.token';

const jwtService = { verifyAsync: vi.fn() };

let guard: SigoThrottlerGuard;

const track = (req: Record<string, unknown>): Promise<string> =>
  guard['getTracker'](req);

const request = (overrides: Record<string, unknown> = {}) => ({
  ip: CLIENT_IP,
  originalUrl: '/obras',
  url: '/obras',
  headers: {},
  body: {},
  ...overrides,
});

const withBearer = (token = VALID_TOKEN) => ({
  authorization: `Bearer ${token}`,
});

beforeEach(() => {
  jwtService.verifyAsync.mockReset();
  guard = new SigoThrottlerGuard(
    [] as never, // throttler options
    {} as never, // throttler storage
    new Reflector(),
    jwtService as never,
  );
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('SigoThrottlerGuard', () => {
  it('extends the default ThrottlerGuard', () => {
    expect(guard).toBeInstanceOf(ThrottlerGuard);
  });

  describe('login route', () => {
    it('tracks login attempts by IP and lower-cased username', async () => {
      const req = request({
        originalUrl: '/auth/login',
        body: { user: 'JoAo.Silva' },
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:joao.silva`);
    });

    it('matches the login route behind a global prefix', async () => {
      const req = request({
        originalUrl: '/api/auth/login',
        body: { user: 'maria' },
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:maria`);
    });

    it('ignores the query string when matching the login route', async () => {
      const req = request({
        originalUrl: '/auth/login?redirect=/obras',
        body: { user: 'ana' },
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:ana`);
    });

    it('falls back to req.url when originalUrl is not available', async () => {
      const req = request({
        originalUrl: undefined,
        url: '/auth/login',
        body: { user: 'rui' },
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:rui`);
    });

    it('uses an empty username when the body has no user', async () => {
      const req = request({ originalUrl: '/auth/login', body: {} });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:`);
    });

    it('uses an empty username when the request has no body', async () => {
      const req = request({ originalUrl: '/auth/login', body: undefined });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:`);
    });

    it('stringifies non-string usernames', async () => {
      const req = request({
        originalUrl: '/auth/login',
        body: { user: 12345 },
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:12345`);
    });

    it('does not verify the JWT on the login route even when a token is sent', async () => {
      const req = request({
        originalUrl: '/auth/login',
        body: { user: 'ana' },
        headers: withBearer(),
      });

      await expect(track(req)).resolves.toBe(`login:${CLIENT_IP}:ana`);
      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it('does not treat similar routes as the login route', async () => {
      const req = request({
        originalUrl: '/auth/login/history',
        body: { user: 'ana' },
      });

      await expect(track(req)).resolves.toBe(CLIENT_IP);
    });
  });

  describe('authenticated requests', () => {
    it('tracks requests by user id when the JWT is valid', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 42 });

      await expect(track(request({ headers: withBearer() }))).resolves.toBe(
        'user:42',
      );
      expect(jwtService.verifyAsync).toHaveBeenCalledWith(VALID_TOKEN);
    });

    it('accepts a user id equal to zero', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 0 });

      await expect(track(request({ headers: withBearer() }))).resolves.toBe(
        'user:0',
      );
    });

    it('gives different users independent trackers behind the same IP', async () => {
      jwtService.verifyAsync
        .mockResolvedValueOnce({ sub: 1 })
        .mockResolvedValueOnce({ sub: 2 });

      const first = await track(request({ headers: withBearer('token-1') }));
      const second = await track(request({ headers: withBearer('token-2') }));

      expect(first).toBe('user:1');
      expect(second).toBe('user:2');
    });

    it('falls back to the IP when the token has no subject', async () => {
      jwtService.verifyAsync.mockResolvedValue({});

      await expect(track(request({ headers: withBearer() }))).resolves.toBe(
        CLIENT_IP,
      );
    });

    it('falls back to the IP when the token payload is null', async () => {
      jwtService.verifyAsync.mockResolvedValue(null);

      await expect(track(request({ headers: withBearer() }))).resolves.toBe(
        CLIENT_IP,
      );
    });

    it('falls back to the IP without throwing when the token is invalid or expired', async () => {
      jwtService.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(track(request({ headers: withBearer() }))).resolves.toBe(
        CLIENT_IP,
      );
    });
  });

  describe('anonymous requests', () => {
    it('tracks by IP when there is no authorization header', async () => {
      await expect(track(request())).resolves.toBe(CLIENT_IP);
      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it('tracks by IP when the request has no headers object', async () => {
      await expect(track(request({ headers: undefined }))).resolves.toBe(
        CLIENT_IP,
      );
      expect(jwtService.verifyAsync).not.toHaveBeenCalled();
    });

    it.each([
      ['a non-bearer scheme', 'Basic dXNlcjpwYXNz'],
      ['a lower-case bearer prefix', `bearer ${VALID_TOKEN}`],
      ['an empty header', ''],
    ])(
      'tracks by IP when the header uses %s',
      async (_label, authorization) => {
        await expect(
          track(request({ headers: { authorization } })),
        ).resolves.toBe(CLIENT_IP);
        expect(jwtService.verifyAsync).not.toHaveBeenCalled();
      },
    );

    it('tracks by IP when neither originalUrl nor url are present', async () => {
      const req = request({ originalUrl: undefined, url: undefined });

      await expect(track(req)).resolves.toBe(CLIENT_IP);
    });
  });
});
