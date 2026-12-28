import { InternalServerErrorException, RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import type { TestingModule } from '@nestjs/testing';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mocked,
} from 'vitest';

// Mantém os outros exports reais (ex.: AreaEditGuard) e só troca o AreaViewGuard
vi.mock('src/core/guards/newPermission.guard', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('src/core/guards/newPermission.guard')
  >()),
  AreaViewGuard: vi.fn((options?: unknown) => {
    class MockAreaViewGuard {
      static options = options;
      canActivate() {
        return true;
      }
    }
    return MockAreaViewGuard;
  }),
}));

import { ExportMonthlyForecastSummaryService } from 'src/application/usecases/export/exportMonthlyForecastSummary.service';
import { ExportMonthlyMOSummaryService } from 'src/application/usecases/export/exportMonthlySummary.service';
import { ExportScheduleService } from 'src/application/usecases/export/exportSchedule.service';
import { MonthlySummaryService } from 'src/application/usecases/works/schedule/getMonthlySummary.service';
import { GetMonthlySummaryForecastService } from 'src/application/usecases/works/schedule/getMonthlySummaryForecast.service';
import { GetScheduleValuesService } from 'src/application/usecases/works/schedule/getScheduleValues.service';
import { ExportScheduleController } from 'src/interface/controllers/export/exportSchedule.controller';

import { makeScheduleValuesResponse } from '../../../factories/schedule.factory';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  makePartnerReq,
  makeReq,
  mockProvider,
} from '../../helpers/export.utils';

const firstSummary = { rows: [{ label: 'Janeiro', value: 100 }] };
const secondSummary = { rows: [{ label: 'Fevereiro', value: 200 }] };

