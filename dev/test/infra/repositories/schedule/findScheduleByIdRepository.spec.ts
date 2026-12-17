import { WorkSchedule } from 'src/domain/entities/schedules/workSchedule.entity';
import { Prisma } from 'src/infra/generated/prisma/client';
import { FindScheduleByIdToDomain } from 'src/infra/mappers/works/schedule/findScheduleById.mapper';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { FindScheduleByIdRepository } from 'src/infra/repositories/works/schedule/findScheduleByIdRepository';
import { SCHEDULE_SNAPSHOT_SELECT, ScheduleSnapshotRow } from 'src/infra/types';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
// ⚠ Ajuste os caminhos abaixo ao seu projeto

// ─── Mock do mapper (hoisted pelo Vitest) ─────────────────────────────
vi.mock(
  'src/infra/mappers/works/schedule/findScheduleById.mapper',
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import('src/infra/mappers/works/schedule/findScheduleById.mapper')
      >();
    return {
      ...actual,
      FindScheduleByIdToDomain: vi.fn(actual.FindScheduleByIdToDomain),
    };
  },
);

const toDomainMock = vi.mocked(FindScheduleByIdToDomain);

// ─── Fixtures ─────────────────────────────────────────────────────────
const SCHEDULE_ID = 42;
const START_TIME = new Date('2026-11-18T14:00:00Z');
const FINISH_TIME = new Date('2026-11-18T17:00:00Z');
const DATA_PROG = new Date('2026-11-18');
const LEGACY_NUM_DP = '0'.repeat(24);

/** Linha completa, igual à que o Prisma devolve com o SCHEDULE_SNAPSHOT_SELECT. */
const makeRow = (
  overrides: Partial<ScheduleSnapshotRow> = {},
): ScheduleSnapshotRow => ({
  id: SCHEDULE_ID,
  id_obra: 7,
  id_status_programacao: 3,
  data_prog: DATA_PROG,
  hora_ini: START_TIME,
  hora_ter: FINISH_TIME,
  prog: 50,
  exec: null,
  num_dp: '12345678-123456789121',
  equip_desligado: null,
  equipe_linha_viva: 1,
  equipe_linha_morta: 0,
  equipe_regularizacao: 0,
  tipo_servico: 'dp + lv',
  observacao_programacao: null,
  reprovada: false,
  ...overrides,
});

const row = makeRow();

/**
 * Instância devolvida pelo mapper mockado.
 * É propositadamente diferente do resultado do mapper real
 * (sem numDp/serviceType), para o toBe() provar que veio do mock.
 */
const scheduleState = WorkSchedule.restore({
  id: SCHEDULE_ID,
  workId: 7,
  statusId: 3,
  dataProg: DATA_PROG,
  startTime: START_TIME,
  finishTime: FINISH_TIME,
  prog: 50,
  rejected: false,
});

const makeClient = () => ({
  programacoes: { findUnique: vi.fn() },
});

