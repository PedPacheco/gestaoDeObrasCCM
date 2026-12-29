import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AdvancePartnerService } from 'src/application/usecases/advancePartner/advancePartner.service';

import { ADVANCE_PARTNER_REPOSITORY } from 'src/domain/contracts/IAdvancePartnerRepository';
import { Prisma } from 'src/infra/generated/prisma/client';
import { CreateAdvancePartnerMonitoringDTO } from 'src/interface/dtos/advancePartnerDTO';

// ─── Constants ─────────────────────────────────────────────────────

/** Fixed "now": 7 December 2026, built in local time (same as the service) */
const NOW = new Date(2026, 11, 7, 12, 0, 0);

/** Reflection fields that the service must trim */
const REFLECTION_KEYS = [
  'procReflexao',
  'prazoReflexao',
  'retrReflexao',
  'wpaReflexao',
  'cliReflexao',
] as const;

const FUTURE_PERIOD_MESSAGE =
  'Não é possível lançar indicadores para um mês futuro.';

// ─── Factories ─────────────────────────────────────────────────────

const makeDto = (
  overrides: Partial<
    Record<keyof CreateAdvancePartnerMonitoringDTO, unknown>
  > = {},
): CreateAdvancePartnerMonitoringDTO =>
  ({
    idParceira: 10,
    anoReferencia: 2026,
    mesReferencia: 11,

    procNumSemanasProg: 4,
    procAderenciaElimRestr: 85.5,
    procAderenciaProg: 90,
    prazoAderenciaExec: 75.25,
    prazoMultas: 1500.75,
    prazoBacklogVencidas: 12,
    retrTempoResolD5: 5,
    retrBacklogD5Qtd: 30,
    retrBacklogD5Valor: 25000.5,
    retrTaxa: 3.5,
    wpaOciosidade: 45,
    wpaTmsSaidaBase: 30,
    wpaOcupacao: 80,
    wpaAderenciaDisp: 95,
    cliEntradaReclamacoes: 20,
    cliReclamacoesForaPrazo: 10,
    cliProcedenciaReclamacoes: 15,

    procReflexao: 'Process reflection',
    prazoReflexao: 'Deadline reflection',
    retrReflexao: 'Rework reflection',
    wpaReflexao: 'WPA reflection',
    cliReflexao: 'Customer reflection',

    ...overrides,
  }) as CreateAdvancePartnerMonitoringDTO;

const makePrismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError(`Prisma error ${code}`, {
    code,
    clientVersion: 'test',
  });

