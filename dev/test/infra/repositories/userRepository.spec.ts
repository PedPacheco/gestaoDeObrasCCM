import { Test, TestingModule } from '@nestjs/testing';
import { TipoUsuario, User } from 'src/domain/entities/user.entity';
import { ValidationError } from 'src/domain/errors/domain.error';
import type { UserRecord } from 'src/domain/types';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { UserRepository } from 'src/infra/repositories/userRepository';
import {
  userListSelect,
  userSelect,
  userWithPasswordSelect,
} from 'src/infra/types/repositories/users.types';

describe('UserRepository', () => {
  let userRepository: UserRepository;

  const prismaMock = {
    novo_tabela_usuarios: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
  };

  const NOW = new Date('2026-11-30T12:00:00.000Z');
  const LAST_ACCESS = new Date('2026-11-01T08:00:00.000Z');

  // ─── Fixtures ───────────────────────────────────────────────────────

  /** Linha como o Prisma a devolve com `userSelect` (colunas da BD, sem senha). */
  const baseRow = {
    id: 1,
    username: 'teste123',
    nome: 'teste',
    email: 'teste@gmail.com',
    tipo_usuario: TipoUsuario.INTERNO,
    is_admin: true,
    permissao_edicao: true,
    ativo: true,
    id_regional: 1,
    id_turma: 1,
    id_area: 8,
    ultimo_acesso: LAST_ACCESS,
  };

  /** Linha com `userWithPasswordSelect`. */
  const rowWithPassword = { ...baseRow, senha: 'hash' };

  /** Registo devolvido pelo `toUserRecord` (sem senha). */
  const baseRecord: UserRecord = {
    id: 1,
    username: 'teste123',
    name: 'teste',
    email: 'teste@gmail.com',
    userType: TipoUsuario.INTERNO,
    isAdmin: true,
    editPermission: true,
    active: true,
    regionalId: 1,
    partnerId: 1,
    areaId: 8,
    lastAccess: LAST_ACCESS,
  };

  /** Entidade já persistida (com id), como o findById a devolveria. */
  const makePersistedUser = (
    overrides: Partial<Parameters<typeof User.restore>[0]> = {},
  ) =>
    User.restore({
      id: 1,
      username: 'teste123',
      password: 'hash',
      name: 'teste',
      email: 'teste@gmail.com',
      userType: TipoUsuario.INTERNO,
      isAdmin: true,
      editPermission: true,
      regionalId: 1,
      partnerId: 1,
      areaId: 8,
      active: true,
      lastAccess: LAST_ACCESS,
      ...overrides,
    });

  // ─── Setup ──────────────────────────────────────────────────────────
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserRepository,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    userRepository = module.get(UserRepository);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  // ─── findByUsernameWithPassword ─────────────────────────────────────
  describe('findByUsernameWithPassword', () => {
    it('devolve o utilizador com a senha quando existe', async () => {
      prismaMock.novo_tabela_usuarios.findFirst.mockResolvedValue(
        rowWithPassword,
      );

      const result =
        await userRepository.findByUsernameWithPassword('teste123');

      expect(result).toStrictEqual({ ...baseRecord, password: 'hash' });
      expect(prismaMock.novo_tabela_usuarios.findFirst).toHaveBeenCalledWith({
        where: { username: 'teste123' },
        select: userWithPasswordSelect,
      });
    });

    it('devolve null quando não existe', async () => {
      prismaMock.novo_tabela_usuarios.findFirst.mockResolvedValue(null);

      expect(
        await userRepository.findByUsernameWithPassword('naoexiste'),
      ).toBeNull();
    });
  });

  // ─── findById (entidade de domínio) ─────────────────────────────────
  describe('findById', () => {
    it('reconstrói a entidade User a partir da linha da BD', async () => {
      prismaMock.novo_tabela_usuarios.findUnique.mockResolvedValue(
        rowWithPassword,
      );

      const result = await userRepository.findById(1);

      expect(result).toBeInstanceOf(User);
      expect(result).toMatchObject({
        id: 1,
        username: 'teste123',
        password: 'hash',
        name: 'teste',
        email: 'teste@gmail.com',
        userType: TipoUsuario.INTERNO,
        isAdmin: true,
        editPermission: true,
        regionalId: 1,
        partnerId: 1,
        areaId: 8,
        active: true,
      });
      expect(prismaMock.novo_tabela_usuarios.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: userWithPasswordSelect,
      });
    });

    it('usa User.restore e nunca User.create (não valida na leitura)', async () => {
      const restoreSpy = vi.spyOn(User, 'restore');
      const createSpy = vi.spyOn(User, 'create');
      prismaMock.novo_tabela_usuarios.findUnique.mockResolvedValue(
        rowWithPassword,
      );

      await userRepository.findById(1);

      expect(restoreSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).not.toHaveBeenCalled();

      restoreSpy.mockRestore();
      createSpy.mockRestore();
    });

    it('aceita dados antigos inválidos (INTERNO sem área) sem lançar erro', async () => {
      prismaMock.novo_tabela_usuarios.findUnique.mockResolvedValue({
        ...rowWithPassword,
        id_area: null,
      });

      await expect(userRepository.findById(1)).resolves.toBeInstanceOf(User);
    });

    it('aceita utilizadores inativos', async () => {
      prismaMock.novo_tabela_usuarios.findUnique.mockResolvedValue({
        ...rowWithPassword,
        ativo: false,
      });

      const result = await userRepository.findById(1);

      expect(result?.active).toBe(false);
    });

    it('devolve null quando não existe', async () => {
      prismaMock.novo_tabela_usuarios.findUnique.mockResolvedValue(null);

      expect(await userRepository.findById(99)).toBeNull();
    });
  });

  // ─── findAll ────────────────────────────────────────────────────────
  describe('findAll', () => {
    it('achata as relações em regional, parceira e área', async () => {
      prismaMock.novo_tabela_usuarios.findMany.mockResolvedValue([
        {
          ...baseRow,
          regionais: { regional: 'Norte' },
          turmas: { turma: 'Turma A' },
          areas: { nome: 'Obras' },
        },
      ]);

      const result = await userRepository.findAll();

      expect(result).toStrictEqual([
        { ...baseRecord, regional: 'Norte', partner: 'Turma A', area: 'Obras' },
      ]);
      expect(prismaMock.novo_tabela_usuarios.findMany).toHaveBeenCalledWith({
        select: userListSelect,
      });
    });

    it('devolve null nas relações em falta', async () => {
      prismaMock.novo_tabela_usuarios.findMany.mockResolvedValue([
        { ...baseRow, regionais: null, turmas: null, areas: null },
      ]);

      const [result] = await userRepository.findAll();

      expect(result).toMatchObject({
        regional: null,
        partner: null,
        area: null,
      });
    });

    it('devolve lista vazia quando não há utilizadores', async () => {
      prismaMock.novo_tabela_usuarios.findMany.mockResolvedValue([]);

      expect(await userRepository.findAll()).toStrictEqual([]);
    });
  });

  // ─── existsByUsername ───────────────────────────────────────────────
  describe('existsByUsername', () => {
    it.each([
      [1, true],
      [0, false],
    ])('com count = %i devolve %s', async (count, expected) => {
      prismaMock.novo_tabela_usuarios.count.mockResolvedValue(count);

      expect(await userRepository.existsByUsername('teste123')).toBe(expected);
      expect(prismaMock.novo_tabela_usuarios.count).toHaveBeenCalledWith({
        where: { username: 'teste123' },
      });
    });
  });

  // ─── create ─────────────────────────────────────────────────────────
  describe('create', () => {
    const newUser = () =>
      User.create({
        username: 'teste123',
        password: 'hash',
        name: 'teste',
        email: 'teste@gmail.com',
        userType: TipoUsuario.INTERNO,
        regionalId: 1,
        partnerId: 1,
        areaId: 8,
        isAdmin: true,
        editPermission: true,
      });

    it('persiste a entidade e devolve o registo sem a senha', async () => {
      prismaMock.novo_tabela_usuarios.create.mockResolvedValue(baseRow);

      const result = await userRepository.create(newUser());

      expect(result).toStrictEqual(baseRecord);
      expect(result).not.toHaveProperty('password');
      expect(prismaMock.novo_tabela_usuarios.create).toHaveBeenCalledWith({
        data: {
          username: 'teste123',
          senha: 'hash',
          nome: 'teste',
          email: 'teste@gmail.com',
          tipo_usuario: TipoUsuario.INTERNO,
          is_admin: true,
          permissao_edicao: true,
          id_regional: 1,
          id_turma: 1,
          id_area: 8,
        },
        select: userSelect,
      });
    });

    it('propaga os erros da base de dados', async () => {
      const error = new Error('unique constraint');
      prismaMock.novo_tabela_usuarios.create.mockRejectedValue(error);

      await expect(userRepository.create(newUser())).rejects.toBe(error);
    });
  });

  // ─── updatePermissions ──────────────────────────────────────────────
  describe('updatePermissions', () => {
    it('grava só os campos de permissão e devolve o registo', async () => {
      const updated = makePersistedUser().updatePermissions({
        userType: TipoUsuario.INTERNO,
        isAdmin: false,
        editPermission: false,
        regionalId: 2,
        partnerId: 3,
        areaId: 9,
      });
      const updatedRow = {
        ...baseRow,
        is_admin: false,
        permissao_edicao: false,
        id_regional: 2,
        id_turma: 3,
        id_area: 9,
      };
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(updatedRow);

      const result = await userRepository.updatePermissions(updated);

      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          tipo_usuario: TipoUsuario.INTERNO,
          is_admin: false,
          permissao_edicao: false,
          id_regional: 2,
          id_turma: 3,
          id_area: 9,
        },
        select: userSelect,
      });
      expect(result).toStrictEqual({
        ...baseRecord,
        isAdmin: false,
        editPermission: false,
        regionalId: 2,
        partnerId: 3,
        areaId: 9,
      });
    });

    it('nunca altera senha, e-mail, estado nem último acesso', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(baseRow);

      await userRepository.updatePermissions(makePersistedUser());

      const { data } = prismaMock.novo_tabela_usuarios.update.mock.calls[0][0];
      expect(data).not.toHaveProperty('senha');
      expect(data).not.toHaveProperty('email');
      expect(data).not.toHaveProperty('username');
      expect(data).not.toHaveProperty('ativo');
      expect(data).not.toHaveProperty('ultimo_acesso');
    });

    it('grava id_area = null ao passar para PARCEIRA', async () => {
      const updated = makePersistedUser().updatePermissions({
        userType: TipoUsuario.PARCEIRA,
        isAdmin: false,
        editPermission: true,
        regionalId: 1,
        partnerId: 1,
        areaId: 8, // ignorado pela entidade
      });
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue({
        ...baseRow,
        tipo_usuario: TipoUsuario.PARCEIRA,
        id_area: null,
      });

      await userRepository.updatePermissions(updated);

      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tipo_usuario: TipoUsuario.PARCEIRA,
            id_area: null,
          }),
        }),
      );
    });

    it('lança ValidationError e não chama a BD quando o utilizador não tem id', async () => {
      const withoutId = User.create({
        username: 'novo',
        password: 'hash',
        name: 'novo',
        email: 'novo@gmail.com',
        userType: TipoUsuario.INTERNO,
        regionalId: 1,
        partnerId: 1,
        areaId: 8,
        isAdmin: false,
        editPermission: false,
      });

      await expect(
        userRepository.updatePermissions(withoutId),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(prismaMock.novo_tabela_usuarios.update).not.toHaveBeenCalled();
    });

    it('propaga os erros da base de dados', async () => {
      const error = new Error('connection lost');
      prismaMock.novo_tabela_usuarios.update.mockRejectedValue(error);

      await expect(
        userRepository.updatePermissions(makePersistedUser()),
      ).rejects.toBe(error);
    });
  });

  // ─── updateStatus ───────────────────────────────────────────────────
  describe('updateStatus', () => {
    it('ao reativar, define ativo = true e reinicia o ultimo_acesso', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(baseRow);

      await expect(
        userRepository.updateStatus(1, true),
      ).resolves.toBeUndefined();

      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { ativo: true, ultimo_acesso: NOW },
      });
    });

    it('ao desativar, define ativo = false sem alterar o ultimo_acesso', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue({
        ...baseRow,
        ativo: false,
      });

      await userRepository.updateStatus(1, false);

      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { ativo: false },
      });
    });

    it('propaga os erros da base de dados (ex.: utilizador inexistente)', async () => {
      const error = new Error('Record not found');
      prismaMock.novo_tabela_usuarios.update.mockRejectedValue(error);

      await expect(userRepository.updateStatus(99, true)).rejects.toBe(error);
    });
  });

  describe('deactivateInactiveUsers', () => {
    const CUTOFF = new Date('2026-10-01T12:00:00.000Z'); // 60 dias antes do NOW

    it('should deactivate only active users whose last access is before the cutoff', async () => {
      prismaMock.novo_tabela_usuarios.updateMany.mockResolvedValue({
        count: 3,
      });

      await userRepository.deactivateInactiveUsers(CUTOFF);

      expect(prismaMock.novo_tabela_usuarios.updateMany).toHaveBeenCalledTimes(
        1,
      );
      expect(prismaMock.novo_tabela_usuarios.updateMany).toHaveBeenCalledWith({
        where: {
          ativo: true,
          ultimo_acesso: { lt: CUTOFF },
        },
        data: { ativo: false },
      });
    });

    it('should use the cutoff date received, without changing it', async () => {
      prismaMock.novo_tabela_usuarios.updateMany.mockResolvedValue({
        count: 0,
      });

      await userRepository.deactivateInactiveUsers(CUTOFF);

      const [{ where }] =
        prismaMock.novo_tabela_usuarios.updateMany.mock.calls[0];
      expect(where.ultimo_acesso.lt).toBe(CUTOFF);
      expect(CUTOFF.toISOString()).toBe('2026-10-01T12:00:00.000Z');
    });

    it.each([3, 0])(
      'should return the number of deactivated users (%i)',
      async (count) => {
        prismaMock.novo_tabela_usuarios.updateMany.mockResolvedValue({ count });

        await expect(
          userRepository.deactivateInactiveUsers(CUTOFF),
        ).resolves.toBe(count);
      },
    );

    it('should not use update or count', async () => {
      prismaMock.novo_tabela_usuarios.updateMany.mockResolvedValue({
        count: 1,
      });

      await userRepository.deactivateInactiveUsers(CUTOFF);

      expect(prismaMock.novo_tabela_usuarios.update).not.toHaveBeenCalled();
      expect(prismaMock.novo_tabela_usuarios.count).not.toHaveBeenCalled();
    });

    it('should propagate Prisma errors', async () => {
      prismaMock.novo_tabela_usuarios.updateMany.mockRejectedValue(
        new Error('DB error'),
      );

      await expect(
        userRepository.deactivateInactiveUsers(CUTOFF),
      ).rejects.toThrow('DB error');
    });
  });

  describe('updateLastAccess', () => {
    it('should update ultimo_acesso of the given user', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(baseRow);

      await userRepository.updateLastAccess(1, NOW);

      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledTimes(1);
      expect(prismaMock.novo_tabela_usuarios.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { ultimo_acesso: NOW },
      });
    });

    it('should only change ultimo_acesso', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(baseRow);

      await userRepository.updateLastAccess(1, NOW);

      const [{ data }] = prismaMock.novo_tabela_usuarios.update.mock.calls[0];
      expect(Object.keys(data)).toEqual(['ultimo_acesso']);
    });

    it('should pass the date as the original UTC instant', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(baseRow);

      await userRepository.updateLastAccess(1, NOW);

      const [{ data }] = prismaMock.novo_tabela_usuarios.update.mock.calls[0];
      expect(data.ultimo_acesso).toBe(NOW);
      expect(data.ultimo_acesso.toISOString()).toBe('2026-11-30T12:00:00.000Z');
    });

    it('should resolve to undefined, without returning the updated row', async () => {
      prismaMock.novo_tabela_usuarios.update.mockResolvedValue(rowWithPassword);

      await expect(
        userRepository.updateLastAccess(1, NOW),
      ).resolves.toBeUndefined();
    });

    it('should propagate Prisma errors', async () => {
      prismaMock.novo_tabela_usuarios.update.mockRejectedValue(
        new Error('Record not found'),
      );

      await expect(userRepository.updateLastAccess(999, NOW)).rejects.toThrow(
        'Record not found',
      );
    });
  });
});
