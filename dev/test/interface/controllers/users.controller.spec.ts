import { HttpStatus, ParseIntPipe, RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
  ROUTE_ARGS_METADATA,
} from '@nestjs/common/constants';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('src/core/guards/newPermission.guard', () => {
  const createGuardFactory = (type: 'view' | 'edit') =>
    vi.fn((options: unknown) => {
      class MockGuard {
        static type = type;
        static options = options;
        canActivate() {
          return true;
        }
      }
      return MockGuard;
    });

  return {
    AreaViewGuard: createGuardFactory('view'),
    AreaEditGuard: createGuardFactory('edit'),
  };
});

vi.mock('src/application/usecases/users.service', () => ({
  UsersService: class {},
}));

// Mock parcial: mantém o comportamento real, mas permite verificar as chamadas
vi.mock('class-transformer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('class-transformer')>();
  return { ...actual, plainToInstance: vi.fn(actual.plainToInstance) };
});

import { plainToInstance } from 'class-transformer';
import type { UsersService } from 'src/application/usecases/users.service';
import { UsersController } from 'src/interface/controllers/users.controller';
import {
  RegisterUserDTO,
  UpdateUserDTO,
  UpdateUserStatusDTO,
  UserSafeResponseDTO,
} from 'src/interface/dtos/userDTO';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: {
    listUsers: Mock;
    createUser: Mock;
    updateStatus: Mock;
    updateUserPermissions: Mock;
  };

  const userFromDb = {
    id: 1,
    name: 'João Silva',
    email: 'joao.silva@edp.com',
    password: 'hashed-password',
  };

  beforeEach(() => {
    vi.clearAllMocks();

    usersService = {
      listUsers: vi.fn(),
      createUser: vi.fn(),
      updateStatus: vi.fn(),
      updateUserPermissions: vi.fn(),
    };

    controller = new UsersController(usersService as unknown as UsersService);
  });

  describe('list', () => {
    it('should return the users mapped to UserSafeResponseDTO', async () => {
      usersService.listUsers.mockResolvedValue([
        userFromDb,
        { ...userFromDb, id: 2 },
      ]);

      const result = await controller.list();

      expect(usersService.listUsers).toHaveBeenCalledTimes(1);
      expect(result.statusCode).toBe(HttpStatus.OK);
      expect(result.message).toBe('Usuários listados com sucesso');
      expect(result.data).toHaveLength(2);
      result.data.forEach((user) => {
        expect(user).toBeInstanceOf(UserSafeResponseDTO);
        expect(user).not.toHaveProperty('password');
      });
    });

    it('should use excludeExtraneousValues when transforming each user', async () => {
      usersService.listUsers.mockResolvedValue([userFromDb]);

      await controller.list();

      expect(plainToInstance).toHaveBeenCalledWith(
        UserSafeResponseDTO,
        userFromDb,
        {
          excludeExtraneousValues: true,
        },
      );
    });

    it('should return an empty list when there are no users', async () => {
      usersService.listUsers.mockResolvedValue([]);

      const result = await controller.list();

      expect(result.data).toEqual([]);
    });

    it('should propagate service errors', async () => {
      usersService.listUsers.mockRejectedValue(new Error('DB error'));

      await expect(controller.list()).rejects.toThrow('DB error');
    });
  });

  describe('create', () => {
    const dto = {
      name: 'João Silva',
      email: 'joao.silva@edp.com',
    } as unknown as RegisterUserDTO;

    it('should create the user and return the safe representation', async () => {
      usersService.createUser.mockResolvedValue(userFromDb);

      const result = await controller.create(dto);

      expect(usersService.createUser).toHaveBeenCalledWith(dto);
      expect(result.statusCode).toBe(HttpStatus.CREATED);
      expect(result.message).toBe('Usuário cadastrado com sucesso');
      expect(result.data).toBeInstanceOf(UserSafeResponseDTO);
      expect(result.data).not.toHaveProperty('password');
      expect(plainToInstance).toHaveBeenCalledWith(
        UserSafeResponseDTO,
        userFromDb,
        {
          excludeExtraneousValues: true,
        },
      );
    });

    it('should propagate service errors', async () => {
      usersService.createUser.mockRejectedValue(
        new Error('E-mail já cadastrado'),
      );

      await expect(controller.create(dto)).rejects.toThrow(
        'E-mail já cadastrado',
      );
    });
  });

  describe('updateStatus', () => {
    const req = { user: { sub: 99 } };

    it.each([true, false])(
      'should call the service with id, active=%s and the logged user id',
      async (active) => {
        usersService.updateStatus.mockResolvedValue(undefined);

        await controller.updateStatus(
          1,
          { active } as UpdateUserStatusDTO,
          req,
        );

        expect(usersService.updateStatus).toHaveBeenCalledWith(1, active, 99);
      },
    );

    it('should return status OK and the success message', async () => {
      usersService.updateStatus.mockResolvedValue(undefined);

      const result = await controller.updateStatus(
        1,
        { active: true } as UpdateUserStatusDTO,
        req,
      );

      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Usuário reativado com sucesso',
      });
    });

    it('should propagate service errors', async () => {
      usersService.updateStatus.mockRejectedValue(
        new Error('Usuário não encontrado'),
      );

      await expect(
        controller.updateStatus(
          1,
          { active: false } as UpdateUserStatusDTO,
          req,
        ),
      ).rejects.toThrow('Usuário não encontrado');
    });
  });

  describe('updateUser', () => {
    const data = { areas: [1, 8] } as unknown as UpdateUserDTO;

    it('should update the permissions and return the safe representation', async () => {
      usersService.updateUserPermissions.mockResolvedValue(userFromDb);

      const result = await controller.updateUser(1, data);

      expect(usersService.updateUserPermissions).toHaveBeenCalledWith(1, data);
      expect(result.statusCode).toBe(HttpStatus.OK);
      expect(result.message).toBe(
        'Permissão do usuário atualizada com sucesso',
      );
      expect(result.data).toBeInstanceOf(UserSafeResponseDTO);
      expect(result.data).not.toHaveProperty('password');
    });

    it('should propagate service errors', async () => {
      usersService.updateUserPermissions.mockRejectedValue(
        new Error('Usuário não encontrado'),
      );

      await expect(controller.updateUser(1, data)).rejects.toThrow(
        'Usuário não encontrado',
      );
    });
  });

  describe('route metadata', () => {
    it('should be mapped to /user', () => {
      expect(Reflect.getMetadata(PATH_METADATA, UsersController)).toBe('user');
    });

    it.each([
      ['list', RequestMethod.GET, '/', 'view'],
      ['create', RequestMethod.POST, '/', 'edit'],
      ['updateStatus', RequestMethod.PATCH, '/:id/status', 'edit'],
      ['updateUser', RequestMethod.PATCH, '/:id', 'edit'],
    ] as const)(
      '%s should be mapped correctly and restricted to admins',
      (method, httpMethod, path, guardType) => {
        const handler = UsersController.prototype[method];
        const guards = Reflect.getMetadata(GUARDS_METADATA, handler);

        expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(httpMethod);
        expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
        expect(guards).toHaveLength(1);
        expect(guards[0].type).toBe(guardType);
        expect(guards[0].options).toEqual({ adminOnly: true });
      },
    );

    it.each(['updateStatus', 'updateUser'] as const)(
      '%s should parse the id param with ParseIntPipe',
      (method) => {
        const args = Reflect.getMetadata(
          ROUTE_ARGS_METADATA,
          UsersController,
          method,
        );
        const idParam = Object.values(args).find(
          (arg: any) => arg.data === 'id',
        ) as any;

        expect(idParam).toBeDefined();
        expect(idParam.pipes).toContain(ParseIntPipe);
      },
    );
  });
});
