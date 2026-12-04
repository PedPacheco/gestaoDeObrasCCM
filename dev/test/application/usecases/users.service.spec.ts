import { BadRequestException, NotFoundException } from '@nestjs/common';
import { hash } from 'bcrypt';
import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';

import type {
  RegisterUserInput,
  UpdateUserPermissionsInput,
} from 'src/application/types';
import { UsersService } from 'src/application/usecases/users.service';
import type { IUserRepository } from 'src/domain/contracts/IUserRepository';
import { User } from 'src/domain/entities/user.entity';
import type { UserListItemRecord, UserRecord } from 'src/domain/types';

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
vi.mock('bcrypt', () => {
  const hash = vi.fn();
  return { hash, default: { hash } };
});

vi.mock('src/domain/entities/user.entity', () => ({
  User: {
    restore: vi.fn(),
    create: vi.fn(),
    inactivityCutoffDate: vi.fn(),
  },
}));

const makeUserRepositoryMock = (): Mocked<IUserRepository> =>
  ({
    findByUsernameWithPassword: vi.fn(),
    findAll: vi.fn(),
    existsByUsername: vi.fn(),
    create: vi.fn(),
    findById: vi.fn(),
    updatePermissions: vi.fn(),
    updateStatus: vi.fn(),
    updateLastAccess: vi.fn(),
    deactivateInactiveUsers: vi.fn(),
  }) as unknown as Mocked<IUserRepository>;

const inactivityCutoffDateMock = vi.mocked(User.inactivityCutoffDate);

const hashMock = vi.mocked(hash);
const userRestoreMock = vi.mocked(User.restore);
const userCreateMock = vi.mocked(User.create);

