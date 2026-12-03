import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { AdvancePartnerRepository } from 'src/infra/repositories/advancePartnerRepository';
import type { Mocked } from 'vitest';

const getSqlString = (query: any): string => {
  if (typeof query === 'string') return query;
  if (query?.sql) return query.sql;
  if (query?.text) return query.text;
  return String(query);
};

const SCHEMA = 'schema_teste';

describe('AdvancePartnerRepository', () => {
  let repository: AdvancePartnerRepository;
  let prismaService: Mocked<PrismaService>;

  const mockPrismaService = {
    $queryRaw: vi.fn(),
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
          ovnota: '123',
          motivo: 'Falta material',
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
});
