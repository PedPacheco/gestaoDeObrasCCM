import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

// vi.hoisted: o mock tem de existir antes de o vi.mock (que sobe para o topo) correr
const { compareMock } = vi.hoisted(() => ({ compareMock: vi.fn() }));

vi.mock('bcrypt', () => ({
  compare: compareMock,
  default: { compare: compareMock }, // cobre também o import por omissão
}));

vi.mock('src/application/usecases/users.service', () => ({
  UsersService: class {},
}));

import type { JwtService } from '@nestjs/jwt';
// Ajuste os caminhos para a localização real dos ficheiros
import type { RegisterUserInput } from 'src/application/types';
import { AuthService } from 'src/application/usecases/auth.service';
import type { UsersService } from 'src/application/usecases/users.service';
import type { UserRecord } from 'src/domain/types';

const CREDENTIALS = { username: 'joao.silva', password: 'senha-correta' };
const ACCESS_TOKEN = 'jwt.token.assinado';

const buildUser = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  username: 'joao.silva',
  password: 'hashed-password',
  regionalId: 5,
  name: 'João Silva',
  email: 'joao.silva@edp.com',
  isAdmin: false,
  editPermission: true,
  partnerId: 10,
  areaId: 8,
  userType: 'INTERNO',
  assertCanAuthenticate: vi.fn(),
  ...overrides,
});

