import { BadRequestException } from '@nestjs/common';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mocked,
} from 'vitest';

import type { MonitoringInput } from 'src/application/types'; // adjust path
import { GetAdvancePartnerIndicatorsService } from 'src/application/usecases/advancePartner/getAdvancePartnerIndicators.service';
import type { IAdvancePartnerRepository } from 'src/domain/contracts/IAdvancePartnerRepository';
import type {
  AdvancePartnerMonitoring,
  MonitoringIndicatorField,
  MonitoringReflectionField,
} from 'src/domain/types';
import {
  Prisma,
  type avanca_parceiro_indicadores,
} from 'src/infra/generated/prisma/client';

// ─── Response types (the service returns any[]) ────────────────────

type IndicatorResult = {
  name: string;
  baseline: number;
  current: number;
  target: number;
  format: string;
  direction: 'up' | 'down';
  withoutCurrency?: boolean;
};

type PillarResult = {
  pillar: string;
  reflection: string | null;
  indicators: IndicatorResult[];
};

type RepositoryMock = Mocked<
  Pick<
    IAdvancePartnerRepository,
    'getIndicatorsAdvancePartner' | 'getLatestMonitoringAdvancePartner'
  >
>;

// ─── Expected mappings ─────────────────────────────────────────────

/** [indicator name, entity field, baseline column, target column] */
const INDICATOR_MAP: Array<[string, MonitoringIndicatorField, string, string]> =
  [
    [
      'Nº Semanas Programadas',
      'processScheduledWeeks',
      'baseline_proc_num_semanas_prog',
      'meta_proc_num_semanas_prog',
    ],
    [
      'Aderência à Programação',
      'processScheduleAdherence',
      'baseline_proc_aderencia_prog',
      'meta_proc_aderencia_prog',
    ],
    [
      'Aderência à Eliminação de Restrições',
      'processConstraintRemovalAdherence',
      'baseline_proc_aderencia_restr',
      'meta_proc_aderencia_restr',
    ],
    [
      'Aderência aos Prazos de Execução',
      'deadlineExecutionAdherence',
      'baseline_prazo_aderencia_exec',
      'meta_prazo_aderencia_exec',
    ],
    [
      'Multas por Transgressões de Prazo',
      'deadlineFines',
      'baseline_prazo_multas',
      'meta_prazo_multas',
    ],
    [
      'Backlog de Obras Vencidas',
      'deadlineOverdueBacklog',
      'baseline_prazo_backlog',
      'meta_prazo_backlog',
    ],
    [
      'Tempo Médio de Resolução Notas D5',
      'reworkD5ResolutionTime',
      'baseline_retr_tempo_d5',
      'meta_retr_tempo_d5',
    ],
    [
      'Backlog de Notas D5',
      'reworkD5BacklogQuantity',
      'baseline_retr_backlog_d5_qtd',
      'meta_retr_backlog_d5_qtd',
    ],
    [
      'Backlog de Notas D5 (Valor R$)',
      'reworkD5BacklogValue',
      'baseline_retr_backlog_d5_valor',
      'meta_retr_backlog_d5_valor',
    ],
    [
      'Taxa de Retrabalho',
      'reworkRate',
      'baseline_retr_taxa',
      'meta_retr_taxa',
    ],
    [
      'Ociosidade',
      'wpaIdleTime',
      'baseline_wpa_ociosidade',
      'meta_wpa_ociosidade',
    ],
    [
      'Tempo Médio Saída Base TMS',
      'wpaBaseDepartureTime',
      'baseline_wpa_saida_base_tms',
      'meta_wpa_saida_base_tms',
    ],
    [
      'Ocupação via WPA',
      'wpaOccupancy',
      'baseline_wpa_ocupacao',
      'meta_wpa_ocupacao',
    ],
    [
      'Aderência à Disponibilidade',
      'wpaAvailabilityAdherence',
      'baseline_wpa_aderencia_disp',
      'meta_wpa_aderencia_disp',
    ],
    [
      'Entrada de Reclamações por Mês',
      'customerComplaintsReceived',
      'baseline_clientes_entrada_reclamacoes',
      'meta_clientes_entrada_reclamacoes',
    ],
    [
      'Reclamações Fora do Prazo',
      'customerOverdueComplaints',
      'baseline_clientes_fora_prazo',
      'meta_clientes_fora_prazo',
    ],
    [
      'Procedência de Reclamações',
      'customerComplaintsValidity',
      'baseline_clientes_procedencia',
      'meta_clientes_procedencia',
    ],
  ];