describe('AdvancePartnerService', () => {
  let service: AdvancePartnerService;

  const mockRepository = {
    getRestrictionsAdvancePartner: vi.fn(),
    getGripPartner: vi.fn(),
    getReaschedulingReasons: vi.fn(),
    getSparklinesByPartner: vi.fn(),
    getWeeksByPartner: vi.fn(),
    upsertIndicators: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdvancePartnerService,
        { provide: ADVANCE_PARTNER_REPOSITORY, useValue: mockRepository },
      ],
    }).compile();

    service = module.get<AdvancePartnerService>(AdvancePartnerService);

    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('converts valid DD/MM/YYYY filter dates to ISO dates', async () => {
    mockRepository.getRestrictionsAdvancePartner.mockResolvedValue([]);

    await service.getRestrictionsAdvancePartner({
      dataInicial: '12/05/2026',
      dataFinal: '31/05/2026',
    });

    expect(mockRepository.getRestrictionsAdvancePartner).toHaveBeenCalledWith(
      expect.objectContaining({
        dataInicial: '2026-05-12',
        dataFinal: '2026-05-31',
      }),
    );
  });

  describe('getRestrictionsAdvancePartner', () => {
    it('should return restrictions for partner advancement and correctly format totals from repository response', async () => {
      mockRepository.getRestrictionsAdvancePartner.mockResolvedValue([
        {
          mes: '05/2026',
          total: 50,
          sem_restricao: 25,
        },
      ]);

      const response = await service.getRestrictionsAdvancePartner({
        dataInicial: '2026-05-12',
        dataFinal: '2026-05-12',
      });

      expect(response).toEqual([
        {
          month: '05/2026',
          total: 50,
          withoutRestriction: 25,
          withRestriction: 25,
          pct: 50,
        },
      ]);
    });

    it('should return restrictions for partner advancement with total 0 and correctly format totals from repository response', async () => {
      mockRepository.getRestrictionsAdvancePartner.mockResolvedValue([
        {
          mes: '05/2026',
          total: 0,
          sem_restricao: 0,
        },
      ]);

      const response = await service.getRestrictionsAdvancePartner({
        dataInicial: '2026-05-12',
        dataFinal: '2026-05-12',
      });

      expect(response).toEqual([
        {
          month: '05/2026',
          total: 0,
          withoutRestriction: 0,
          withRestriction: 0,
          pct: 0,
        },
      ]);
    });
  });

  describe('getGripPower', () => {
    it('should return mapped partner grip data with numeric conversions and calculated percentage', async () => {
      const returnedData = [
        {
          semana: '18/2026',
          total: 50,
          executada: 25,
          executada_parcial: 10,
          nao_executada: 10,
          nao_informada: 15,
        },
      ];

      mockRepository.getGripPartner.mockResolvedValue(returnedData);

      const response = await service.getGripPartner({
        dataInicial: '2026-05-12',
        dataFinal: '2026-05-12',
      });

      expect(response).toEqual([
        {
          week: '18/2026',
          total: 50,
          executed: 25,
          partialExecuted: 10,
          notExecuted: 10,
          notInformed: 15,
          pct: 50,
        },
      ]);
    });

    it('should return percentage as 0 when total restrictions is zero', async () => {
      const returnedData = [
        {
          semana: '18/2026',
          total: 0,
          executada: 0,
          executada_parcial: 0,
          nao_executada: 0,
          nao_informada: 0,
        },
      ];

      mockRepository.getGripPartner.mockResolvedValue(returnedData);

      const response = await service.getGripPartner({});

      expect(response).toEqual([
        {
          week: '18/2026',
          total: 0,
          executed: 0,
          partialExecuted: 0,
          notExecuted: 0,
          notInformed: 0,
          pct: 0,
        },
      ]);
    });
  });

  describe('getReaschedulingReasons', () => {
    it('should return rescheduling reasons data with ovnota and motivo fields', async () => {
      const returnedData = [
        {
          ovnota: '12342545',
          motivo: 'Trânsito',
        },
      ];

      mockRepository.getReaschedulingReasons.mockResolvedValue(returnedData);

      const response = await service.getReaschedulingReasons({
        dataInicial: '2026-05-12',
        dataFinal: '2026-05-12',
      });

      expect(response).toEqual(returnedData);
    });
  });

  describe('getSparklinesByPartner', () => {
    it('should group sparkline data by partner and calculate percentages correctly', async () => {
      vi.spyOn(service as any, 'parseEliminationFilters').mockReturnValue({});

      mockRepository.getSparklinesByPartner.mockResolvedValue({
        aderencia: [
          {
            parceira: 'Parceira A',
            semana: '18/2026',
            total: 100,
            executada: 80,
          },
          {
            parceira: 'Parceira A',
            semana: '19/2026',
            total: 50,
            executada: 25,
          },
        ],
        eliminacao: [
          {
            parceira: 'Parceira A',
            semana: '18/2026',
            total: 100,
            sem_restricao: 60,
          },
          {
            parceira: 'Parceira B',
            semana: '18/2026',
            total: 100,
            sem_restricao: 60,
          },
        ],
      });

      const response = await service.getSparklinesByPartner({
        dataInicial: '2026-05-01',
        dataFinal: '2026-05-31',
      });

      expect(response).toEqual([
        {
          parceira: 'Parceira A',
          aderencia: [
            {
              semana: '18/2026',
              pct: 80,
            },
            {
              semana: '19/2026',
              pct: 50,
            },
          ],
          eliminacao: [
            {
              semana: '18/2026',
              pct: 60,
            },
          ],
        },
        {
          parceira: 'Parceira B',
          aderencia: [],
          eliminacao: [
            {
              semana: '18/2026',
              pct: 60,
            },
          ],
        },
      ]);

      expect(mockRepository.getSparklinesByPartner).toHaveBeenCalledWith({});
    });

    it('should return 0 percentage when total is zero', async () => {
      vi.spyOn(service as any, 'parseEliminationFilters').mockReturnValue({});

      mockRepository.getSparklinesByPartner.mockResolvedValue({
        aderencia: [
          {
            parceira: 'Parceira B',
            semana: '18/2026',
            total: 0,
            executada: 0,
          },
        ],
        eliminacao: [
          {
            parceira: 'Parceira B',
            semana: '18/2026',
            total: 0,
            sem_restricao: 0,
          },
        ],
      });

      const response = await service.getSparklinesByPartner({});

      expect(response).toEqual([
        {
          parceira: 'Parceira B',
          aderencia: [
            {
              semana: '18/2026',
              pct: 0,
            },
          ],
          eliminacao: [
            {
              semana: '18/2026',
              pct: 0,
            },
          ],
        },
      ]);
    });

    it('should create separate groups for different partners', async () => {
      vi.spyOn(service as any, 'parseEliminationFilters').mockReturnValue({});

      mockRepository.getSparklinesByPartner.mockResolvedValue({
        aderencia: [
          {
            parceira: 'Parceira A',
            semana: '18/2026',
            total: 100,
            executada: 50,
          },
          {
            parceira: 'Parceira B',
            semana: '18/2026',
            total: 200,
            executada: 100,
          },
        ],
        eliminacao: [],
      });

      const response = await service.getSparklinesByPartner({});

      expect(response).toEqual([
        {
          parceira: 'Parceira A',
          aderencia: [
            {
              semana: '18/2026',
              pct: 50,
            },
          ],
          eliminacao: [],
        },
        {
          parceira: 'Parceira B',
          aderencia: [
            {
              semana: '18/2026',
              pct: 50,
            },
          ],
          eliminacao: [],
        },
      ]);
    });
  });

  describe('getWeeksByPartner', () => {
    it('should return mapped weeks by partner with numeric conversion', async () => {
      vi.spyOn(service as any, 'parseEliminationFilters').mockReturnValue({});

      mockRepository.getWeeksByPartner.mockResolvedValue([
        {
          parceira: 'Parceira A',
          semanas: '12',
        },
        {
          parceira: 'Parceira B',
          semanas: '8',
        },
      ]);

      const response = await service.getWeeksByPartner({
        dataInicial: '2026-05-01',
        dataFinal: '2026-05-31',
      });

      expect(response).toEqual([
        {
          parceira: 'Parceira A',
          semanas: 12,
        },
        {
          parceira: 'Parceira B',
          semanas: 8,
        },
      ]);

      expect(mockRepository.getWeeksByPartner).toHaveBeenCalledWith({});
    });

    it('should return empty array when repository returns no data', async () => {
      vi.spyOn(service as any, 'parseEliminationFilters').mockReturnValue({});

      mockRepository.getWeeksByPartner.mockResolvedValue([]);

      const response = await service.getWeeksByPartner({});

      expect(response).toEqual([]);
    });
  });

  // ─── saveIndicators ──────────────────────────────────────────────

  describe('saveIndicators', () => {
    beforeEach(() => {
      // Only Date is faked, so NestJS and promises keep using real timers
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOW);

      mockRepository.upsertIndicators.mockResolvedValue(undefined);
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    // ─── Happy path ────────────────────────────────────────────────

    describe('persistence', () => {
      it('calls upsertIndicators once with the payload', async () => {
        const dto = makeDto();

        await service.saveIndicators(dto);

        expect(mockRepository.upsertIndicators).toHaveBeenCalledTimes(1);
        expect(mockRepository.upsertIndicators).toHaveBeenCalledWith(dto);
      });

      it('resolves to undefined', async () => {
        await expect(
          service.saveIndicators(makeDto()),
        ).resolves.toBeUndefined();
      });

      it('keeps the numeric fields and period key unchanged', async () => {
        const dto = makeDto({ prazoMultas: 0, retrTaxa: 99.99 });

        await service.saveIndicators(dto);

        const payload = mockRepository.upsertIndicators.mock.calls[0][0];
        expect(payload).toMatchObject({
          idParceira: 10,
          anoReferencia: 2026,
          mesReferencia: 11,
          prazoMultas: 0,
          retrTaxa: 99.99,
        });
      });

      it('sends a copy and does not mutate the input DTO', async () => {
        const dto = makeDto({ procReflexao: '  text  ' });
        const snapshot = structuredClone(dto);

        await service.saveIndicators(dto);

        const payload = mockRepository.upsertIndicators.mock.calls[0][0];
        expect(payload).not.toBe(dto);
        expect(dto).toEqual(snapshot);
      });
    });

    // ─── Reflections ───────────────────────────────────────────────

    describe('reflection normalisation', () => {
      it.each(REFLECTION_KEYS)(
        'trims surrounding whitespace in %s',
        async (key) => {
          await service.saveIndicators(
            makeDto({ [key]: '  \n Some text \t ' }),
          );

          const payload = mockRepository.upsertIndicators.mock.calls[0][0];
          expect(payload[key]).toBe('Some text');
        },
      );

      it.each(REFLECTION_KEYS)(
        'converts null in %s to an empty string',
        async (key) => {
          await service.saveIndicators(makeDto({ [key]: null }));

          const payload = mockRepository.upsertIndicators.mock.calls[0][0];
          expect(payload[key]).toBe('');
        },
      );

      it.each(REFLECTION_KEYS)(
        'converts undefined in %s to an empty string',
        async (key) => {
          await service.saveIndicators(makeDto({ [key]: undefined }));

          const payload = mockRepository.upsertIndicators.mock.calls[0][0];
          expect(payload[key]).toBe('');
        },
      );

      it('converts whitespace-only reflections to an empty string', async () => {
        await service.saveIndicators(makeDto({ wpaReflexao: '   ' }));

        const payload = mockRepository.upsertIndicators.mock.calls[0][0];
        expect(payload.wpaReflexao).toBe('');
      });

      it('keeps inner whitespace and line breaks', async () => {
        const text = 'First line\n\nSecond   line';

        await service.saveIndicators(makeDto({ cliReflexao: `  ${text}  ` }));

        const payload = mockRepository.upsertIndicators.mock.calls[0][0];
        expect(payload.cliReflexao).toBe(text);
      });

      it('normalises all reflection fields in the same call', async () => {
        await service.saveIndicators(
          makeDto({
            procReflexao: ' a ',
            prazoReflexao: null,
            retrReflexao: undefined,
            wpaReflexao: '   ',
            cliReflexao: 'e',
          }),
        );

        const payload = mockRepository.upsertIndicators.mock.calls[0][0];
        expect(payload).toMatchObject({
          procReflexao: 'a',
          prazoReflexao: '',
          retrReflexao: '',
          wpaReflexao: '',
          cliReflexao: 'e',
        });
      });
    });

    // ─── Period validation ─────────────────────────────────────────

    describe('future period validation', () => {
      it.each([
        ['the current month', 12, 2026],
        ['the previous month', 11, 2026],
        ['the first month of the current year', 1, 2026],
        ['a month in a previous year', 12, 2025],
        ['a distant past period', 1, 2020],
      ])('accepts %s (%i/%i)', async (_label, mesReferencia, anoReferencia) => {
        await service.saveIndicators(makeDto({ mesReferencia, anoReferencia }));

        expect(mockRepository.upsertIndicators).toHaveBeenCalledTimes(1);
      });

      it.each([
        ['the next month across the year boundary', 1, 2027],
        ['a month in a future year', 6, 2027],
        ['a distant future period', 12, 2030],
      ])('rejects %s (%i/%i)', async (_label, mesReferencia, anoReferencia) => {
        const promise = service.saveIndicators(
          makeDto({ mesReferencia, anoReferencia }),
        );

        await expect(promise).rejects.toBeInstanceOf(BadRequestException);
        await expect(promise).rejects.toThrow(FUTURE_PERIOD_MESSAGE);
        expect(mockRepository.upsertIndicators).not.toHaveBeenCalled();
      });

      it('rejects the next month within the same year', async () => {
        vi.setSystemTime(new Date(2026, 4, 15)); // May 2026

        await expect(
          service.saveIndicators(
            makeDto({ mesReferencia: 6, anoReferencia: 2026 }),
          ),
        ).rejects.toThrow(FUTURE_PERIOD_MESSAGE);
      });

      it('accepts December of the previous year when now is January', async () => {
        vi.setSystemTime(new Date(2026, 0, 1, 0, 0, 0)); // 1 January 2026, 00:00

        await service.saveIndicators(
          makeDto({ mesReferencia: 12, anoReferencia: 2025 }),
        );

        expect(mockRepository.upsertIndicators).toHaveBeenCalledTimes(1);
      });

      it('accepts the current month on its last instant', async () => {
        vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59, 999));

        await service.saveIndicators(
          makeDto({ mesReferencia: 12, anoReferencia: 2026 }),
        );

        expect(mockRepository.upsertIndicators).toHaveBeenCalledTimes(1);
      });

      it('validates the period before calling the repository', async () => {
        await expect(
          service.saveIndicators(
            makeDto({ mesReferencia: 1, anoReferencia: 2027 }),
          ),
        ).rejects.toBeInstanceOf(BadRequestException);

        expect(mockRepository.upsertIndicators).not.toHaveBeenCalled();
      });
    });

    // ─── Persistence errors ────────────────────────────────────────

    describe('persistence error mapping', () => {
      it.each([
        [
          'P2002',
          ConflictException,
          'Os indicadores deste período estão a ser gravados por outro pedido. Tente novamente.',
        ],
        ['P2003', BadRequestException, 'A parceira informada não existe.'],
        [
          'P2020',
          BadRequestException,
          'Um dos valores informados está fora do intervalo permitido.',
        ],
      ])('maps Prisma %s to %s', async (code, ExpectedException, message) => {
        mockRepository.upsertIndicators.mockRejectedValue(
          makePrismaError(code),
        );

        const promise = service.saveIndicators(makeDto());

        await expect(promise).rejects.toBeInstanceOf(ExpectedException);
        await expect(promise).rejects.toThrow(message);
      });

      it('rethrows the same instance for unmapped Prisma codes', async () => {
        const error = makePrismaError('P2025');
        mockRepository.upsertIndicators.mockRejectedValue(error);

        await expect(service.saveIndicators(makeDto())).rejects.toBe(error);
      });

      it('rethrows the same instance for non-Prisma errors', async () => {
        const error = new Error('connection lost');
        mockRepository.upsertIndicators.mockRejectedValue(error);

        await expect(service.saveIndicators(makeDto())).rejects.toBe(error);
      });

      it('rethrows HttpExceptions unchanged', async () => {
        const error = new ConflictException('already handled');
        mockRepository.upsertIndicators.mockRejectedValue(error);

        await expect(service.saveIndicators(makeDto())).rejects.toBe(error);
      });

      it('rethrows non-Error rejection values unchanged', async () => {
        mockRepository.upsertIndicators.mockRejectedValue('unexpected');

        await expect(service.saveIndicators(makeDto())).rejects.toBe(
          'unexpected',
        );
      });

      it('does not treat a plain object with a Prisma code as a Prisma error', async () => {
        const fake = { code: 'P2002', message: 'fake' };
        mockRepository.upsertIndicators.mockRejectedValue(fake);

        await expect(service.saveIndicators(makeDto())).rejects.toBe(fake);
      });
    });
  });
});