describe('UsersService', () => {
  let service: UsersService;
  let userRepository: Mocked<IUserRepository>;

  beforeEach(() => {
    vi.clearAllMocks();
    userRepository = makeUserRepositoryMock();
    service = new UsersService(userRepository);
  });

  // -------------------------------------------------------------------------
  // findUser
  // -------------------------------------------------------------------------
  describe('findUser', () => {
    it('should return a restored User when the repository finds a record', async () => {
      const record = { id: 1, username: 'john', password: 'hashed' };
      const restoredUser = { id: 1 } as unknown as User;

      userRepository.findByUsernameWithPassword.mockResolvedValue(
        record as never,
      );
      userRestoreMock.mockReturnValue(restoredUser);

      const result = await service.findUser('john');

      expect(userRepository.findByUsernameWithPassword).toHaveBeenCalledWith(
        'john',
      );
      expect(userRestoreMock).toHaveBeenCalledWith(record);
      expect(result).toBe(restoredUser);
    });

    it('should return null when the repository does not find a record', async () => {
      userRepository.findByUsernameWithPassword.mockResolvedValue(null);

      const result = await service.findUser('unknown');

      expect(userRepository.findByUsernameWithPassword).toHaveBeenCalledWith(
        'unknown',
      );
      expect(userRestoreMock).not.toHaveBeenCalled();
      expect(result).toBeNull();
    });
  });

  // -------------------------------------------------------------------------
  // listUsers
  // -------------------------------------------------------------------------
  describe('listUsers', () => {
    it('should return all users from the repository', async () => {
      const users = [
        { id: 1, username: 'john' },
        { id: 2, username: 'jane' },
      ] as unknown as UserListItemRecord[];

      userRepository.findAll.mockResolvedValue(users);

      const result = await service.listUsers();

      expect(userRepository.findAll).toHaveBeenCalledTimes(1);
      expect(result).toEqual(users);
    });

    it('should return an empty list when there are no users', async () => {
      userRepository.findAll.mockResolvedValue([]);

      const result = await service.listUsers();

      expect(result).toEqual([]);
    });
  });

  // -------------------------------------------------------------------------
  // createUser
  // -------------------------------------------------------------------------
  describe('createUser', () => {
    const baseInput = {
      username: 'john',
      password: 'plain-password',
    } as unknown as RegisterUserInput;

    it('should throw BadRequestException when the password is not provided', async () => {
      const input = { ...baseInput, password: '' } as RegisterUserInput;

      const promise = service.createUser(input);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toThrow(
        'A senha do usuário tem que ser enviada.',
      );
      expect(userRepository.existsByUsername).not.toHaveBeenCalled();
      expect(hashMock).not.toHaveBeenCalled();
      expect(userRepository.create).not.toHaveBeenCalled();
    });

    it('should throw BadRequestException when the username is already in use', async () => {
      userRepository.existsByUsername.mockResolvedValue(true);

      const promise = service.createUser(baseInput);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toThrow('Nome de usuário já está em uso.');
      expect(userRepository.existsByUsername).toHaveBeenCalledWith('john');
      expect(hashMock).not.toHaveBeenCalled();
      expect(userRepository.create).not.toHaveBeenCalled();
    });

    it('should hash the password with 10 salt rounds and persist the new user', async () => {
      const createdEntity = { username: 'john' } as unknown as User;
      const persisted = { id: 1, username: 'john' } as unknown as UserRecord;

      userRepository.existsByUsername.mockResolvedValue(false);
      hashMock.mockResolvedValue('hashed-password' as never);
      userCreateMock.mockReturnValue(createdEntity);
      userRepository.create.mockResolvedValue(persisted);

      const result = await service.createUser(baseInput);

      expect(userRepository.existsByUsername).toHaveBeenCalledWith('john');
      expect(hashMock).toHaveBeenCalledWith('plain-password', 10);
      expect(userCreateMock).toHaveBeenCalledWith({
        ...baseInput,
        password: 'hashed-password',
      });
      expect(userRepository.create).toHaveBeenCalledWith(createdEntity);
      expect(result).toBe(persisted);
    });

    it('should never forward the plain password to the entity factory', async () => {
      userRepository.existsByUsername.mockResolvedValue(false);
      hashMock.mockResolvedValue('hashed-password' as never);
      userCreateMock.mockReturnValue({} as User);
      userRepository.create.mockResolvedValue({} as UserRecord);

      await service.createUser(baseInput);

      const [[createArg]] = userCreateMock.mock.calls;
      expect(createArg).not.toMatchObject({ password: 'plain-password' });
    });
  });

  // -------------------------------------------------------------------------
  // updateUserPermissions
  // -------------------------------------------------------------------------
  describe('updateUserPermissions', () => {
    const input = {
      userType: 'INTERNAL',
      isAdmin: true,
      editPermission: true,
      regionalId: 10,
      partnerId: 20,
      areaId: 30,
    } as unknown as UpdateUserPermissionsInput;

    it('should throw NotFoundException when the user does not exist', async () => {
      userRepository.findById.mockResolvedValue(null);

      const promise = service.updateUserPermissions(99, input);

      await expect(promise).rejects.toBeInstanceOf(NotFoundException);
      await expect(promise).rejects.toThrow('Usuário não encontrado.');
      expect(userRepository.findById).toHaveBeenCalledWith(99);
      expect(userRepository.updatePermissions).not.toHaveBeenCalled();
    });

    it('should update the permissions on the entity and persist the result', async () => {
      const updatedEntity = { id: 1, isAdmin: true } as unknown as User;
      const currentEntity = {
        updatePermissions: vi.fn().mockReturnValue(updatedEntity),
      };
      const persisted = { id: 1, isAdmin: true } as unknown as UserRecord;

      userRepository.findById.mockResolvedValue(currentEntity as never);
      userRepository.updatePermissions.mockResolvedValue(persisted);

      const result = await service.updateUserPermissions(1, input);

      expect(userRepository.findById).toHaveBeenCalledWith(1);
      expect(currentEntity.updatePermissions).toHaveBeenCalledWith({
        userType: 'INTERNAL',
        isAdmin: true,
        editPermission: true,
        regionalId: 10,
        partnerId: 20,
        areaId: 30,
      });
      expect(userRepository.updatePermissions).toHaveBeenCalledWith(
        updatedEntity,
      );
      expect(result).toBe(persisted);
    });

    it('should only forward the permission fields to the entity', async () => {
      const currentEntity = { updatePermissions: vi.fn().mockReturnValue({}) };
      const inputWithExtras = {
        ...input,
        unexpected: 'should-not-be-forwarded',
      } as unknown as UpdateUserPermissionsInput;

      userRepository.findById.mockResolvedValue(currentEntity as never);
      userRepository.updatePermissions.mockResolvedValue({} as UserRecord);

      await service.updateUserPermissions(1, inputWithExtras);

      const [[permissionsArg]] = currentEntity.updatePermissions.mock.calls;
      expect(permissionsArg).not.toHaveProperty('unexpected');
    });

    it('should propagate domain validation errors and not persist anything', async () => {
      const validationError = new Error('Invalid area rule');
      const currentEntity = {
        updatePermissions: vi.fn().mockImplementation(() => {
          throw validationError;
        }),
      };

      userRepository.findById.mockResolvedValue(currentEntity as never);

      await expect(service.updateUserPermissions(1, input)).rejects.toBe(
        validationError,
      );
      expect(userRepository.updatePermissions).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // updateStatus
  // -------------------------------------------------------------------------
  describe('updateStatus', () => {
    it('should throw BadRequestException when the user tries to change their own status', async () => {
      const promise = service.updateStatus(1, false, 1);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toThrow(
        'Você não pode desativar sua própria conta',
      );
      expect(userRepository.findById).not.toHaveBeenCalled();
      expect(userRepository.updateStatus).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the target user does not exist', async () => {
      userRepository.findById.mockResolvedValue(null);

      const promise = service.updateStatus(2, false, 1);

      await expect(promise).rejects.toBeInstanceOf(NotFoundException);
      await expect(promise).rejects.toThrow('Usuário não encontrado');
      expect(userRepository.findById).toHaveBeenCalledWith(2);
      expect(userRepository.updateStatus).not.toHaveBeenCalled();
    });

    it.each([
      { active: true, label: 'activate' },
      { active: false, label: 'deactivate' },
    ])(
      'should $label the target user when the requester is a different user',
      async ({ active }) => {
        userRepository.findById.mockResolvedValue({ id: 2 } as never);
        userRepository.updateStatus.mockResolvedValue(undefined);

        await expect(
          service.updateStatus(2, active, 1),
        ).resolves.toBeUndefined();

        expect(userRepository.findById).toHaveBeenCalledWith(2);
        expect(userRepository.updateStatus).toHaveBeenCalledWith(2, active);
      },
    );
  });

  describe('registerAccess', () => {
    const NOW = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo

    beforeEach(() => {
      // Só o Date é simulado; setTimeout e as Promises continuam reais
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('should update the last access of the user with the current instant', async () => {
      userRepository.updateLastAccess.mockResolvedValue(undefined);

      await service.registerAccess(1);

      expect(userRepository.updateLastAccess).toHaveBeenCalledTimes(1);
      expect(userRepository.updateLastAccess).toHaveBeenCalledWith(1, NOW);
    });

    it('should pass the date as a UTC instant, without timezone conversion', async () => {
      userRepository.updateLastAccess.mockResolvedValue(undefined);

      await service.registerAccess(1);

      const [, date] = userRepository.updateLastAccess.mock.calls[0];
      expect(date).toBeInstanceOf(Date);
      expect((date as Date).toISOString()).toBe('2025-06-16T01:00:00.000Z');
    });

    it('should create a new date on each call', async () => {
      userRepository.updateLastAccess.mockResolvedValue(undefined);

      await service.registerAccess(1);
      vi.setSystemTime(new Date('2025-06-16T02:30:00.000Z'));
      await service.registerAccess(1);

      const [[, first], [, second]] =
        userRepository.updateLastAccess.mock.calls;
      expect(first).toEqual(NOW);
      expect(second).toEqual(new Date('2025-06-16T02:30:00.000Z'));
    });

    it('should resolve to undefined', async () => {
      userRepository.updateLastAccess.mockResolvedValue(undefined);

      await expect(service.registerAccess(1)).resolves.toBeUndefined();
    });

    it('should propagate repository errors', async () => {
      userRepository.updateLastAccess.mockRejectedValue(new Error('DB error'));

      await expect(service.registerAccess(1)).rejects.toThrow('DB error');
    });
  });

  describe('deactivateInactiveUsers', () => {
    const CUTOFF = new Date('2025-03-18T01:00:00.000Z');

    beforeEach(() => {
      inactivityCutoffDateMock.mockReturnValue(CUTOFF);
    });

    it('should use the cutoff date from the domain rule', async () => {
      userRepository.deactivateInactiveUsers.mockResolvedValue(3);

      await service.deactivateInactiveUsers();

      expect(inactivityCutoffDateMock).toHaveBeenCalledTimes(1);
      expect(userRepository.deactivateInactiveUsers).toHaveBeenCalledTimes(1);
      expect(userRepository.deactivateInactiveUsers).toHaveBeenCalledWith(
        CUTOFF,
      );
    });

    it.each([3, 0])(
      'should return the number of deactivated users (%i)',
      async (count) => {
        userRepository.deactivateInactiveUsers.mockResolvedValue(count);

        await expect(service.deactivateInactiveUsers()).resolves.toBe(count);
      },
    );

    it('should propagate repository errors', async () => {
      userRepository.deactivateInactiveUsers.mockRejectedValue(
        new Error('DB error'),
      );

      await expect(service.deactivateInactiveUsers()).rejects.toThrow(
        'DB error',
      );
    });

    it('should not call the repository when the cutoff rule fails', async () => {
      inactivityCutoffDateMock.mockImplementation(() => {
        throw new Error('Configuração inválida');
      });

      await expect(service.deactivateInactiveUsers()).rejects.toThrow(
        'Configuração inválida',
      );
      expect(userRepository.deactivateInactiveUsers).not.toHaveBeenCalled();
    });
  });
});