/** [pillar, reflection field] */
const REFLECTION_MAP: Array<[string, MonitoringReflectionField]> = [
  ['Processos', 'processReflection'],
  ['Prazo', 'deadlineReflection'],
  ['Retrabalhos', 'reworkReflection'],
  ['WPA', 'wpaReflection'],
  ['Clientes', 'customerReflection'],
];

const EXPECTED_STRUCTURE = [
  {
    pillar: 'Processos',
    indicators: [
      { name: 'Nº Semanas Programadas', format: 'number', direction: 'up' },
      {
        name: 'Aderência à Programação',
        format: 'percentage',
        direction: 'up',
      },
      {
        name: 'Aderência à Eliminação de Restrições',
        format: 'percentage',
        direction: 'up',
      },
    ],
  },
  {
    pillar: 'Prazo',
    indicators: [
      {
        name: 'Aderência aos Prazos de Execução',
        format: 'percentage',
        direction: 'up',
      },
      {
        name: 'Multas por Transgressões de Prazo',
        format: 'currency',
        direction: 'down',
      },
      {
        name: 'Backlog de Obras Vencidas',
        format: 'number',
        direction: 'down',
      },
    ],
  },
  {
    pillar: 'Retrabalhos',
    indicators: [
      {
        name: 'Tempo Médio de Resolução Notas D5',
        format: 'days',
        direction: 'down',
      },
      { name: 'Backlog de Notas D5', format: 'number', direction: 'down' },
      {
        name: 'Backlog de Notas D5 (Valor R$)',
        format: 'currency',
        direction: 'down',
        withoutCurrency: true,
      },
      { name: 'Taxa de Retrabalho', format: 'percentage', direction: 'down' },
    ],
  },
  {
    pillar: 'WPA',
    indicators: [
      { name: 'Ociosidade', format: 'minutes', direction: 'down' },
      {
        name: 'Tempo Médio Saída Base TMS',
        format: 'minutes',
        direction: 'down',
      },
      { name: 'Ocupação via WPA', format: 'percentage', direction: 'up' },
      {
        name: 'Aderência à Disponibilidade',
        format: 'percentage',
        direction: 'up',
      },
    ],
  },
  {
    pillar: 'Clientes',
    indicators: [
      {
        name: 'Entrada de Reclamações por Mês',
        format: 'number',
        direction: 'down',
      },
      {
        name: 'Reclamações Fora do Prazo',
        format: 'percentage',
        direction: 'down',
      },
      {
        name: 'Procedência de Reclamações',
        format: 'percentage',
        direction: 'down',
      },
    ],
  },
];

// ─── Factories ─────────────────────────────────────────────────────

const makeMonitoring = (
  overrides: Partial<AdvancePartnerMonitoring> = {},
): AdvancePartnerMonitoring => ({
  id: 1,
  partnerId: 10,
  referenceYear: 2026,
  referenceMonth: 1,

  processScheduledWeeks: 0,
  processScheduleAdherence: 0,
  processConstraintRemovalAdherence: 0,
  processReflection: '',

  deadlineExecutionAdherence: 0,
  deadlineFines: 0,
  deadlineOverdueBacklog: 0,
  deadlineReflection: '',

  reworkD5ResolutionTime: 0,
  reworkD5BacklogQuantity: 0,
  reworkD5BacklogValue: 0,
  reworkRate: 0,
  reworkReflection: '',

  wpaIdleTime: 0,
  wpaBaseDepartureTime: 0,
  wpaOccupancy: 0,
  wpaAvailabilityAdherence: 0,
  wpaReflection: '',

  customerComplaintsReceived: 0,
  customerOverdueComplaints: 0,
  customerComplaintsValidity: 0,
  customerReflection: '',

  createdAt: new Date('2026-02-05T12:00:00.000Z'),
  ...overrides,
});

const makeConfig = (values: Record<string, unknown> = {}) =>
  ({ id: 1, ...values }) as unknown as avanca_parceiro_indicadores;

