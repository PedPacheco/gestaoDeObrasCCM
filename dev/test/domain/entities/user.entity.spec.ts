import {
  TipoUsuario,
  User,
  type CreateUserProps,
  type UserProps,
} from 'src/domain/entities/user.entity';
import { ValidationError } from 'src/domain/errors/domain.error';

// ─── Mensagens ────────────────────────────────────────────────────────
const INTERNAL_AREA_ERROR =
  'Usuários internos devem possuir uma área vinculada.';
const PARTNER_ERROR =
  'Usuários Parceiros devem possuir uma parceira vinculada.';
const INACTIVE_ERROR = 'Usuário está inativo no sistema';

// ─── Fixtures ─────────────────────────────────────────────────────────
const LAST_ACCESS = new Date('2026-11-01T08:00:00.000Z');

/** Dados de criação (entrada do User.create). */
const createProps: CreateUserProps = {
  username: 'teste123',
  password: 'hashPassword',
  name: 'teste',
  email: 'teste@gmail.com',
  userType: TipoUsuario.INTERNO,
  isAdmin: false,
  editPermission: false,
  regionalId: 1,
  partnerId: 1,
  areaId: 8,
};

/** Utilizador persistido (entrada do User.restore). */
const persistedProps: UserProps = {
  id: 1,
  username: 'teste123',
  password: 'hashPassword',
  name: 'teste',
  email: 'teste@gmail.com',
  userType: TipoUsuario.INTERNO,
  isAdmin: false,
  editPermission: false,
  regionalId: 1,
  partnerId: 1,
  areaId: 8,
  active: true,
  lastAccess: LAST_ACCESS,
};

const makeCreated = (overrides: Partial<CreateUserProps> = {}) =>
  User.create({ ...createProps, ...overrides });

const makeRestored = (overrides: Partial<UserProps> = {}) =>
  User.restore({ ...persistedProps, ...overrides });

/** Verifica o tipo e a mensagem do erro. */
const expectValidationError = (fn: () => unknown, message: string) => {
  expect(fn).toThrow(ValidationError);
  expect(fn).toThrow(message);
};

