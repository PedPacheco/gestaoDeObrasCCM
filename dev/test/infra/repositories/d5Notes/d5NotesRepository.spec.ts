import { NotFoundError, ValidationError } from 'src/domain/errors/domain.error';
import type { D5NoteFilter, UpdateD5NoteData } from 'src/domain/types';
import { Prisma } from 'src/infra/generated/prisma/client';
import {
  toD5NoteDetail,
  toD5NoteListItem,
  toD5NoteUpdateInput,
  toD5NoteWhere,
} from 'src/infra/mappers/d5Notes/d5Notes.mapper';
import type { PrismaService } from 'src/infra/prisma/prisma.service';
import { D5NotesRepository } from 'src/infra/repositories/d5Notes/d5NotesRepository';
import {
  D5_NOTE_BY_ID_SELECT,
  D5_NOTE_LIST_SELECT,
} from 'src/infra/types/repositories/d5Notes/d5Notes.types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// ─── Module mocks ─────────────────────────────────────────────────────

vi.mock('src/infra/mappers/d5Notes/d5Notes.mapper', () => ({
  toD5NoteWhere: vi.fn(() => ({ id_status: { in: [1] } })),
  toD5NoteListItem: vi.fn((r) => ({ listItem: r.id })),
  toD5NoteDetail: vi.fn((r) => ({ detail: r.id })),
  toD5NoteUpdateInput: vi.fn(() => ({ descricao: 'nova', id_usuario: 7 })),
}));

// ─── Fixtures ─────────────────────────────────────────────────────────

const WHERE = { id_status: { in: [1] } };
const FILTER: D5NoteFilter = { statusIds: [1] };
const UPDATE_DATA: UpdateD5NoteData = { description: 'nova' };
const MODIFYING_USER_ID = 7;

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(`Prisma error ${code}`, {
    code,
    clientVersion: 'test',
  });

// ─── Suite ────────────────────────────────────────────────────────────

