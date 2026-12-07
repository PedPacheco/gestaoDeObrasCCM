import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { MonitoringFilter } from 'src/domain/types';
import {
  avanca_parceiro_monitoramento,
  Prisma,
} from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { AdvancePartnerRepository } from 'src/infra/repositories/advancePartnerRepository';
import { CreateAdvancePartnerMonitoringDTO } from 'src/interface/dtos/advancePartnerDTO';
import type { Mocked } from 'vitest';

const getSqlString = (query: any): string => {
  if (typeof query === 'string') return query;
  if (query?.sql) return query.sql;
  if (query?.text) return query.text;
  return String(query);
};

const SCHEMA = 'schema_teste';

const CREATED_AT = new Date('2026-12-01T10:00:00.000Z');

const makeMonitoringRow = (
  overrides: Partial<avanca_parceiro_monitoramento> = {},
): avanca_parceiro_monitoramento => ({
  id: 1,
  id_parceira: 10,
  ano_referencia: 2026,
  mes_referencia: 11,

  proc_num_semanas_prog: new Prisma.Decimal('4.00'),
  proc_aderencia_elim_restr: new Prisma.Decimal('85.50'),
  proc_aderencia_prog: new Prisma.Decimal('90.25'),
  prazo_aderencia_exec: new Prisma.Decimal('75.75'),
  prazo_multas: new Prisma.Decimal('15000.50'),
  prazo_backlog_vencidas: 12,
  retr_tempo_resol_d5: 5,
  retr_backlog_d5_qtd: 30,
  retr_backlog_d5_valor: new Prisma.Decimal('25000.99'),
  retr_taxa: new Prisma.Decimal('3.50'),
  wpa_ociosidade: 45,
  wpa_tms_saida_base: 31,
  wpa_ocupacao: new Prisma.Decimal('80.10'),
  wpa_aderencia_disp: new Prisma.Decimal('95.00'),
  cli_entrada_reclamacoes: 20,
  cli_reclamacoes_fora_prazo: new Prisma.Decimal('10.01'),
  cli_procedencia_reclamacoes: new Prisma.Decimal('15.15'),

  proc_reflexao: 'proc text',
  prazo_reflexao: 'prazo text',
  retr_reflexao: 'retr text',
  wpa_reflexao: 'wpa text',
  cli_reflexao: 'cli text',

  criado_em: CREATED_AT,
  ...overrides,
});

const makeMonitoringDto = (
  overrides: Partial<CreateAdvancePartnerMonitoringDTO> = {},
): CreateAdvancePartnerMonitoringDTO =>
  ({
    idParceira: 10,
    anoReferencia: 2026,
    mesReferencia: 11,
    procNumSemanasProg: 1,
    procAderenciaElimRestr: 2,
    procAderenciaProg: 3,
    prazoAderenciaExec: 4,
    prazoMultas: 5,
    prazoBacklogVencidas: 6,
    retrTempoResolD5: 7,
    retrBacklogD5Qtd: 8,
    retrBacklogD5Valor: 9,
    retrTaxa: 10,
    wpaOciosidade: 11,
    wpaTmsSaidaBase: 12,
    wpaOcupacao: 13,
    wpaAderenciaDisp: 14,
    cliEntradaReclamacoes: 15,
    cliReclamacoesForaPrazo: 16,
    cliProcedenciaReclamacoes: 17,
    procReflexao: 'proc',
    prazoReflexao: 'prazo',
    retrReflexao: 'retr',
    wpaReflexao: 'wpa',
    cliReflexao: 'cli',
    ...overrides,
  }) as CreateAdvancePartnerMonitoringDTO;

const EXPECTED_COLUMNS = {
  proc_num_semanas_prog: 1,
  proc_aderencia_elim_restr: 2,
  proc_aderencia_prog: 3,
  prazo_aderencia_exec: 4,
  prazo_multas: 5,
  prazo_backlog_vencidas: 6,
  retr_tempo_resol_d5: 7,
  retr_backlog_d5_qtd: 8,
  retr_backlog_d5_valor: 9,
  retr_taxa: 10,
  wpa_ociosidade: 11,
  wpa_tms_saida_base: 12,
  wpa_ocupacao: 13,
  wpa_aderencia_disp: 14,
  cli_entrada_reclamacoes: 15,
  cli_reclamacoes_fora_prazo: 16,
  cli_procedencia_reclamacoes: 17,
  proc_reflexao: 'proc',
  prazo_reflexao: 'prazo',
  retr_reflexao: 'retr',
  wpa_reflexao: 'wpa',
  cli_reflexao: 'cli',
};

const makePrismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(`Prisma error ${code}`, {
    code,
    clientVersion: 'test',
  });

describe('AdvancePartnerRepository', () => {
  let repository: AdvancePartnerRepository;
  let prismaService: Mocked<PrismaService>;

  const mockPrismaService = {
    $queryRaw: vi.fn(),
    avanca_parceiro_indicadores: {
      findFirst: vi.fn(),
    },
    avanca_parceiro_monitoramento: {
      findMany: vi.fn(),
      upsert: vi.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdvancePartnerRepository,
        DbSchema,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: ConfigService,
          // Função normal (não vi.fn) para não ser apagada pelo vi.resetAllMocks()
          useValue: { getOrThrow: () => SCHEMA },
        },
      ],
    }).compile();

    repository = module.get<AdvancePartnerRepository>(AdvancePartnerRepository);
    prismaService = module.get(PrismaService);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.resetAllMocks();
  });

  describe('getRestrictionsAdvancePartner', () => {
    it('should execute query without filters', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getRestrictionsAdvancePartner({} as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain(`FROM ${SCHEMA}.exportacao_programacoes_obras`);

      expect(query).toContain(
        'status_programacao IS NULL OR UPPER(TRIM(status_programacao))',
      );

      expect(query).not.toContain('data_prog BETWEEN');
      expect(query).not.toContain('regional IN');
      expect(query).not.toContain('parceira IN');
    });

    it('should apply all filters correctly', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getRestrictionsAdvancePartner({
        dataInicial: new Date('2024-01-01'),
        dataFinal: new Date('2024-01-31'),
        idRegional: [1],
        idParceira: [2],
        responsabilidade: 'Edp',
      } as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain('data_prog BETWEEN');
      expect(query).toContain('regional IN');
      expect(query).toContain('parceira IN');
      expect(query).toContain('AND nome_do_responsavel_execucao');
    });
  });

  describe('getGripPartner', () => {
    it('should execute query without filters', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getGripPartner({} as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain(`FROM ${SCHEMA}.exportacao_programacoes_obras`);

      expect(query).toContain('WHEN exec IS NULL');

      expect(query).not.toContain('data_prog BETWEEN');
      expect(query).not.toContain('regional IN');
      expect(query).not.toContain('parceira IN');
    });

    it('should apply all filters correctly', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getGripPartner({
        dataInicial: new Date('2024-01-01'),
        dataFinal: new Date('2024-01-31'),
        idRegional: [1],
        idParceira: [2],
        responsabilidade: 'Edp',
      } as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain('data_prog BETWEEN');
      expect(query).toContain('regional IN');
      expect(query).toContain('parceira IN');
      expect(query).toContain('AND nome_do_responsavel_execucao');
    });

    it('should return query result correctly', async () => {
      const mockResponse = [
        {
          semana: '01/2025',
          total: 10,
          executada: 8,
          executada_parcial: 1,
          nao_executada: 1,
          nao_informada: 0,
        },
      ];

      prismaService.$queryRaw.mockResolvedValueOnce(mockResponse);

      const result = await repository.getGripPartner({} as any);

      expect(result).toEqual(mockResponse);
    });
  });

  describe('getReaschedulingReasons', () => {
    it('should execute query without filters', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getReaschedulingReasons({} as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain(`FROM ${SCHEMA}.exportacao_programacoes_obras`);

      expect(query).toContain('restricao_execucao AS motivo');

      expect(query).toContain('nome_do_responsavel_execucao AS responsavel');

      expect(query).toContain('status_programacao IS NULL');

      expect(query).not.toContain('data_prog BETWEEN');
      expect(query).not.toContain('regional IN');
      expect(query).not.toContain('parceira IN');
    });

    it('should apply all filters correctly', async () => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);

      await repository.getReaschedulingReasons({
        dataInicial: new Date('2024-01-01'),
        dataFinal: new Date('2024-01-31'),
        idRegional: [1],
        idParceira: [2],
        responsabilidade: 'Edp',
      } as any);

      const query = getSqlString(prismaService.$queryRaw.mock.calls[0][0]);

      expect(query).toContain('data_prog BETWEEN');
      expect(query).toContain('regional IN');
      expect(query).toContain('parceira IN');
      expect(query).toContain('AND nome_do_responsavel_execucao');
    });

    it('should return query result correctly', async () => {
      const mockResponse = [
        {
          data_prog: new Date('2024-01-01'),
          ovnota: '123',
          motivo: 'Falta material',
          id_obra: 234,
          mo_nao_executada: 5,
          observacao_execucao: 'Observação teste',
          responsavel: 'João da Silva',
        },
      ];

      prismaService.$queryRaw.mockResolvedValueOnce(mockResponse);

      const result = await repository.getReaschedulingReasons({} as any);

      expect(result).toEqual(mockResponse);
    });
  });

  describe('getSparklinesByPartner', () => {
    it('should execute both queries without filters', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await repository.getSparklinesByPartner({} as any);

      expect(prismaService.$queryRaw).toHaveBeenCalledTimes(2);

      const aderenciaQuery = getSqlString(
        prismaService.$queryRaw.mock.calls[0][0],
      );

      const eliminacaoQuery = getSqlString(
        prismaService.$queryRaw.mock.calls[1][0],
      );

      expect(aderenciaQuery).toContain(
        `FROM ${SCHEMA}.exportacao_programacoes_obras`,
      );

      expect(aderenciaQuery).toContain('SUM(CASE');
      expect(aderenciaQuery).toContain('executada');

      expect(eliminacaoQuery).toContain('has_restricao');
      expect(eliminacaoQuery).toContain('sem_restricao');

      expect(aderenciaQuery).not.toContain('data_prog BETWEEN');
      expect(aderenciaQuery).not.toContain('regional IN');
      expect(aderenciaQuery).not.toContain('parceira IN');

      expect(eliminacaoQuery).not.toContain('data_prog BETWEEN');
      expect(eliminacaoQuery).not.toContain('regional IN');
      expect(eliminacaoQuery).not.toContain('parceira IN');
    });

    it('should apply all filters correctly to both queries', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await repository.getSparklinesByPartner({
        dataInicial: new Date('2024-01-01'),
        dataFinal: new Date('2024-01-31'),
        idRegional: [1],
        idParceira: [2],
        responsabilidade: 'Edp',
      } as any);

      const aderenciaQuery = getSqlString(
        prismaService.$queryRaw.mock.calls[0][0],
      );

      const eliminacaoQuery = getSqlString(
        prismaService.$queryRaw.mock.calls[1][0],
      );

      expect(aderenciaQuery).toContain('data_prog BETWEEN');
      expect(aderenciaQuery).toContain('regional IN');
      expect(aderenciaQuery).toContain('parceira IN');
      expect(aderenciaQuery).toContain('AND nome_do_responsavel_execucao');

      expect(eliminacaoQuery).toContain('data_prog BETWEEN');
      expect(eliminacaoQuery).toContain('regional IN');
      expect(eliminacaoQuery).toContain('parceira IN');
      expect(eliminacaoQuery).toContain('AND nome_do_responsavel_execucao');
    });

    it('should return aderencia and eliminacao query results correctly', async () => {
      const aderenciaMock = [
        {
          parceira: 'Parceira A',
          semana: '18/05/2026',
          total: 10,
          executada: 8,
        },
      ];

      const eliminacaoMock = [
        {
          parceira: 'Parceira A',
          semana: '18/05/2026',
          total: 10,
          sem_restricao: 7,
        },
      ];

      prismaService.$queryRaw
        .mockResolvedValueOnce(aderenciaMock)
        .mockResolvedValueOnce(eliminacaoMock);

      const result = await repository.getSparklinesByPartner({} as any);

      expect(result).toEqual({
        aderencia: aderenciaMock,
        eliminacao: eliminacaoMock,
      });
    });

    it('should contain grouping by partner and week', async () => {
      prismaService.$queryRaw
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      await repository.getSparklinesByPartner({} as any);

      const aderenciaQuery = getSqlString(
        prismaService.$queryRaw.mock.calls[0][0],
      );

      expect(aderenciaQuery).toContain('GROUP BY parceira');
      expect(aderenciaQuery).toContain(
        '(data_prog - EXTRACT(DOW FROM data_prog)::integer)',
      );
    });
  });

  describe('getWeeksByPartner', () => {
    // Normaliza os espaços e as quebras de linha, para que os testes não dependam da indentação da SQL
    const normalize = (sql: string) => sql.replace(/\s+/g, ' ').trim();

    const executeAndGetQuery = async (filters: any = {}) => {
      prismaService.$queryRaw.mockResolvedValueOnce([]);
      await repository.getWeeksByPartner(filters);
      return normalize(getSqlString(prismaService.$queryRaw.mock.calls[0][0]));
    };

    it('should execute query without filters', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain('WITH semana_equipes AS');
      expect(query).toContain('cap_mes AS');
      expect(query).toContain('semana_com_cap AS');
      expect(query).toContain('equipes_alocadas');
      expect(query).toContain('equipes_disponiveis');
      expect(query).toContain(
        'equipes_alocadas::float / equipes_disponiveis >= 0.7',
      );
      expect(query).not.toContain('regional IN');
      expect(query).not.toContain('parceira IN');
    });

    it('should declare WITH only once and not use removed CTEs', async () => {
      const query = await executeAndGetQuery();

      expect(query.match(/\bWITH\b/g)).toHaveLength(1);
      expect(query).not.toContain('cap_por_mes');
      expect(query).not.toContain('semana_atual AS');
    });

    it('should apply regional and partner filters correctly', async () => {
      const query = await executeAndGetQuery({
        idRegional: [1],
        idParceira: [2],
      });

      expect(query).toContain('regional IN');
      expect(query).toContain('parceira IN');
    });

    it('should return query result correctly', async () => {
      const mockResponse = [{ parceira: 'Parceira A', semanas: 5 }];
      prismaService.$queryRaw.mockResolvedValueOnce(mockResponse);

      const result = await repository.getWeeksByPartner({} as any);

      expect(result).toEqual(mockResponse);
    });

    it('should filter programming from the current week onwards', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain(
        'data_prog >= (CURRENT_DATE - EXTRACT(DOW FROM CURRENT_DATE)::integer)::date',
      );
      expect(query).not.toContain("DATE_TRUNC('year', CURRENT_DATE)");
      // The date filter moved to the WHERE clause; it is no longer inside COUNT ... FILTER
      expect(query).not.toContain(
        'semana_inicio >= (CURRENT_DATE - EXTRACT(DOW FROM CURRENT_DATE)::integer)::date',
      );
    });

    it('should unpivot capacity by year and month', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain('CROSS JOIN LATERAL (VALUES');
      expect(query).toContain('(1, ce.jan)');
      expect(query).toContain('(10, ce."out")');
      expect(query).toContain('(12, ce.dez)');
      expect(query).toContain('AS v(mes, cap)');
      expect(query).toContain('SUM(COALESCE(v.cap, 0)) * 5 AS cap');
      expect(query).toContain("ce.ano >= TO_CHAR(CURRENT_DATE, 'YYYY')");
      expect(query).toContain('GROUP BY t.turma, ce.ano, v.mes');
    });

    it('should join capacity by partner, year and month of the week', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain('c.parceira = s.parceira');
      expect(query).toContain("c.ano = TO_CHAR(s.semana_inicio, 'YYYY')");
      expect(query).toContain(
        'c.mes = EXTRACT(MONTH FROM s.semana_inicio)::integer',
      );
      expect(query).toContain('COALESCE(c.cap, 0) AS equipes_disponiveis');
      expect(query).not.toContain('CASE EXTRACT(MONTH FROM s.semana_inicio)');
    });

    it('should cast semanas to int', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain(') + 1)::int AS semanas');
    });

    it('should exclude rejected and rescheduled programming', async () => {
      const query = await executeAndGetQuery();

      expect(query).toContain(
        "(status_programacao IS NULL OR UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROG. PREVISTA'))",
      );
    });
  });

  // ─── Monitoring (Prisma Client) ──────────────────────────────────

  describe('getIndicatorsAdvancePartner', () => {
    const { findFirst } = mockPrismaService.avanca_parceiro_indicadores;

    it('fetches the most recent config ordered by id desc', async () => {
      findFirst.mockResolvedValue({ id: 3 });

      await repository.getIndicatorsAdvancePartner();

      expect(findFirst).toHaveBeenCalledTimes(1);
      expect(findFirst).toHaveBeenCalledWith({ orderBy: { id: 'desc' } });
    });

    it('returns the config unchanged', async () => {
      const config = {
        id: 3,
        baseline_prazo_multas: new Prisma.Decimal('1000.00'),
        meta_prazo_multas: new Prisma.Decimal('800.00'),
      };
      findFirst.mockResolvedValue(config);

      await expect(repository.getIndicatorsAdvancePartner()).resolves.toBe(
        config,
      );
    });

    it('returns null when there is no config', async () => {
      findFirst.mockResolvedValue(null);

      await expect(
        repository.getIndicatorsAdvancePartner(),
      ).resolves.toBeNull();
    });

    it('does not use raw queries', async () => {
      findFirst.mockResolvedValue(null);

      await repository.getIndicatorsAdvancePartner();

      expect(mockPrismaService.$queryRaw).not.toHaveBeenCalled();
    });

    it('propagates database errors', async () => {
      findFirst.mockRejectedValue(new Error('db down'));

      await expect(repository.getIndicatorsAdvancePartner()).rejects.toThrow(
        'db down',
      );
    });
  });

  describe('getLatestMonitoringAdvancePartner', () => {
    const { findMany } = mockPrismaService.avanca_parceiro_monitoramento;

    const ORDER_BY = [{ ano_referencia: 'asc' }, { mes_referencia: 'asc' }];

    it('queries with an empty AND when no filters are provided', async () => {
      findMany.mockResolvedValue([]);

      await repository.getLatestMonitoringAdvancePartner({});

      expect(findMany).toHaveBeenCalledTimes(1);
      expect(findMany).toHaveBeenCalledWith({
        where: { AND: [] },
        orderBy: ORDER_BY,
      });
    });

    it('translates the filter into reference year/month conditions', async () => {
      findMany.mockResolvedValue([]);
      const filter: MonitoringFilter = {
        start: { ano: 2025, mes: 11 },
        end: { ano: 2026, mes: 2 },
        partnerId: [10, 20],
      };

      await repository.getLatestMonitoringAdvancePartner(filter);

      expect(findMany).toHaveBeenCalledWith({
        where: {
          AND: [
            {
              OR: [
                { ano_referencia: { gt: 2025 } },
                { ano_referencia: 2025, mes_referencia: { gte: 11 } },
              ],
            },
            {
              OR: [
                { ano_referencia: { lt: 2026 } },
                { ano_referencia: 2026, mes_referencia: { lte: 2 } },
              ],
            },
            { id_parceira: { in: [10, 20] } },
          ],
        },
        orderBy: ORDER_BY,
      });
    });

    it('no longer filters by criado_em', async () => {
      findMany.mockResolvedValue([]);

      await repository.getLatestMonitoringAdvancePartner({
        start: { ano: 2026, mes: 1 },
        end: { ano: 2026, mes: 12 },
      });

      const [args] = findMany.mock.calls[0];
      expect(JSON.stringify(args)).not.toContain('criado_em');
    });

    it('maps the rows to the camelCase domain entity', async () => {
      findMany.mockResolvedValue([makeMonitoringRow()]);

      const [result] = await repository.getLatestMonitoringAdvancePartner({});

      expect(result).toEqual({
        id: 1,
        partnerId: 10,
        referenceYear: 2026,
        referenceMonth: 11,
        processScheduledWeeks: 4,
        processScheduleAdherence: 90.25,
        processConstraintRemovalAdherence: 85.5,
        processReflection: 'proc text',
        deadlineExecutionAdherence: 75.75,
        deadlineFines: 15000.5,
        deadlineOverdueBacklog: 12,
        deadlineReflection: 'prazo text',
        reworkD5ResolutionTime: 5,
        reworkD5BacklogQuantity: 30,
        reworkD5BacklogValue: 25000.99,
        reworkRate: 3.5,
        reworkReflection: 'retr text',
        wpaIdleTime: 45,
        wpaBaseDepartureTime: 31,
        wpaOccupancy: 80.1,
        wpaAvailabilityAdherence: 95,
        wpaReflection: 'wpa text',
        customerComplaintsReceived: 20,
        customerOverdueComplaints: 10.01,
        customerComplaintsValidity: 15.15,
        customerReflection: 'cli text',
        createdAt: CREATED_AT,
      });
    });

    it('returns no Prisma Decimal instances', async () => {
      findMany.mockResolvedValue([makeMonitoringRow()]);

      const [result] = await repository.getLatestMonitoringAdvancePartner({});

      Object.values(result).forEach((v) =>
        expect(v).not.toBeInstanceOf(Prisma.Decimal),
      );
    });

    it('keeps the order returned by the database', async () => {
      findMany.mockResolvedValue([
        makeMonitoringRow({ id: 1, mes_referencia: 9 }),
        makeMonitoringRow({ id: 2, mes_referencia: 10 }),
        makeMonitoringRow({ id: 3, mes_referencia: 11 }),
      ]);

      const result = await repository.getLatestMonitoringAdvancePartner({});

      expect(result.map((m) => m.id)).toEqual([1, 2, 3]);
    });

    it('returns an empty list when there are no rows', async () => {
      findMany.mockResolvedValue([]);

      await expect(
        repository.getLatestMonitoringAdvancePartner({}),
      ).resolves.toEqual([]);
    });

    it('propagates database errors', async () => {
      findMany.mockRejectedValue(new Error('db down'));

      await expect(
        repository.getLatestMonitoringAdvancePartner({}),
      ).rejects.toThrow('db down');
    });
  });

  describe('upsertIndicators', () => {
    const { upsert } = mockPrismaService.avanca_parceiro_monitoramento;

    const KEY = { id_parceira: 10, ano_referencia: 2026, mes_referencia: 11 };

    it('upserts by the unique partner/period key', async () => {
      upsert.mockResolvedValue(makeMonitoringRow());

      await repository.upsertIndicators(makeMonitoringDto());

      expect(upsert).toHaveBeenCalledTimes(1);
      expect(upsert).toHaveBeenCalledWith({
        where: { uk_parceira_periodo: KEY },
        update: EXPECTED_COLUMNS,
        create: { ...KEY, ...EXPECTED_COLUMNS },
      });
    });

    it('does not change the key columns on update', async () => {
      upsert.mockResolvedValue(makeMonitoringRow());

      await repository.upsertIndicators(makeMonitoringDto());

      const [{ update }] = upsert.mock.calls[0];
      expect(update).not.toHaveProperty('id_parceira');
      expect(update).not.toHaveProperty('ano_referencia');
      expect(update).not.toHaveProperty('mes_referencia');
    });

    it('uses the partner and period from the DTO', async () => {
      upsert.mockResolvedValue(makeMonitoringRow());

      await repository.upsertIndicators(
        makeMonitoringDto({
          idParceira: 3,
          anoReferencia: 2025,
          mesReferencia: 1,
        }),
      );

      const key = { id_parceira: 3, ano_referencia: 2025, mes_referencia: 1 };
      const [args] = upsert.mock.calls[0];
      expect(args.where).toEqual({ uk_parceira_periodo: key });
      expect(args.create).toMatchObject(key);
    });

    it('sends the reflections as received (normalisation belongs to the service)', async () => {
      upsert.mockResolvedValue(makeMonitoringRow());

      await repository.upsertIndicators(
        makeMonitoringDto({ procReflexao: '  text  ' }),
      );

      const [{ update }] = upsert.mock.calls[0];
      expect(update.proc_reflexao).toBe('  text  ');
    });

    it('resolves to undefined instead of returning the row', async () => {
      upsert.mockResolvedValue(makeMonitoringRow());

      await expect(
        repository.upsertIndicators(makeMonitoringDto()),
      ).resolves.toBeUndefined();
    });

    it.each(['P2002', 'P2003', 'P2020'])(
      'rethrows Prisma %s unchanged (mapping is done by the service)',
      async (code) => {
        const error = makePrismaError(code);
        upsert.mockRejectedValue(error);

        await expect(
          repository.upsertIndicators(makeMonitoringDto()),
        ).rejects.toBe(error);
      },
    );
  });
});