// ─── Suite ────────────────────────────────────────────────────────────
describe('User entity', () => {
  // ─── create ─────────────────────────────────────────────────────────
  describe('create', () => {
    it('should copy the provided props', () => {
      const user = makeCreated({ isAdmin: true, editPermission: true });

      expect(user).toMatchObject({
        username: 'teste123',
        password: 'hashPassword',
        name: 'teste',
        email: 'teste@gmail.com',
        userType: TipoUsuario.INTERNO,
        isAdmin: true,
        editPermission: true,
        regionalId: 1,
        partnerId: 1,
        areaId: 8,
      });
    });

    it('should start active, without id and without last access', () => {
      const user = makeCreated();

      expect(user.active).toBe(true);
      expect(user.id).toBeUndefined();
      expect(user.lastAccess).toBeNull();
    });

    it('should accept INTERNO users with an area', () => {
      expect(makeCreated({ areaId: 8 }).areaId).toBe(8);
    });

    it.each([undefined, null])(
      'should require an area for INTERNO users (areaId = %s)',
      (areaId) => {
        expectValidationError(
          () => makeCreated({ areaId }),
          INTERNAL_AREA_ERROR,
        );
      },
    );

    it('should force areaId to null for PARCEIRA users', () => {
      const user = makeCreated({ userType: TipoUsuario.PARCEIRA, areaId: 8 });

      expect(user.areaId).toBeNull();
    });

    it('should accept PARCEIRA users without an area', () => {
      expect(() =>
        makeCreated({ userType: TipoUsuario.PARCEIRA, areaId: undefined }),
      ).not.toThrow();
    });

    it('should require a partner for PARCEIRA users', () => {
      expectValidationError(
        () => makeCreated({ userType: TipoUsuario.PARCEIRA, partnerId: 0 }),
        PARTNER_ERROR,
      );
    });
  });

  // ─── restore ────────────────────────────────────────────────────────
  describe('restore', () => {
    it('should keep all persisted props, including id and last access', () => {
      const user = makeRestored();

      expect(user).toMatchObject({
        ...persistedProps,
        lastAccess: LAST_ACCESS,
      });
    });

    it('should build an inactive user without throwing', () => {
      const user = makeRestored({ active: false });

      expect(user.active).toBe(false);
    });

    it('should not validate legacy data (INTERNO without area)', () => {
      expect(() => makeRestored({ areaId: null })).not.toThrow();
    });

    it('should not validate legacy data (PARCEIRA without partner)', () => {
      expect(() =>
        makeRestored({ userType: TipoUsuario.PARCEIRA, partnerId: 0 }),
      ).not.toThrow();
    });

    it('should force areaId to null for PARCEIRA users', () => {
      const user = makeRestored({ userType: TipoUsuario.PARCEIRA, areaId: 8 });

      expect(user.areaId).toBeNull();
    });

    it('should default lastAccess to null when not provided', () => {
      const user = makeRestored({ lastAccess: undefined });

      expect(user.lastAccess).toBeNull();
    });
  });

  // ─── updatePermissions ──────────────────────────────────────────────
  describe('updatePermissions', () => {
    const changes = {
      userType: TipoUsuario.INTERNO,
      isAdmin: true,
      editPermission: true,
      regionalId: 2,
      partnerId: 3,
      areaId: 9,
    };

    it('should apply the permission changes', () => {
      const updated = makeRestored().updatePermissions(changes);

      expect(updated).toMatchObject({
        userType: TipoUsuario.INTERNO,
        isAdmin: true,
        editPermission: true,
        regionalId: 2,
        partnerId: 3,
        areaId: 9,
      });
    });

    it('should return a new instance without mutating the original', () => {
      const original = makeRestored();

      const updated = original.updatePermissions(changes);

      expect(updated).not.toBe(original);
      expect(original.isAdmin).toBe(false);
      expect(original.regionalId).toBe(1);
      expect(original.areaId).toBe(8);
    });

    it('should keep the fields that are not permissions', () => {
      const updated = makeRestored({ active: false }).updatePermissions(
        changes,
      );

      expect(updated).toMatchObject({
        id: 1,
        username: 'teste123',
        password: 'hashPassword',
        name: 'teste',
        email: 'teste@gmail.com',
        active: false,
        lastAccess: LAST_ACCESS,
      });
    });

    it('should keep the current area when areaId is not sent', () => {
      const { areaId: _ignored, ...withoutArea } = changes;

      const updated = makeRestored({ areaId: 8 }).updatePermissions(
        withoutArea,
      );

      expect(updated.areaId).toBe(8);
    });

    it('should clear the area when changing to PARCEIRA', () => {
      const updated = makeRestored().updatePermissions({
        ...changes,
        userType: TipoUsuario.PARCEIRA,
      });

      expect(updated.userType).toBe(TipoUsuario.PARCEIRA);
      expect(updated.areaId).toBeNull();
    });

    it('should require an area when changing from PARCEIRA to INTERNO', () => {
      const partner = makeRestored({
        userType: TipoUsuario.PARCEIRA,
        areaId: null,
      });
      const { areaId: _ignored, ...withoutArea } = changes;

      expectValidationError(
        () => partner.updatePermissions(withoutArea),
        INTERNAL_AREA_ERROR,
      );
    });

    it('should accept changing from PARCEIRA to INTERNO with an area', () => {
      const partner = makeRestored({
        userType: TipoUsuario.PARCEIRA,
        areaId: null,
      });

      const updated = partner.updatePermissions({ ...changes, areaId: 5 });

      expect(updated.userType).toBe(TipoUsuario.INTERNO);
      expect(updated.areaId).toBe(5);
    });

    it('should require a partner for PARCEIRA users', () => {
      expectValidationError(
        () =>
          makeRestored().updatePermissions({
            ...changes,
            userType: TipoUsuario.PARCEIRA,
            partnerId: 0,
          }),
        PARTNER_ERROR,
      );
    });

    it('should validate even when the original was restored with invalid data', () => {
      const legacy = makeRestored({ areaId: null }); // INTERNO sem área, vindo da BD
      const { areaId: _ignored, ...withoutArea } = changes;

      expectValidationError(
        () => legacy.updatePermissions(withoutArea),
        INTERNAL_AREA_ERROR,
      );
    });
  });

  // ─── assertCanAuthenticate ──────────────────────────────────────────
  describe('assertCanAuthenticate', () => {
    it('should not throw for an active user', () => {
      const user = makeRestored({ userType: TipoUsuario.PARCEIRA });

      expect(() => user.assertCanAuthenticate()).not.toThrow();
    });

    it('should throw ValidationError for an inactive user', () => {
      const user = makeRestored({ active: false });

      expectValidationError(() => user.assertCanAuthenticate(), INACTIVE_ERROR);
    });
  });
});