describe('ExportScheduleController', () => {
  let controller: ExportScheduleController;
  let getScheduleValuesService: Mocked<GetScheduleValuesService>;
  let monthlyMOSummaryService: Mocked<MonthlySummaryService>;
  let monthlyForecastSummaryService: Mocked<GetMonthlySummaryForecastService>;
  let exportScheduleService: Mocked<ExportScheduleService>;
  let exportMonthlyMOSummaryService: Mocked<ExportMonthlyMOSummaryService>;
  let exportMonthlyForecastSummaryService: Mocked<ExportMonthlyForecastSummaryService>;

  beforeEach(async () => {
    // Só as 6 dependências atuais: se o construtor mudar, o compile falha
    const module: TestingModule = await createExportTestingModule(
      ExportScheduleController,
      [
        mockProvider(GetScheduleValuesService, ['getValues']),
        mockProvider(MonthlySummaryService, ['getSummaries']),
        mockProvider(GetMonthlySummaryForecastService, [
          'getSummary',
          'getSecondSummary',
        ]),
        mockProvider(ExportScheduleService, ['export']),
        mockProvider(ExportMonthlyMOSummaryService, ['export']),
        mockProvider(ExportMonthlyForecastSummaryService, ['export']),
      ],
    );

    controller = module.get(ExportScheduleController);
    getScheduleValuesService = module.get(GetScheduleValuesService);
    monthlyMOSummaryService = module.get(MonthlySummaryService);
    monthlyForecastSummaryService = module.get(
      GetMonthlySummaryForecastService,
    );
    exportScheduleService = module.get(ExportScheduleService);
    exportMonthlyMOSummaryService = module.get(ExportMonthlyMOSummaryService);
    exportMonthlyForecastSummaryService = module.get(
      ExportMonthlyForecastSummaryService,
    );

    getScheduleValuesService.getValues.mockResolvedValue(
      makeScheduleValuesResponse(),
    );
    monthlyMOSummaryService.getSummaries.mockResolvedValue({
      firstSummary: {
        summary: firstSummary,
        totals: {},
        contractValueByMonth: { monthlyValue: 0 },
      } as any,
      secondSummary: {
        summary: secondSummary,
        totals: {},
      } as any,
    });
    monthlyForecastSummaryService.getSummary.mockResolvedValue({
      summary: firstSummary,
      totals: {},
    } as any);
    monthlyForecastSummaryService.getSecondSummary.mockResolvedValue({
      summary: secondSummary,
      totals: {},
    } as any);
    exportScheduleService.export.mockResolvedValue(undefined);
    exportMonthlyMOSummaryService.export.mockResolvedValue(undefined);
    exportMonthlyForecastSummaryService.export.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it.each([
    'exportGoals',
    'exportForecast',
    'exportExecutionCapacity',
    'exportExecutionReport',
  ])('should no longer expose %s (moved to its own controller)', (method) => {
    expect((controller as any)[method]).toBeUndefined();
  });

  // ───────────────────────────── /programacao
  describe('exportSchedule (GET /programacao)', () => {
    const filters = { idRegional: [1] } as any;

    it('should restrict the query to the partner, set headers and export only the works', async () => {
      const res = makeMockResponse();

      await controller.exportSchedule(filters, res, makePartnerReq(1));

      expect(getScheduleValuesService.getValues).toHaveBeenCalledWith({
        idRegional: [1],
        idParceira: [1],
      });
      assertXlsxHeaders(res, 'Exportação Programação');
      expect(exportScheduleService.export).toHaveBeenCalledWith(
        makeScheduleValuesResponse().works,
        res,
      );
    });

    it('should override idParceira sent in the query (bypass attempt)', async () => {
      await controller.exportSchedule(
        { idParceira: [99] } as any,
        makeMockResponse(),
        makePartnerReq(1),
      );

      expect(getScheduleValuesService.getValues).toHaveBeenCalledWith({
        idParceira: [1],
      });
    });

    it('should pass the filters unchanged for an INTERNO user', async () => {
      await controller.exportSchedule(filters, makeMockResponse(), makeReq());

      expect(getScheduleValuesService.getValues).toHaveBeenCalledWith(filters);
    });

    it('should fail without querying when the guard has not run', async () => {
      const res = makeMockResponse();

      await expect(
        controller.exportSchedule(
          filters,
          res,
          makeReq({ partnerScope: undefined }),
        ),
      ).rejects.toThrow(InternalServerErrorException);

      expect(getScheduleValuesService.getValues).not.toHaveBeenCalled();
      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exportScheduleService.export).not.toHaveBeenCalled();
    });

    it('should not set headers or export when fetching the data fails', async () => {
      const res = makeMockResponse();
      getScheduleValuesService.getValues.mockRejectedValue(
        new Error('DB error'),
      );

      await expect(
        controller.exportSchedule(filters, res, makeReq()),
      ).rejects.toThrow('DB error');

      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exportScheduleService.export).not.toHaveBeenCalled();
    });

    it('should propagate errors thrown by the export service', async () => {
      exportScheduleService.export.mockRejectedValue(new Error('Export error'));

      await expect(
        controller.exportSchedule(filters, makeMockResponse(), makeReq()),
      ).rejects.toThrow('Export error');
    });
  });

  // ───────────────────────────── /resumo-mensal e /resumo-mensal-forecast
  describe.each([
    {
      method: 'exportMonthlyMOSummary',
      fileName: 'Exportação Resumo Mensal - Mão de Obra',
      source: () => monthlyMOSummaryService,
      exporter: () => exportMonthlyMOSummaryService,
    },
    {
      method: 'exportMonthlyForecastSummary',
      fileName: 'Exportação Resumo Mensal - Forecast',
      source: () => monthlyForecastSummaryService,
      exporter: () => exportMonthlyForecastSummaryService,
    },
  ] as const)('$method', ({ method, fileName, source, exporter }) => {
    const filters = { date: '03/2025', idRegional: [1] } as any;
    const isMonthly = method === 'exportMonthlyMOSummary';

    const run = (req = makeReq(), res = makeMockResponse()) =>
      controller[method](filters, res, req);

    it('should fetch both summaries, set headers and export only the summary arrays', async () => {
      const res = makeMockResponse();

      await run(makeReq(), res);

      if (isMonthly) {
        expect(monthlyMOSummaryService.getSummaries).toHaveBeenCalledWith(
          filters,
        );
      } else {
        expect(source().getSummary).toHaveBeenCalledWith(filters);
        expect(source().getSecondSummary).toHaveBeenCalledWith(filters);
      }
      assertXlsxHeaders(res, fileName);
      expect(exporter().export).toHaveBeenCalledWith(
        firstSummary,
        secondSummary,
        res,
      );
    });

    // Em produção o blockPartner impede este caso. O teste garante que o
    // applyPartnerScope continua a proteger se alguém retirar o blockPartner.
    it('should still restrict to the partner if a partner scope reaches it (defence in depth)', async () => {
      await run(makePartnerReq(2));

      const expected = { ...filters, idParceira: [2] };
      if (isMonthly) {
        expect(monthlyMOSummaryService.getSummaries).toHaveBeenCalledWith(
          expected,
        );
      } else {
        expect(source().getSummary).toHaveBeenCalledWith(expected);
        expect(source().getSecondSummary).toHaveBeenCalledWith(expected);
      }
    });

    it('should combine or start the summary requests before exporting', async () => {
      if (isMonthly) {
        monthlyMOSummaryService.getSummaries.mockImplementation(
          () =>
            new Promise((resolve) => {
              setTimeout(
                () =>
                  resolve({
                    firstSummary: {
                      summary: firstSummary,
                      totals: {},
                    } as any,
                    secondSummary: {
                      summary: secondSummary,
                      totals: {},
                    } as any,
                  }),
                0,
              );
            }),
        );

        const pending = run();
        expect(exporter().export).not.toHaveBeenCalled();
        await pending;
        expect(exporter().export).toHaveBeenCalledTimes(1);
        return;
      }

      let releaseFirst!: () => void;
      source().getSummary.mockImplementation(
        () =>
          new Promise((resolve) => {
            releaseFirst = () =>
              resolve({ summary: firstSummary, totals: {} } as any);
          }) as any,
      );

      const pending = run();

      // A primeira ainda não resolveu, mas a segunda já foi disparada
      expect(source().getSecondSummary).toHaveBeenCalledTimes(1);
      expect(exporter().export).not.toHaveBeenCalled();

      releaseFirst();
      await pending;
      expect(exporter().export).toHaveBeenCalledTimes(1);
    });

    it('should not set headers or export when one of the summaries fails', async () => {
      const res = makeMockResponse();
      if (isMonthly) {
        monthlyMOSummaryService.getSummaries.mockRejectedValue(
          new Error('DB error'),
        );
      } else {
        source().getSecondSummary.mockRejectedValue(new Error('DB error'));
      }

      await expect(run(makeReq(), res)).rejects.toThrow('DB error');

      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exporter().export).not.toHaveBeenCalled();
    });

    it('should fail without querying when the guard has not run', async () => {
      await expect(run(makeReq({ partnerScope: undefined }))).rejects.toThrow(
        InternalServerErrorException,
      );

      if (isMonthly) {
        expect(monthlyMOSummaryService.getSummaries).not.toHaveBeenCalled();
      } else {
        expect(source().getSummary).not.toHaveBeenCalled();
        expect(source().getSecondSummary).not.toHaveBeenCalled();
      }
    });

    it('should propagate errors thrown by the export service', async () => {
      exporter().export.mockRejectedValue(new Error('Export error'));

      await expect(run()).rejects.toThrow('Export error');
    });
  });

  // ───────────────────────────── metadados
  describe('route metadata', () => {
    it('should be mounted under /exportacao', () => {
      expect(Reflect.getMetadata(PATH_METADATA, ExportScheduleController)).toBe(
        'exportacao',
      );
    });

    it.each([
      // AreaViewGuard() sem opções: qualquer área; parceiros limitados pelo scope
      ['exportSchedule', 'programacao', undefined],
      [
        'exportMonthlyMOSummary',
        'resumo-mensal',
        { allowedAreas: [8, 1], blockPartner: true },
      ],
      [
        'exportMonthlyForecastSummary',
        'resumo-mensal-forecast',
        { allowedAreas: [8, 1], blockPartner: true },
      ],
    ] as const)(
      '%s → GET /%s with AreaViewGuard(%o)',
      (method, path, options) => {
        const handler = ExportScheduleController.prototype[method];

        expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(path);
        expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
          RequestMethod.GET,
        );

        const guards = Reflect.getMetadata(GUARDS_METADATA, handler);
        expect(guards).toHaveLength(1);
        expect(guards[0].options).toEqual(options);
      },
    );
  });
});