describe('AuthService', () => {
  let service: AuthService;
  let usersService: { findUser: Mock; registerAccess: Mock; createUser: Mock };
  let jwtService: { signAsync: Mock };
  let user: ReturnType<typeof buildUser>;

  beforeEach(() => {
    vi.clearAllMocks();

    user = buildUser();
    usersService = {
      findUser: vi.fn().mockResolvedValue(user),
      registerAccess: vi.fn().mockResolvedValue(undefined),
      createUser: vi.fn(),
    };
    jwtService = { signAsync: vi.fn().mockResolvedValue(ACCESS_TOKEN) };
    compareMock.mockResolvedValue(true);

    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService as unknown as JwtService,
    );
  });

  describe('login', () => {
    describe('sucesso', () => {
      it('should look up the user by username', async () => {
        await service.login(CREDENTIALS);

        expect(usersService.findUser).toHaveBeenCalledWith('joao.silva');
      });

      it('should compare the password with the stored hash', async () => {
        await service.login(CREDENTIALS);

        expect(compareMock).toHaveBeenCalledWith(
          'senha-correta',
          'hashed-password',
        );
      });

      it('should register the access of the user', async () => {
        await service.login(CREDENTIALS);

        expect(usersService.registerAccess).toHaveBeenCalledWith(1);
      });

      it('should sign the token with the expected payload (without the password)', async () => {
        await service.login(CREDENTIALS);

        expect(jwtService.signAsync).toHaveBeenCalledTimes(1);
        expect(jwtService.signAsync).toHaveBeenCalledWith({
          sub: 1,
          username: 'joao.silva',
          userType: 'INTERNO',
          isAdmin: false,
          editPermission: true,
          partnerId: 10,
          areaId: 8,
        });
      });

      it('should return the user data with the access token and without the password', async () => {
        const result = await service.login(CREDENTIALS);

        expect(result).toStrictEqual({
          id: 1,
          username: 'joao.silva',
          regionalId: 5,
          name: 'João Silva',
          email: 'joao.silva@edp.com',
          accessToken: ACCESS_TOKEN,
          isAdmin: false,
          editPermission: true,
          partnerId: 10,
          areaId: 8,
          userType: 'INTERNO',
        });
        expect(result).not.toHaveProperty('password');
      });

      it('should run the steps in order: password → status → access → token', async () => {
        await service.login(CREDENTIALS);

        const order = [
          compareMock.mock.invocationCallOrder[0],
          user.assertCanAuthenticate.mock.invocationCallOrder[0],
          usersService.registerAccess.mock.invocationCallOrder[0],
          jwtService.signAsync.mock.invocationCallOrder[0],
        ];
        expect(order).toEqual([...order].sort((a, b) => a - b));
      });

      it('should keep null optional fields (e.g. user without partner)', async () => {
        usersService.findUser.mockResolvedValue(
          buildUser({ partnerId: null, regionalId: null }),
        );

        const result = await service.login(CREDENTIALS);

        expect(result.partnerId).toBeNull();
        expect(result.regionalId).toBeNull();
        expect(jwtService.signAsync).toHaveBeenCalledWith(
          expect.objectContaining({ partnerId: null }),
        );
      });
    });

    describe('credenciais inválidas', () => {
      it.each([null, undefined])(
        'should throw Unauthorized when the user is %s',
        async (value) => {
          usersService.findUser.mockResolvedValue(value);

          await expect(service.login(CREDENTIALS)).rejects.toThrow(
            new UnauthorizedException('Credenciais inválidas'),
          );
          expect(compareMock).not.toHaveBeenCalled();
        },
      );

      it('should throw Unauthorized when the password is wrong', async () => {
        compareMock.mockResolvedValue(false);

        await expect(service.login(CREDENTIALS)).rejects.toThrow(
          new UnauthorizedException('Credenciais inválidas'),
        );
      });

      it('should use the same error for unknown user and wrong password', async () => {
        usersService.findUser.mockResolvedValueOnce(null);
        const unknownUser = await service.login(CREDENTIALS).catch((e) => e);

        compareMock.mockResolvedValueOnce(false);
        const wrongPassword = await service.login(CREDENTIALS).catch((e) => e);

        expect(unknownUser).toBeInstanceOf(UnauthorizedException);
        expect(wrongPassword).toBeInstanceOf(UnauthorizedException);
        expect(unknownUser.getResponse()).toEqual(wrongPassword.getResponse());
      });

      it('should not check the account status, register access or sign a token', async () => {
        compareMock.mockResolvedValue(false);

        await expect(service.login(CREDENTIALS)).rejects.toThrow(
          UnauthorizedException,
        );

        expect(user.assertCanAuthenticate).not.toHaveBeenCalled();
        expect(usersService.registerAccess).not.toHaveBeenCalled();
        expect(jwtService.signAsync).not.toHaveBeenCalled();
      });

      it('should not reveal that an inactive account exists when the password is wrong', async () => {
        user.assertCanAuthenticate.mockImplementation(() => {
          throw new ForbiddenException('Utilizador inativo');
        });
        compareMock.mockResolvedValue(false);

        await expect(service.login(CREDENTIALS)).rejects.toThrow(
          UnauthorizedException,
        );
      });
    });

    describe('conta sem permissão para autenticar', () => {
      beforeEach(() => {
        user.assertCanAuthenticate.mockImplementation(() => {
          throw new ForbiddenException('Utilizador inativo');
        });
      });

      it('should propagate the error of assertCanAuthenticate', async () => {
        await expect(service.login(CREDENTIALS)).rejects.toThrow(
          new ForbiddenException('Utilizador inativo'),
        );
      });

      it('should not register access nor sign a token', async () => {
        await expect(service.login(CREDENTIALS)).rejects.toThrow();

        expect(usersService.registerAccess).not.toHaveBeenCalled();
        expect(jwtService.signAsync).not.toHaveBeenCalled();
      });
    });

    describe('falhas das dependências', () => {
      it('should propagate errors from findUser', async () => {
        usersService.findUser.mockRejectedValue(new Error('DB error'));

        await expect(service.login(CREDENTIALS)).rejects.toThrow('DB error');
      });

      it('should not sign a token when registerAccess fails', async () => {
        usersService.registerAccess.mockRejectedValue(new Error('DB error'));

        await expect(service.login(CREDENTIALS)).rejects.toThrow('DB error');
        expect(jwtService.signAsync).not.toHaveBeenCalled();
      });

      it('should propagate errors from signAsync', async () => {
        jwtService.signAsync.mockRejectedValue(
          new Error('secretOrPrivateKey must have a value'),
        );

        await expect(service.login(CREDENTIALS)).rejects.toThrow(
          'secretOrPrivateKey must have a value',
        );
      });
    });
  });

  describe('register', () => {
    const input = {
      username: 'maria.santos',
      password: 'nova-senha',
      name: 'Maria Santos',
    } as unknown as RegisterUserInput;

    it('should delegate to usersService.createUser and return the created user', async () => {
      const created = {
        id: 2,
        username: 'maria.santos',
      } as unknown as UserRecord;
      usersService.createUser.mockResolvedValue(created);

      const result = await service.register(input);

      expect(usersService.createUser).toHaveBeenCalledWith(input);
      expect(result).toBe(created);
    });

    it('should propagate errors from createUser', async () => {
      usersService.createUser.mockRejectedValue(
        new Error('Utilizador já existe'),
      );

      await expect(service.register(input)).rejects.toThrow(
        'Utilizador já existe',
      );
    });
  });
});
