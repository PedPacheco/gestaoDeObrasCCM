import moment from 'moment';
import { Prisma, programacoes } from 'src/infra/generated/prisma/client';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { GetMonthlySummaryRepository } from 'src/infra/repositories/works/schedule/getMonthlySummaryRepository';
import { GetMonthlySummaryDTO } from 'src/interface/dtos/scheduleDTO';

import { Test } from '@nestjs/testing';

describe('GetMonthlySummary', () => {
  let prisma: PrismaService;
  let getMonthlySummaryRepository: GetMonthlySummaryRepository;

  const filtersNotDefined: GetMonthlySummaryDTO = {
    dataFinal: '30/11/2024',
    dataInicial: '01/11/2024',
    idGrupo: undefined,
    idParceira: undefined,
    idRegional: undefined,
    idTipo: undefined,
  };

  const filters: GetMonthlySummaryDTO = {
    dataFinal: '30/11/2024',
    dataInicial: '01/11/2024',
    idGrupo: [1],
    idParceira: [2],
    idRegional: [3],
    idTipo: [4],
  };

  const prismaMock = {
    programacoes: {
      findMany: vi.fn(),
    },
    obras: {
      findMany: vi.fn(),
    },
    valores_contratos: {
      findMany: vi.fn(),
    },
  };

  const mockGetSummaryResponse = [
    {
      data_prog: moment.utc('2024-11-01').toDate(),
      prog: 100,
      exec: null,
      obras: {
        mo_final: null,
        mo_planejada: 3058,
      },
    } as unknown as programacoes,
    {
      data_prog: moment.utc('2024-11-02').toDate(),
      prog: 100,
      exec: 50,
      obras: {
        mo_final: null,
        mo_planejada: 21882.1269,
      },
    } as unknown as programacoes,
  ];

  const mockPortfolioSummaryResponse = [
    {
      ovnota: '123',
      ordem_dci: 10,
      ordem_dca: 20,
      ordem_dcd: 30,
      ordem_dcim: 40,
      mo_planejada: 1000,
      mo_pend: 200,
      executado: 80,
      id_turma: 2,
      turmas: {
        turma: 'Equipe A',
      },
      tipos: {
        id_grupo: 1,
        grupos: {
          grupo: 'Grupo Teste',
        },
      },
    },
  ];

  const mockContractValueRows = [
    {
      id: 1,
      meses: 60,
      id_turma: 2,
      valor_contrato: new Prisma.Decimal('12423543.9'),
    },
  ];

  // O que o repositório devolve depois do mapper: valor_contrato em number
  const expectedContractValues = [
    { id: 1, meses: 60, id_turma: 2, valor_contrato: 12423543.9 },
  ];

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        { provide: PrismaService, useValue: prismaMock },
        GetMonthlySummaryRepository,
      ],
    }).compile();

    prisma = module.get<PrismaService>(PrismaService);
    getMonthlySummaryRepository = module.get<GetMonthlySummaryRepository>(
      GetMonthlySummaryRepository,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('GetSummary', () => {
    it('should call the method getSummary without filters and return data correctly', async () => {
      const spyPrisma = vi
        .spyOn(prisma.programacoes, 'findMany')
        .mockResolvedValue(mockGetSummaryResponse);

      const result =
        await getMonthlySummaryRepository.getSummary(filtersNotDefined);

      expect(result).toEqual(mockGetSummaryResponse);
      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_status_programacao: { not: 7 },
          data_prog: {
            gte: moment.utc('2024-11-01').toDate(),
            lte: moment.utc('2024-11-30').toDate(),
          },
          obras: {
            tipos: { id_grupo: undefined },
            municipios: { id_regional: undefined },
            id_turma: undefined,
            id_tipo: undefined,
          },
        },
        select: {
          id: true,
          data_prog: true,
          prog: true,
          exec: true,
          equipe_linha_morta: true,
          equipe_linha_viva: true,
          equipe_regularizacao: true,
          programacoes_servicos: {
            select: { id_equipe: true },
            distinct: ['id_equipe'],
          },
          obras: {
            select: {
              ovnota: true,
              ordem_dci: true,
              ordem_dca: true,
              ordem_dcd: true,
              ordem_dcim: true,
              mo_planejada: true,
              mo_pend: true,
              executado: true,
              id_turma: true,
              programacao_ponto_a_ponto: true,
              turmas: { select: { turma: true } },
              tipos: {
                select: { grupos: { select: { grupo: true } }, id_grupo: true },
              },
            },
          },
        },
        orderBy: { data_prog: 'asc' },
      });
    });

    it('should apply all filters correctly in the Prisma query', async () => {
      const spyPrisma = vi
        .spyOn(prisma.programacoes, 'findMany')
        .mockResolvedValue(mockGetSummaryResponse);

      await getMonthlySummaryRepository.getSummary(filters);

      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_status_programacao: { not: 7 },
          data_prog: {
            gte: moment.utc('2024-11-01').toDate(),
            lte: moment.utc('2024-11-30').toDate(),
          },
          obras: {
            tipos: { id_grupo: { in: [1] } },
            municipios: { id_regional: { in: [3] } },
            id_turma: { in: [2] },
            id_tipo: { in: [4] },
          },
        },
        select: {
          id: true,
          data_prog: true,
          prog: true,
          exec: true,
          equipe_linha_morta: true,
          equipe_linha_viva: true,
          equipe_regularizacao: true,
          programacoes_servicos: {
            select: { id_equipe: true },
            distinct: ['id_equipe'],
          },
          obras: {
            select: {
              ovnota: true,
              ordem_dci: true,
              ordem_dca: true,
              ordem_dcd: true,
              ordem_dcim: true,
              mo_planejada: true,
              mo_pend: true,
              executado: true,
              id_turma: true,
              programacao_ponto_a_ponto: true,
              turmas: { select: { turma: true } },
              tipos: {
                select: { grupos: { select: { grupo: true } }, id_grupo: true },
              },
            },
          },
        },
        orderBy: { data_prog: 'asc' },
      });
    });
  });

  describe('getPortfolioSummary', () => {
    it('should return portfolio summary without filters', async () => {
      const spyPrisma = vi
        .spyOn(prisma.obras, 'findMany')
        .mockResolvedValue(mockPortfolioSummaryResponse as any);

      const result =
        await getMonthlySummaryRepository.getPortfolioSummary(
          filtersNotDefined,
        );

      expect(result).toEqual(mockPortfolioSummaryResponse);

      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_status: { notIn: [2, 3, 4] },
          tipos: {
            id_grupo: undefined,
          },
          municipios: {
            id_regional: undefined,
          },
          id_turma: undefined,
          id_tipo: undefined,
        },
        select: {
          ovnota: true,
          ordem_dci: true,
          ordem_dca: true,
          ordem_dcd: true,
          ordem_dcim: true,
          mo_planejada: true,
          mo_pend: true,
          executado: true,
          id_turma: true,
          turmas: {
            select: {
              turma: true,
            },
          },
          tipos: {
            select: {
              id_grupo: true,
              grupos: {
                select: {
                  grupo: true,
                },
              },
            },
          },
        },
      });
    });

    it('should apply all filters correctly in portfolio summary query', async () => {
      const spyPrisma = vi
        .spyOn(prisma.obras, 'findMany')
        .mockResolvedValue(mockPortfolioSummaryResponse as any);

      await getMonthlySummaryRepository.getPortfolioSummary(filters);

      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_status: { notIn: [2, 3, 4] },
          tipos: {
            id_grupo: { in: [1] },
          },
          municipios: {
            id_regional: { in: [3] },
          },
          id_turma: { in: [2] },
          id_tipo: { in: [4] },
        },
        select: {
          ovnota: true,
          ordem_dci: true,
          ordem_dca: true,
          ordem_dcd: true,
          ordem_dcim: true,
          mo_planejada: true,
          mo_pend: true,
          executado: true,
          id_turma: true,
          turmas: {
            select: {
              turma: true,
            },
          },
          tipos: {
            select: {
              id_grupo: true,
              grupos: {
                select: {
                  grupo: true,
                },
              },
            },
          },
        },
      });
    });
  });

  describe('getContractValue', () => {
    it('should return contract values summary without filters', async () => {
      const spyPrisma = vi
        .spyOn(prisma.valores_contratos, 'findMany')
        .mockResolvedValue(mockContractValueRows as any);

      const result =
        await getMonthlySummaryRepository.getContractValue(filtersNotDefined);

      expect(result).toEqual(expectedContractValues);

      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_turma: undefined,
          turmas: { id_regional: undefined },
        },
      });
    });

    it('should apply all filters correctly in contract values query', async () => {
      const spyPrisma = vi
        .spyOn(prisma.valores_contratos, 'findMany')
        .mockResolvedValue(mockContractValueRows as any);

      const result =
        await getMonthlySummaryRepository.getContractValue(filters);

      expect(result).toEqual(expectedContractValues);

      expect(spyPrisma).toHaveBeenCalledWith({
        where: {
          id_turma: { in: [2] },
          turmas: { id_regional: { in: [3] } },
        },
      });
    });
  });
});