describe('D5NotesRepository', () => {
  let prisma: {
    notas_d5: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      aggregate: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    status: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    turmas: { findMany: ReturnType<typeof vi.fn> };
    municipios: { findMany: ReturnType<typeof vi.fn> };
    obras: { count: ReturnType<typeof vi.fn> };
  };
  let repository: D5NotesRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      notas_d5: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn(),
        count: vi.fn().mockResolvedValue(0),
        aggregate: vi.fn().mockResolvedValue({ _sum: { mo_planejada: null } }),
        groupBy: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue(undefined),
      },
      status: {
        findMany: vi.fn().mockResolvedValue([]),
        findFirst: vi.fn().mockResolvedValue(null),
      },
      turmas: { findMany: vi.fn().mockResolvedValue([]) },
      municipios: { findMany: vi.fn().mockResolvedValue([]) },
      obras: { count: vi.fn().mockResolvedValue(0) },
    };
    repository = new D5NotesRepository(prisma as unknown as PrismaService);
  });

  // ═══ getDashboard ═══════════════════════════════════════════════════

  describe('getDashboard', () => {
    it('aggregates dashboard dimensions and uses the creation range for rework', async () => {
      const createdAt = {
        from: new Date(2026, 0, 1),
        toExclusive: new Date(2026, 1, 1),
      };
      const filter: D5NoteFilter = {
        regionIds: [10],
        statusIds: [1],
        municipalityIds: [100],
        groupIds: [20],
        typeIds: [30],
        partnerIds: [8],
        createdAt,
      };
      const municipalityGroups = [
        {
          id_municipio: 100,
          id_status: 1,
          _count: 2,
          _sum: { mo_planejada: 20 },
        },
        {
          id_municipio: 100,
          id_status: 2,
          _count: 3,
          _sum: { mo_planejada: 30 },
        },
        {
          id_municipio: 101,
          id_status: 3,
          _count: 1,
          _sum: { mo_planejada: 10 },
        },
        {
          id_municipio: 999,
          id_status: 99,
          _count: 4,
          _sum: { mo_planejada: null },
        },
      ];
      const partnerGroups = [
        {
          id_parceira: 8,
          id_status: 1,
          _count: 2,
          _sum: { mo_planejada: 20 },
        },
        {
          id_parceira: 8,
          id_status: 2,
          _count: 3,
          _sum: { mo_planejada: 30 },
        },
        {
          id_parceira: 8,
          id_status: 3,
          _count: 1,
          _sum: { mo_planejada: 10 },
        },
        {
          id_parceira: 9,
          id_status: 99,
          _count: 4,
          _sum: { mo_planejada: null },
        },
      ];
      prisma.notas_d5.count
        .mockResolvedValueOnce(10)
        .mockResolvedValueOnce(5)
        .mockResolvedValueOnce(4);
      prisma.notas_d5.aggregate.mockResolvedValue({
        _sum: { mo_planejada: 100 },
      });
      prisma.notas_d5.groupBy.mockImplementation(({ by }: { by: string[] }) => {
        if (by.includes('status_sap')) {
          return Promise.resolve([
            { status_sap: 'Pendente', _count: 6 },
            { status_sap: 'Resolvido', _count: 4 },
          ]);
        }
        if (by.includes('id_municipio'))
          return Promise.resolve(municipalityGroups);
        if (by.includes('id_parceira')) return Promise.resolve(partnerGroups);
        return Promise.resolve([
          { id_status: 1, _count: 2, _sum: { mo_planejada: 20 } },
          { id_status: 2, _count: 3, _sum: { mo_planejada: 30 } },
          { id_status: 3, _count: 1, _sum: { mo_planejada: 10 } },
          { id_status: 4, _count: 2, _sum: { mo_planejada: null } },
          { id_status: 99, _count: 2, _sum: { mo_planejada: 40 } },
        ]);
      });
      prisma.notas_d5.findMany.mockImplementation((args: { select: object }) =>
        Promise.resolve(
          'motivo_d5' in args.select
            ? [
                {
                  criado_em: new Date(2026, 0, 3),
                  conclusao_nota: null,
                  motivo_d5: [11],
                },
                {
                  criado_em: new Date(2026, 0, 5),
                  conclusao_nota: new Date(2026, 0, 8),
                  motivo_d5: [1],
                },
              ]
            : [],
        ),
      );
      prisma.status.findMany.mockResolvedValue([
        { id: 1, status: 'EXECUTADA' },
        { id: 2, status: 'AGUARDANDO PROGRAMAÇÃO' },
        { id: 3, status: 'PROGRAMADO' },
      ]);
      prisma.status.findFirst.mockResolvedValue({ id: 1 });
      prisma.turmas.findMany.mockResolvedValue([
        { id: 8, turma: 'Parceira A' },
      ]);
      prisma.municipios.findMany.mockResolvedValue([
        { id: 100, regionais: { regional: 'Norte' } },
        { id: 101, regionais: null },
      ]);
      prisma.obras.count.mockResolvedValue(7);

      const result = await repository.getDashboard(filter);

      expect(toD5NoteWhere).toHaveBeenNthCalledWith(1, filter);
      expect(vi.mocked(toD5NoteWhere).mock.calls[2][0]).toMatchObject({
        statusIds: undefined,
        sapStatus: undefined,
        completedAt: undefined,
        createdAt,
      });
      expect(prisma.status.findFirst).toHaveBeenCalledWith({
        where: { status: 'EXECUTADA' },
        select: { id: true },
      });
      expect(prisma.obras.count).toHaveBeenCalledWith({
        where: {
          id_status: 1,
          data_conclusao: {
            gte: createdAt.from,
            lt: createdAt.toExclusive,
          },
          municipios: { id_regional: { in: [10] } },
          id_gpm: { in: [100] },
          tipos: { id_grupo: { in: [20] } },
          id_tipo: { in: [30] },
          id_turma: { in: [8] },
        },
      });
      expect(result).toMatchObject({
        total: 10,
        totalMoRetida: 100,
        moRetidaPorStatus: {
          pendente: 40,
          aguardandoProgramacao: 30,
          programado: 10,
          executada: 20,
        },
        visaoSigoPendentes: 5,
        bySapStatus: [
          { label: 'Pendente', count: 6 },
          { label: 'Resolvido', count: 4 },
        ],
        byStatus: [
          { label: 'EXECUTADA', count: 2 },
          { label: 'AGUARDANDO PROGRAMAÇÃO', count: 3 },
          { label: 'PROGRAMADO', count: 1 },
          { label: 'Status 4', count: 2 },
          { label: 'Status 99', count: 2 },
        ],
        byRegional: [
          { label: 'Norte', total: 5, concluidas: 2, pendentes: 3 },
          { label: 'Sem regional', total: 5, concluidas: 0, pendentes: 1 },
        ],
        byPartner: [
          { label: 'Parceira A', total: 6, concluidas: 2, pendentes: 4 },
          { label: 'Parceira 9', total: 4, concluidas: 0, pendentes: 0 },
        ],
        financeiroPorRegional: [
          { label: 'Norte', total: 50, concluidas: 20, pendentes: 30 },
          { label: 'Sem regional', total: 10, concluidas: 0, pendentes: 10 },
        ],
        financeiroPorParceira: [
          { label: 'Parceira A', total: 60, concluidas: 20, pendentes: 40 },
          { label: 'Parceira 9', total: 0, concluidas: 0, pendentes: 0 },
        ],
        notesDates: [
          { createdAt: new Date(2026, 0, 3), completedAt: null },
          {
            createdAt: new Date(2026, 0, 5),
            completedAt: new Date(2026, 0, 8),
          },
        ],
        notesMotivos: [[11], [1]],
        retrabalho: { notasAbertas: 4, obrasExecutadas: 7 },
      });
    });

    it('uses the current month by default and skips work counts when EXECUTADA is missing', async () => {
      prisma.notas_d5.findMany.mockResolvedValue([]);
      prisma.status.findFirst.mockResolvedValue(null);

      const result = await repository.getDashboard({});

      const period = vi.mocked(toD5NoteWhere).mock.calls[2][0].createdAt!;
      expect(period.from!.getDate()).toBe(1);
      expect(period.from!.getMonth()).toBe(new Date().getMonth());
      expect(period.from!.getFullYear()).toBe(new Date().getFullYear());
      expect(period.toExclusive).toEqual(
        new Date(period.from!.getFullYear(), period.from!.getMonth() + 1, 1),
      );
      expect(prisma.obras.count).not.toHaveBeenCalled();
      expect(result).toMatchObject({
        total: 0,
        totalMoRetida: 0,
        byStatus: [],
        byRegional: [],
        byPartner: [],
        financeiroPorRegional: [],
        financeiroPorParceira: [],
        retrabalho: { notasAbertas: 0, obrasExecutadas: 0 },
      });
    });

    it('counts completed works without optional dimension filters when none are selected', async () => {
      prisma.status.findFirst.mockResolvedValue({ id: 1 });

      await repository.getDashboard({});

      const period = vi.mocked(toD5NoteWhere).mock.calls[2][0].createdAt!;
      expect(prisma.obras.count).toHaveBeenCalledWith({
        where: {
          id_status: 1,
          data_conclusao: {
            gte: period.from!,
            lt: period.toExclusive!,
          },
        },
      });
    });
  });

  // ═══ get ════════════════════════════════════════════════════════════

  describe('get', () => {
    it('queries the notes with the domain filter, ordered by creation date, and maps each row', async () => {
      prisma.notas_d5.findMany.mockResolvedValue([{ id: 1 }, { id: 2 }]);

      const result = await repository.get(FILTER, { skip: 200, take: 200 });

      expect(toD5NoteWhere).toHaveBeenCalledWith(FILTER);
      expect(prisma.notas_d5.findMany).toHaveBeenCalledWith({
        where: WHERE,
        select: D5_NOTE_LIST_SELECT,
        orderBy: { criado_em: 'desc' },
        skip: 200,
        take: 200,
      });
      expect(toD5NoteListItem).toHaveBeenCalledTimes(2);
      expect(result).toEqual([{ listItem: 1 }, { listItem: 2 }]);
    });

    it('does not paginate when no pagination is given', async () => {
      await repository.get(FILTER);

      const args = prisma.notas_d5.findMany.mock.calls[0][0];
      expect(args).not.toHaveProperty('skip');
      expect(args).not.toHaveProperty('take');
    });

    it('returns an empty list when no note matches the filter', async () => {
      expect(await repository.get(FILTER)).toEqual([]);
      expect(toD5NoteListItem).not.toHaveBeenCalled();
    });
  });

  // ═══ getTotals ══════════════════════════════════════════════════════

  describe('getTotals', () => {
    it('counts the notes and sums the planned labor using the same filter', async () => {
      prisma.notas_d5.count.mockResolvedValue(3);
      prisma.notas_d5.aggregate.mockResolvedValue({
        _sum: { mo_planejada: 1500 },
      });

      const result = await repository.getTotals(FILTER);

      expect(toD5NoteWhere).toHaveBeenCalledTimes(1);
      expect(prisma.notas_d5.count).toHaveBeenCalledWith({ where: WHERE });
      expect(prisma.notas_d5.aggregate).toHaveBeenCalledWith({
        where: WHERE,
        _sum: { mo_planejada: true },
      });
      expect(result).toEqual({ total: 3, totalMoRetida: 1500 });
    });

    it('returns zero planned labor when the sum is null', async () => {
      const result = await repository.getTotals(FILTER);

      expect(result).toEqual({ total: 0, totalMoRetida: 0 });
    });

    it('converts a decimal sum to a number', async () => {
      prisma.notas_d5.count.mockResolvedValue(1);
      prisma.notas_d5.aggregate.mockResolvedValue({
        _sum: { mo_planejada: { toString: () => '123.45' } },
      });

      const result = await repository.getTotals(FILTER);

      expect(result.totalMoRetida).toBe(123.45);
    });
  });

  // ═══ getById ════════════════════════════════════════════════════════

  describe('getById', () => {
    it('loads the note with the detail select and maps it', async () => {
      prisma.notas_d5.findUnique.mockResolvedValue({ id: 10 });

      const result = await repository.getById(10);

      expect(prisma.notas_d5.findUnique).toHaveBeenCalledWith({
        where: { id: 10 },
        select: D5_NOTE_BY_ID_SELECT,
      });
      expect(result).toEqual({ detail: 10 });
    });

    it('returns null without mapping when the note does not exist', async () => {
      prisma.notas_d5.findUnique.mockResolvedValue(null);

      expect(await repository.getById(10)).toBeNull();
      expect(toD5NoteDetail).not.toHaveBeenCalled();
    });
  });

  // ═══ update ═════════════════════════════════════════════════════════

  describe('update', () => {
    it('updates the note with the mapped columns', async () => {
      await repository.update(10, UPDATE_DATA, MODIFYING_USER_ID);

      expect(toD5NoteUpdateInput).toHaveBeenCalledWith(
        UPDATE_DATA,
        MODIFYING_USER_ID,
      );
      expect(prisma.notas_d5.update).toHaveBeenCalledWith({
        where: { id: 10 },
        data: { descricao: 'nova', id_usuario: 7 },
      });
    });

    it('translates P2025 into NotFoundError', async () => {
      prisma.notas_d5.update.mockRejectedValue(prismaError('P2025'));

      const promise = repository.update(10, UPDATE_DATA, MODIFYING_USER_ID);

      await expect(promise).rejects.toBeInstanceOf(NotFoundError);
      await expect(promise).rejects.toThrow('Nota D5 não encontrada.');
    });

    it('translates P2003 into ValidationError', async () => {
      prisma.notas_d5.update.mockRejectedValue(prismaError('P2003'));

      const promise = repository.update(10, UPDATE_DATA, MODIFYING_USER_ID);

      await expect(promise).rejects.toBeInstanceOf(ValidationError);
      await expect(promise).rejects.toThrow('Parceira ou status inexistente.');
    });

    it('rethrows other known Prisma errors unchanged', async () => {
      const error = prismaError('P2002');
      prisma.notas_d5.update.mockRejectedValue(error);

      await expect(
        repository.update(10, UPDATE_DATA, MODIFYING_USER_ID),
      ).rejects.toBe(error);
    });

    it('rethrows non-Prisma errors unchanged', async () => {
      const error = new Error('connection lost');
      prisma.notas_d5.update.mockRejectedValue(error);

      await expect(
        repository.update(10, UPDATE_DATA, MODIFYING_USER_ID),
      ).rejects.toBe(error);
    });
  });
});