// ─── Suite ────────────────────────────────────────────────────────────
describe('FindScheduleByIdRepository', () => {
  let actualMapper: typeof import('src/infra/mappers/works/schedule/findScheduleById.mapper');
  let prisma: ReturnType<typeof makeClient>;
  let tx: ReturnType<typeof makeClient>;
  let repository: FindScheduleByIdRepository;

  beforeAll(async () => {
    actualMapper = await vi.importActual<
      typeof import('src/infra/mappers/works/schedule/findScheduleById.mapper')
    >('src/infra/mappers/works/schedule/findScheduleById.mapper');
  });

  beforeEach(() => {
    // Só limpa: cada describe define a implementação de que precisa
    toDomainMock.mockReset();

    prisma = makeClient();
    tx = makeClient();
    repository = new FindScheduleByIdRepository(
      prisma as unknown as PrismaService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks(); // repõe os spyOn de WorkSchedule.create/restore
  });

  // ─── Comportamento do repositório (mapper isolado) ──────────────────
  describe('findById', () => {
    beforeEach(() => {
      toDomainMock.mockImplementation(() => scheduleState);
    });

    it('queries the default client with the schedule select when no transaction is given', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(row);

      await repository.findById(SCHEDULE_ID);

      expect(prisma.programacoes.findUnique).toHaveBeenCalledWith({
        where: { id: SCHEDULE_ID },
        select: SCHEDULE_SNAPSHOT_SELECT,
      });
      expect(tx.programacoes.findUnique).not.toHaveBeenCalled();
    });

    it('uses the transaction client when one is given', async () => {
      tx.programacoes.findUnique.mockResolvedValue(row);

      const result = await repository.findById(
        SCHEDULE_ID,
        tx as unknown as Prisma.TransactionClient,
      );

      expect(tx.programacoes.findUnique).toHaveBeenCalledWith({
        where: { id: SCHEDULE_ID },
        select: SCHEDULE_SNAPSHOT_SELECT,
      });
      expect(prisma.programacoes.findUnique).not.toHaveBeenCalled();
      expect(result).toBe(scheduleState);
    });

    it('maps the row to the domain entity', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(row);

      const result = await repository.findById(SCHEDULE_ID);

      expect(toDomainMock).toHaveBeenCalledTimes(1);
      expect(toDomainMock).toHaveBeenCalledWith(row);
      expect(result).toBe(scheduleState);
    });

    it('returns null without mapping when the schedule does not exist', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(null);

      const result = await repository.findById(SCHEDULE_ID);

      expect(result).toBeNull();
      expect(toDomainMock).not.toHaveBeenCalled();
    });

    it('returns null when the schedule does not exist inside a transaction', async () => {
      tx.programacoes.findUnique.mockResolvedValue(null);

      const result = await repository.findById(
        SCHEDULE_ID,
        tx as unknown as Prisma.TransactionClient,
      );

      expect(result).toBeNull();
      expect(toDomainMock).not.toHaveBeenCalled();
    });

    it('propagates database errors without mapping', async () => {
      const error = new Error('connection lost');
      prisma.programacoes.findUnique.mockRejectedValue(error);

      await expect(repository.findById(SCHEDULE_ID)).rejects.toBe(error);
      expect(toDomainMock).not.toHaveBeenCalled();
    });
  });

  // ─── Reconstituição com o mapper real (sem validação na leitura) ────
  describe('findById — restoring persisted state', () => {
    beforeEach(() => {
      toDomainMock.mockImplementation(actualMapper.FindScheduleByIdToDomain);
    });

    it('restores the entity through WorkSchedule.restore, never through create', async () => {
      const restoreSpy = vi.spyOn(WorkSchedule, 'restore');
      const createSpy = vi.spyOn(WorkSchedule, 'create');
      prisma.programacoes.findUnique.mockResolvedValue(row);

      const result = await repository.findById(SCHEDULE_ID);

      expect(result).toBeInstanceOf(WorkSchedule);
      expect(restoreSpy).toHaveBeenCalledTimes(1);
      expect(createSpy).not.toHaveBeenCalled();
    });

    it('maps the persisted columns to the entity fields', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(row);

      const result = await repository.findById(SCHEDULE_ID);

      expect(result).toMatchObject({
        id: SCHEDULE_ID,
        workId: 7,
        statusId: 3,
        prog: 50,
        lvTeam: 1,
        lmTeam: 0,
        regulTeam: 0,
        numDp: '12345678-123456789121',
        serviceType: 'dp + lv',
        rejected: false,
      });
      expect(result?.dataProg).toEqual(DATA_PROG);
      expect(result?.startTime).toEqual(START_TIME);
      expect(result?.finishTime).toEqual(FINISH_TIME);
    });

    it('converts nullable columns to undefined', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(
        makeRow({
          exec: null,
          num_dp: null,
          observacao_programacao: null,
          tipo_servico: null,
        }),
      );

      const result = await repository.findById(SCHEDULE_ID);

      expect(result?.exec).toBeUndefined();
      expect(result?.numDp).toBeUndefined();
      expect(result?.observation).toBeUndefined();
      expect(result?.serviceType).toBeUndefined();
    });

    it('loads a legacy schedule with an invalid DP/BRA without throwing', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(
        makeRow({ num_dp: LEGACY_NUM_DP, tipo_servico: 'dp + lv' }),
      );

      const result = await repository.findById(SCHEDULE_ID);

      expect(result).toBeInstanceOf(WorkSchedule);
      expect(result?.numDp).toBe(LEGACY_NUM_DP);
    });

    it('keeps the business rule: the legacy schedule still fails on confirmation', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(
        makeRow({ num_dp: LEGACY_NUM_DP, tipo_servico: 'dp + lv' }),
      );

      const result = await repository.findById(SCHEDULE_ID);

      expect(() => result!.requireDpNumber()).toThrow();
    });

    it('still rejects an invalid DP/BRA when the loaded schedule is changed', async () => {
      prisma.programacoes.findUnique.mockResolvedValue(
        makeRow({ num_dp: LEGACY_NUM_DP, tipo_servico: 'dp + lv' }),
      );

      const result = await repository.findById(SCHEDULE_ID);

      expect(() =>
        result!.withChanges({ numDp: '1234567-123456789121' }),
      ).toThrow('Número do DP deve conter exatamente 8 dígitos');
      expect(() =>
        result!.withChanges({ numDp: '12345678-123456789121' }),
      ).not.toThrow();
    });
  });
});
