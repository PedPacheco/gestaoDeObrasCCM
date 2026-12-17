import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  TipoUsuario,
  User,
  type CreateUserProps,
  type UserProps,
} from 'src/domain/entities/user.entity';
import { ValidationError } from 'src/domain/errors/domain.error';

const MESSAGES = {
  internalArea: 'Usuários internos devem possuir uma área vinculada.',
  partner: 'Usuários Parceiros devem possuir uma parceira vinculada.',
  inactive: 'Usuário está inativo no sistema',
};

const LAST_ACCESS = new Date('2025-06-16T01:00:00.000Z');

const buildCreateProps = (
  overrides: Partial<CreateUserProps> = {},
): CreateUserProps => ({
  username: 'joao.silva',
  password: 'hashed-password',
  name: 'João Silva',
  email: 'joao.silva@edp.com',
  userType: TipoUsuario.INTERNO,
  isAdmin: false,
  editPermission: true,
  regionalId: 5,
  partnerId: 10,
  areaId: 8,
  ...overrides,
});

const buildStoredProps = (overrides: Partial<UserProps> = {}): UserProps => ({
  id: 1,
  ...buildCreateProps(),
  areaId: 8,
  active: true,
  lastAccess: LAST_ACCESS,
  ...overrides,
});

const expectValidationError = (fn: () => unknown, message: string) => {
  let error: unknown;
  try {
    fn();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(ValidationError);
  expect((error as Error).message).toBe(message);
};

describe('User', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('create', () => {
    it('should create an active user without id and last access', () => {
      const user = User.create(buildCreateProps());

      expect(user).toMatchObject({
        username: 'joao.silva',
        password: 'hashed-password',
        name: 'João Silva',
        email: 'joao.silva@edp.com',
        userType: TipoUsuario.INTERNO,
        isAdmin: false,
        editPermission: true,
        regionalId: 5,
        partnerId: 10,
        areaId: 8,
        active: true,
        lastAccess: null,
      });
      expect(user.id).toBeUndefined();
    });

    it('should default isAdmin and editPermission to false', () => {
      const user = User.create(
        buildCreateProps({
          isAdmin: undefined,
          editPermission: undefined,
        } as never),
      );

      expect(user.isAdmin).toBe(false);
      expect(user.editPermission).toBe(false);
    });

    it('should keep isAdmin=true when given', () => {
      expect(User.create(buildCreateProps({ isAdmin: true })).isAdmin).toBe(
        true,
      );
    });

    describe('utilizador interno', () => {
      it.each([
        ['undefined', undefined],
        ['null', null],
        ['0', 0],
      ])('should throw when areaId is %s', (_, areaId) => {
        expectValidationError(
          () => User.create(buildCreateProps({ areaId: areaId as never })),
          MESSAGES.internalArea,
        );
      });
    });

    describe('utilizador parceiro', () => {
      it('should ignore the areaId and store null', () => {
        const user = User.create(
          buildCreateProps({ userType: TipoUsuario.PARCEIRA, areaId: 8 }),
        );

        expect(user.areaId).toBeNull();
      });

      it('should not require an area', () => {
        expect(() =>
          User.create(
            buildCreateProps({
              userType: TipoUsuario.PARCEIRA,
              areaId: undefined,
            }),
          ),
        ).not.toThrow();
      });

      it.each([
        ['undefined', undefined],
        ['null', null],
        ['0', 0],
      ])('should throw when partnerId is %s', (_, partnerId) => {
        expectValidationError(
          () =>
            User.create(
              buildCreateProps({
                userType: TipoUsuario.PARCEIRA,
                partnerId: partnerId as never,
              }),
            ),
          MESSAGES.partner,
        );
      });
    });
  });

  describe('restore', () => {
    it('should rebuild the user with every stored field', () => {
      const user = User.restore(buildStoredProps({ isAdmin: true }));

      expect(user).toMatchObject({
        id: 1,
        username: 'joao.silva',
        isAdmin: true,
        areaId: 8,
        active: true,
        lastAccess: LAST_ACCESS,
      });
    });

    it('should not validate (accepts legacy internal users without area)', () => {
      expect(() =>
        User.restore(
          buildStoredProps({ userType: TipoUsuario.INTERNO, areaId: null }),
        ),
      ).not.toThrow();
    });

    it('should keep inactive users', () => {
      expect(User.restore(buildStoredProps({ active: false })).active).toBe(
        false,
      );
    });

    it.each([undefined, null])(
      'should store lastAccess=%s as null',
      (lastAccess) => {
        expect(
          User.restore(buildStoredProps({ lastAccess })).lastAccess,
        ).toBeNull();
      },
    );

    it('should force areaId to null for partner users', () => {
      const user = User.restore(
        buildStoredProps({ userType: TipoUsuario.PARCEIRA, areaId: 8 }),
      );

      expect(user.areaId).toBeNull();
    });
  });

  describe('updatePermissions', () => {
    const changes = {
      userType: TipoUsuario.INTERNO,
      isAdmin: true,
      editPermission: false,
      regionalId: 7,
      partnerId: 20,
      areaId: 1,
    };

    it('should return a new user with the permissions changed', () => {
      const original = User.restore(buildStoredProps());

      const updated = original.updatePermissions(changes);

      expect(updated).not.toBe(original);
      expect(updated).toMatchObject({
        isAdmin: true,
        editPermission: false,
        regionalId: 7,
        partnerId: 20,
        areaId: 1,
      });
    });

    it('should keep the fields that are not permissions', () => {
      const updated = User.restore(
        buildStoredProps({ active: false }),
      ).updatePermissions(changes);

      expect(updated).toMatchObject({
        id: 1,
        username: 'joao.silva',
        password: 'hashed-password',
        name: 'João Silva',
        email: 'joao.silva@edp.com',
        active: false,
        lastAccess: LAST_ACCESS,
      });
    });

    it('should not change the original user', () => {
      const original = User.restore(buildStoredProps());

      original.updatePermissions(changes);

      expect(original).toMatchObject({
        isAdmin: false,
        regionalId: 5,
        partnerId: 10,
        areaId: 8,
      });
    });

    it('should keep the current area when areaId is not sent', () => {
      const { areaId: _, ...withoutArea } = changes;

      const updated = User.restore(
        buildStoredProps({ areaId: 8 }),
      ).updatePermissions(withoutArea);

      expect(updated.areaId).toBe(8);
    });

    it('should keep the current area when areaId is null (comportamento atual: ver nota 2)', () => {
      const updated = User.restore(
        buildStoredProps({ areaId: 8 }),
      ).updatePermissions({
        ...changes,
        areaId: null,
      });

      expect(updated.areaId).toBe(8);
    });

    it('should clear the area when changing to a partner user', () => {
      const updated = User.restore(buildStoredProps()).updatePermissions({
        ...changes,
        userType: TipoUsuario.PARCEIRA,
      });

      expect(updated.areaId).toBeNull();
    });

    it('should throw when a partner becomes internal without an area', () => {
      const partner = User.restore(
        buildStoredProps({ userType: TipoUsuario.PARCEIRA, areaId: null }),
      );
      const { areaId: _, ...withoutArea } = changes;

      expectValidationError(
        () => partner.updatePermissions(withoutArea),
        MESSAGES.internalArea,
      );
    });

    it('should throw when a partner user has no partner', () => {
      expectValidationError(
        () =>
          User.restore(buildStoredProps()).updatePermissions({
            ...changes,
            userType: TipoUsuario.PARCEIRA,
            partnerId: 0,
          }),
        MESSAGES.partner,
      );
    });

    it('should validate even when the stored user was legacy (no area)', () => {
      const legacy = User.restore(buildStoredProps({ areaId: null }));
      const { areaId: _, ...withoutArea } = changes;

      expectValidationError(
        () => legacy.updatePermissions(withoutArea),
        MESSAGES.internalArea,
      );
    });
  });

  describe('assertCanAuthenticate', () => {
    it('should not throw for an active user', () => {
      expect(() =>
        User.restore(
          buildStoredProps({ active: true }),
        ).assertCanAuthenticate(),
      ).not.toThrow();
    });

    it('should throw a ValidationError for an inactive user', () => {
      expectValidationError(
        () =>
          User.restore(
            buildStoredProps({ active: false }),
          ).assertCanAuthenticate(),
        MESSAGES.inactive,
      );
    });
  });

  describe('inactivityCutoffDate', () => {
    it('should define the inactivity limit as 60 days', () => {
      expect(User.INACTIVITY_LIMIT_DAYS).toBe(60);
    });

    it.each([
      ['2025-06-16T01:00:00.000Z', '2025-04-17T01:00:00.000Z'], // 22:00 em SP (dia anterior)
      ['2025-03-01T12:00:00.000Z', '2024-12-31T12:00:00.000Z'], // mudança de ano
      ['2024-04-29T12:00:00.000Z', '2024-02-29T12:00:00.000Z'], // ano bissexto
    ])('should be 60 days before %s', (now, expected) => {
      expect(User.inactivityCutoffDate(new Date(now)).toISOString()).toBe(
        expected,
      );
    });

    it('should use the current date by default', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2025-06-16T01:00:00.000Z'));

      expect(User.inactivityCutoffDate().toISOString()).toBe(
        '2025-04-17T01:00:00.000Z',
      );
    });

    it('should not mutate the given date', () => {
      const now = new Date('2025-06-16T01:00:00.000Z');

      User.inactivityCutoffDate(now);

      expect(now.toISOString()).toBe('2025-06-16T01:00:00.000Z');
    });
  });
});