/** Distinct values per field, so any mapping mix-up is detected */
const buildDistinctData = () => {
  const configValues: Record<string, number> = {};
  const monitoringValues: Partial<AdvancePartnerMonitoring> = {};

  INDICATOR_MAP.forEach(([, field, baselineKey, metaKey], i) => {
    configValues[baselineKey] = 100 + i;
    configValues[metaKey] = 200 + i;
    monitoringValues[field] = i + 1;
  });

  return {
    config: makeConfig(configValues),
    monitoring: makeMonitoring(monitoringValues),
  };
};

// ─── Result helpers ────────────────────────────────────────────────

const allIndicators = (result: PillarResult[]) =>
  result.flatMap((p) => p.indicators);

const findIndicator = (result: PillarResult[], name: string) => {
  const found = allIndicators(result).find((i) => i.name === name);
  if (!found) throw new Error(`Indicator not found: ${name}`);
  return found;
};

const findPillar = (result: PillarResult[], name: string) => {
  const found = result.find((p) => p.pillar === name);
  if (!found) throw new Error(`Pillar not found: ${name}`);
  return found;
};

// ─── Suite ─────────────────────────────────────────────────────────

describe('GetAdvancePartnerIndicatorsService', () => {
  let service: GetAdvancePartnerIndicatorsService;
  let repository: RepositoryMock;

  const run = async (params: MonitoringInput = {} as MonitoringInput) =>
    (await service.execute(params)) as PillarResult[];

  const sentFilter = () =>
    repository.getLatestMonitoringAdvancePartner.mock.calls[0][0];

  beforeEach(() => {
    repository = {
      getIndicatorsAdvancePartner: vi.fn(),
      getLatestMonitoringAdvancePartner: vi.fn(),
    } as RepositoryMock;

    repository.getIndicatorsAdvancePartner.mockResolvedValue(null);
    repository.getLatestMonitoringAdvancePartner.mockResolvedValue([]);

    service = new GetAdvancePartnerIndicatorsService(
      repository as unknown as IAdvancePartnerRepository,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // ─── 1. Filter ───────────────────────────────────────────────────

  describe('filter sent to the repository', () => {
    it('sends undefined start and end when no dates are provided', async () => {
      await run({ idParceira: [3] } as MonitoringInput);

      expect(sentFilter()).toEqual({
        start: undefined,
        end: undefined,
        partnerId: [3],
      });
    });

    it('treats empty strings as no date filter', async () => {
      await run({ dataInicial: '', dataFinal: '' } as MonitoringInput);

      expect(sentFilter()).toMatchObject({ start: undefined, end: undefined });
    });

    it.each([
      ['2026-03-15', { ano: 2026, mes: 3 }],
      ['2026-03', { ano: 2026, mes: 3 }],
      ['2026-01-01', { ano: 2026, mes: 1 }],
      ['2026-01-31', { ano: 2026, mes: 1 }], // regression: the old endDate() rolled over to February
      ['2026-12-31', { ano: 2026, mes: 12 }], // regression: the old endDate() rolled over to 01/2027
    ])('converts %s into %o', async (input, expected) => {
      await run({ dataInicial: input, dataFinal: input } as MonitoringInput);

      expect(sentFilter()).toEqual({
        start: expected,
        end: expected,
        partnerId: undefined,
      });
    });

    it('accepts ranges that cross the year boundary', async () => {
      await run({
        dataInicial: '2025-11-01',
        dataFinal: '2026-02-28',
      } as MonitoringInput);

      expect(sentFilter()).toMatchObject({
        start: { ano: 2025, mes: 11 },
        end: { ano: 2026, mes: 2 },
      });
    });

    it('accepts only a start date', async () => {
      await run({ dataInicial: '2026-05-10' } as MonitoringInput);

      expect(sentFilter()).toMatchObject({
        start: { ano: 2026, mes: 5 },
        end: undefined,
      });
    });

    it('accepts only an end date', async () => {
      await run({ dataFinal: '2026-05-10' } as MonitoringInput);

      expect(sentFilter()).toMatchObject({
        start: undefined,
        end: { ano: 2026, mes: 5 },
      });
    });

    it('passes idParceira unchanged as partnerId', async () => {
      await run({ idParceira: [1, 2, 3] } as MonitoringInput);

      expect(sentFilter().partnerId).toEqual([1, 2, 3]);
    });

    it('calls each repository method exactly once', async () => {
      await run();

      expect(repository.getIndicatorsAdvancePartner).toHaveBeenCalledTimes(1);
      expect(
        repository.getLatestMonitoringAdvancePartner,
      ).toHaveBeenCalledTimes(1);
    });
  });

  // ─── 2. Validation ───────────────────────────────────────────────

  describe('date validation', () => {
    it.each([
      '2026-13-01', // invalid month
      '2026-02-30', // invalid day
      '15/01/2026', // wrong format
      '2026-01-15T00:00:00.000Z', // full ISO is rejected (strict parsing)
      'abc',
    ])('rejects the invalid start date %s', async (input) => {
      await expect(
        run({ dataInicial: input } as MonitoringInput),
      ).rejects.toThrow(new BadRequestException(`Data inválida: ${input}`));

      expect(
        repository.getLatestMonitoringAdvancePartner,
      ).not.toHaveBeenCalled();
      expect(repository.getIndicatorsAdvancePartner).not.toHaveBeenCalled();
    });

    it('rejects an invalid end date', async () => {
      await expect(
        run({
          dataInicial: '2026-01-01',
          dataFinal: '2026-99-01',
        } as MonitoringInput),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it.each([
      ['2026-03-01', '2026-02-28'],
      ['2026-01-01', '2025-12-31'],
      ['2027-01', '2026-12'],
    ])('rejects start %s later than end %s', async (dataInicial, dataFinal) => {
      const promise = run({ dataInicial, dataFinal } as MonitoringInput);

      await expect(promise).rejects.toBeInstanceOf(BadRequestException);
      await expect(promise).rejects.toThrow(
        'A data inicial não pode ser posterior à data final.',
      );
      expect(
        repository.getLatestMonitoringAdvancePartner,
      ).not.toHaveBeenCalled();
    });

    it.each([
      ['2026-03-01', '2026-03-31'],
      ['2026-03-20', '2026-03-05'], // same month: days are ignored
      ['2025-12-01', '2026-01-31'],
    ])('accepts the range %s to %s', async (dataInicial, dataFinal) => {
      await expect(
        run({ dataInicial, dataFinal } as MonitoringInput),
      ).resolves.toBeDefined();
    });
  });

  // ─── 3. Structure ────────────────────────────────────────────────

  describe('response structure', () => {
    it('returns the 5 pillars with the expected indicators, formats and directions', async () => {
      const result = await run();

      expect(result).toMatchObject(EXPECTED_STRUCTURE);
    });

    it('flags withoutCurrency only on "Backlog de Notas D5 (Valor R$)"', async () => {
      const result = await run();

      const flagged = allIndicators(result).filter((i) => i.withoutCurrency);
      expect(flagged.map((i) => i.name)).toEqual([
        'Backlog de Notas D5 (Valor R$)',
      ]);
    });

    it('returns 17 indicators in total', async () => {
      const result = await run();

      expect(allIndicators(result)).toHaveLength(INDICATOR_MAP.length);
    });
  });

  // ─── 4. Mapping ──────────────────────────────────────────────────

  describe('field mapping', () => {
    it.each(INDICATOR_MAP.map((row, i) => [...row, i] as const))(
      '"%s" reads %s, %s and %s',
      async (name, field, baselineKey, metaKey, i) => {
        const { config, monitoring } = buildDistinctData();
        repository.getIndicatorsAdvancePartner.mockResolvedValue(config);
        repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
          monitoring,
        ]);

        const indicator = findIndicator(await run(), name);

        expect(indicator.current).toBe(i + 1);
        expect(indicator.baseline).toBe(100 + i);
        expect(indicator.target).toBe(200 + i);
        // sanity checks on the test table itself
        expect(monitoring[field]).toBe(i + 1);
        expect(baselineKey).toMatch(/^baseline_/);
        expect(metaKey).toMatch(/^meta_/);
      },
    );
  });

  // ─── 5. Average ──────────────────────────────────────────────────

  describe('current value (average)', () => {
    it('returns 0 for every indicator when there are no records', async () => {
      const result = await run();

      allIndicators(result).forEach((i) => expect(i.current).toBe(0));
    });

    it('returns the value itself when there is a single record', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({
          processScheduleAdherence: 87.5,
          deadlineFines: 1234.56,
        }),
      ]);

      const result = await run();

      expect(findIndicator(result, 'Aderência à Programação').current).toBe(
        87.5,
      );
      expect(
        findIndicator(result, 'Multas por Transgressões de Prazo').current,
      ).toBe(1234.56);
    });

    it('averages multiple months instead of summing them', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({
          referenceMonth: 10,
          processScheduleAdherence: 80,
          deadlineFines: 1000,
          deadlineOverdueBacklog: 40,
        }),
        makeMonitoring({
          referenceMonth: 11,
          processScheduleAdherence: 90,
          deadlineFines: 3000,
          deadlineOverdueBacklog: 35,
        }),
      ]);

      const result = await run();

      expect(findIndicator(result, 'Aderência à Programação').current).toBe(85);
      expect(
        findIndicator(result, 'Multas por Transgressões de Prazo').current,
      ).toBe(2000);
      expect(findIndicator(result, 'Backlog de Obras Vencidas').current).toBe(
        37.5,
      );
    });

    it('keeps the decimal places of the average', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({ referenceMonth: 1, wpaIdleTime: 10 }),
        makeMonitoring({ referenceMonth: 2, wpaIdleTime: 11 }),
        makeMonitoring({ referenceMonth: 3, wpaIdleTime: 11 }),
      ]);

      const result = await run();

      expect(findIndicator(result, 'Ociosidade').current).toBeCloseTo(
        10.6667,
        4,
      );
    });

    it('uses a simple (unweighted) average across all records for multiple partners', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({ partnerId: 10, referenceMonth: 1, reworkRate: 60 }),
        makeMonitoring({ partnerId: 10, referenceMonth: 2, reworkRate: 80 }),
        makeMonitoring({ partnerId: 20, referenceMonth: 1, reworkRate: 100 }),
      ]);

      const result = await run({ idParceira: [10, 20] } as MonitoringInput);

      // (60 + 80 + 100) / 3 = 80 (a per-partner weighted average would be 85)
      expect(findIndicator(result, 'Taxa de Retrabalho').current).toBe(80);
    });
  });

  // ─── 6. Config ───────────────────────────────────────────────────

  describe('baseline and target (config)', () => {
    it('returns 0 when there is no config', async () => {
      repository.getIndicatorsAdvancePartner.mockResolvedValue(null);

      const result = await run();

      allIndicators(result).forEach((i) => {
        expect(i.baseline).toBe(0);
        expect(i.target).toBe(0);
      });
    });

    it('returns 0 (never NaN) when the column is null or missing', async () => {
      repository.getIndicatorsAdvancePartner.mockResolvedValue(
        makeConfig({ baseline_prazo_multas: null }),
      );

      const indicator = findIndicator(
        await run(),
        'Multas por Transgressões de Prazo',
      );

      expect(indicator.baseline).toBe(0);
      expect(indicator.target).toBe(0);
      expect(Number.isNaN(indicator.baseline)).toBe(false);
    });

    it('converts Prisma Decimal values to number', async () => {
      repository.getIndicatorsAdvancePartner.mockResolvedValue(
        makeConfig({
          baseline_retr_backlog_d5_valor: new Prisma.Decimal('15000.50'),
          meta_retr_backlog_d5_valor: new Prisma.Decimal('9999.99'),
        }),
      );

      const indicator = findIndicator(
        await run(),
        'Backlog de Notas D5 (Valor R$)',
      );

      expect(indicator.baseline).toBe(15000.5);
      expect(indicator.target).toBe(9999.99);
    });

    it('converts numeric strings', async () => {
      repository.getIndicatorsAdvancePartner.mockResolvedValue(
        makeConfig({ baseline_retr_taxa: '12.5' }),
      );

      expect(findIndicator(await run(), 'Taxa de Retrabalho').baseline).toBe(
        12.5,
      );
    });

    it('returns 0 when the value is not numeric', async () => {
      repository.getIndicatorsAdvancePartner.mockResolvedValue(
        makeConfig({ baseline_retr_taxa: 'abc' }),
      );

      expect(findIndicator(await run(), 'Taxa de Retrabalho').baseline).toBe(0);
    });
  });

  // ─── 7. Reflections ──────────────────────────────────────────────

  describe('reflections', () => {
    it.each(REFLECTION_MAP)(
      'pillar "%s" reads the %s field',
      async (pillar, field) => {
        repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
          makeMonitoring({
            processReflection: 'R-processReflection',
            deadlineReflection: 'R-deadlineReflection',
            reworkReflection: 'R-reworkReflection',
            wpaReflection: 'R-wpaReflection',
            customerReflection: 'R-customerReflection',
          }),
        ]);

        const result = await run({ idParceira: [10] } as MonitoringInput);

        expect(findPillar(result, pillar).reflection).toBe(`R-${field}`);
      },
    );

    it('uses the most recent reference month, not createdAt', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({
          referenceMonth: 11,
          processReflection: 'November',
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        }),
        makeMonitoring({
          referenceMonth: 10,
          processReflection: 'October (created later)',
          createdAt: new Date('2026-12-07T10:00:00.000Z'),
        }),
      ]);

      const result = await run({ idParceira: [10] } as MonitoringInput);

      expect(findPillar(result, 'Processos').reflection).toBe('November');
    });

    it('compares the year before the month (01/2026 is newer than 12/2025)', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({
          referenceYear: 2025,
          referenceMonth: 12,
          wpaReflection: 'Dec/2025',
        }),
        makeMonitoring({
          referenceYear: 2026,
          referenceMonth: 1,
          wpaReflection: 'Jan/2026',
        }),
      ]);

      const result = await run({ idParceira: [10] } as MonitoringInput);

      expect(findPillar(result, 'WPA').reflection).toBe('Jan/2026');
    });

    it('does not depend on the order returned by the repository', async () => {
      const older = makeMonitoring({
        referenceMonth: 3,
        reworkReflection: 'March',
      });
      const newer = makeMonitoring({
        referenceMonth: 5,
        reworkReflection: 'May',
      });

      for (const list of [
        [older, newer],
        [newer, older],
      ]) {
        repository.getLatestMonitoringAdvancePartner.mockResolvedValueOnce(
          list,
        );
        const result = await run({ idParceira: [10] } as MonitoringInput);
        expect(findPillar(result, 'Retrabalhos').reflection).toBe('May');
      }
    });

    it.each([
      ['multiple partners', [10, 20]],
      ['no partner filter', undefined],
      ['an empty partner list', []],
    ])('returns null with %s', async (_label, idParceira) => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({ processReflection: 'Some text' }),
      ]);

      const result = await run({ idParceira } as MonitoringInput);

      result.forEach((p) => expect(p.reflection).toBeNull());
    });

    it('returns null when there are no records', async () => {
      const result = await run({ idParceira: [10] } as MonitoringInput);

      result.forEach((p) => expect(p.reflection).toBeNull());
    });

    it.each(['', '   ', '\n\t'])(
      'returns null when the reflection is %j',
      async (text) => {
        repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
          makeMonitoring({ customerReflection: text }),
        ]);

        const result = await run({ idParceira: [10] } as MonitoringInput);

        expect(findPillar(result, 'Clientes').reflection).toBeNull();
      },
    );

    it('keeps the original text without trimming it', async () => {
      repository.getLatestMonitoringAdvancePartner.mockResolvedValue([
        makeMonitoring({ deadlineReflection: '  Text with spaces  ' }),
      ]);

      const result = await run({ idParceira: [10] } as MonitoringInput);

      expect(findPillar(result, 'Prazo').reflection).toBe(
        '  Text with spaces  ',
      );
    });
  });

  // ─── 8. Errors ───────────────────────────────────────────────────

  describe('repository errors', () => {
    it('propagates errors from getLatestMonitoringAdvancePartner', async () => {
      repository.getLatestMonitoringAdvancePartner.mockRejectedValue(
        new Error('db down'),
      );

      await expect(run()).rejects.toThrow('db down');
    });

    it('propagates errors from getIndicatorsAdvancePartner', async () => {
      repository.getIndicatorsAdvancePartner.mockRejectedValue(
        new Error('config error'),
      );

      await expect(run()).rejects.toThrow('config error');
    });
  });
});
