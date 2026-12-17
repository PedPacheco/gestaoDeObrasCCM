import {
  InternalServerErrorException,
  NotFoundException,
  type Type,
} from '@nestjs/common';
import type { TestingModule } from '@nestjs/testing';
import type { Response } from 'express';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mocked,
} from 'vitest';

import { ExportExcelServicesService } from 'src/application/usecases/export/services/exportExcelServices.service';
import {
  ExportPdfServicesService,
  type ExportServicesPdfOutput,
} from 'src/application/usecases/export/services/exportPdfServices.service';
import { ExportServicesService } from 'src/application/usecases/services/exportServices.service';
import { ExportServicesController } from 'src/interface/controllers/export/exportServices.controller';

import {
  assertPdfHeaders,
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  makePartnerReq,
  makeReq,
  mockProvider,
} from '../../helpers/export.utils';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
/** Tipo do DTO obtido a partir do próprio controller (evita depender do caminho) */
type ExportServicesFilters = Parameters<
  ExportServicesController['exportServices']
>[0];

const FILENAME = 'Exportacao Serviços e Materiais';
const PARTNER_ID = 5;

const getMock = <T>(module: TestingModule, token: Type<T>): Mocked<T> =>
  module.get(token) as Mocked<T>;

const makeFilters = (
  overrides: Partial<ExportServicesFilters> = {},
): ExportServicesFilters =>
  ({
    dataInicial: '20/05/2026',
    dataFinal: '22/05/2026',
    idEquipe: ['LV01'],
    fileType: 'pdf',
    ...overrides,
  }) as ExportServicesFilters;

describe('ExportServicesController', () => {
  let controller: ExportServicesController;
  let exportServicesService: Mocked<ExportServicesService>;
  let exportPdfServicesService: Mocked<ExportPdfServicesService>;
  let exportExcelServicesService: Mocked<ExportExcelServicesService>;

  beforeEach(async () => {
    const module = await createExportTestingModule(ExportServicesController, [
      mockProvider(ExportServicesService, ['getServicesToExportation']),
      mockProvider(ExportPdfServicesService, ['export']),
      mockProvider(ExportExcelServicesService, ['export']),
    ]);

    controller = module.get(ExportServicesController);
    exportServicesService = getMock(module, ExportServicesService);
    exportPdfServicesService = getMock(module, ExportPdfServicesService);
    exportExcelServicesService = getMock(module, ExportExcelServicesService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('exportServices (GET /exportacao/servicos)', () => {
    let res: Mocked<Response>;
    let data: ExportServicesPdfOutput[];

    beforeEach(() => {
      res = makeMockResponse();
      data = [{} as ExportServicesPdfOutput];
      exportServicesService.getServicesToExportation.mockResolvedValue(
        data as never,
      );
      exportPdfServicesService.export.mockResolvedValue(undefined as never);
      exportExcelServicesService.export.mockResolvedValue(undefined as never);
    });

    // -----------------------------------------------------------------------
    // File type
    // -----------------------------------------------------------------------
    describe.each([
      {
        fileType: 'pdf',
        assertHeaders: assertPdfHeaders,
        exporter: () => exportPdfServicesService.export,
        other: () => exportExcelServicesService.export,
      },
      {
        fileType: 'excel',
        assertHeaders: assertXlsxHeaders,
        exporter: () => exportExcelServicesService.export,
        other: () => exportPdfServicesService.export,
      },
    ])(
      'when fileType is $fileType',
      ({ fileType, assertHeaders, exporter, other }) => {
        it('should set the matching headers and delegate to the matching export service', async () => {
          await controller.exportServices(
            makeFilters({ fileType } as Partial<ExportServicesFilters>),
            res,
            makeReq(),
          );

          assertHeaders(res, FILENAME);
          expect(exporter()).toHaveBeenCalledWith(data, res);
          expect(other()).not.toHaveBeenCalled();
        });
      },
    );

    it('should fall back to excel when fileType is not pdf', async () => {
      await controller.exportServices(
        makeFilters({ fileType: undefined } as Partial<ExportServicesFilters>),
        res,
        makeReq(),
      );

      assertXlsxHeaders(res, FILENAME);
      expect(exportExcelServicesService.export).toHaveBeenCalledWith(data, res);
      expect(exportPdfServicesService.export).not.toHaveBeenCalled();
    });

    // -----------------------------------------------------------------------
    // Partner scope
    // -----------------------------------------------------------------------
    describe('partner scope', () => {
      it('should not change the filters for internal users', async () => {
        const filters = makeFilters({
          idParceira: [2],
        } as Partial<ExportServicesFilters>);

        await controller.exportServices(filters, res, makeReq());

        expect(
          exportServicesService.getServicesToExportation,
        ).toHaveBeenCalledWith(filters);
      });

      it('should restrict partner users to their partner and flag insufficient permission', async () => {
        const filters = makeFilters();

        await controller.exportServices(
          filters,
          res,
          makePartnerReq(PARTNER_ID),
        );

        expect(
          exportServicesService.getServicesToExportation,
        ).toHaveBeenCalledWith({
          ...filters,
          idParceira: [PARTNER_ID],
        });
      });

      it('should override the partner filter sent in the query for partner users', async () => {
        await controller.exportServices(
          makeFilters({ idParceira: [99] } as Partial<ExportServicesFilters>),
          res,
          makePartnerReq(PARTNER_ID),
        );

        expect(
          exportServicesService.getServicesToExportation,
        ).toHaveBeenCalledWith(
          expect.objectContaining({ idParceira: [PARTNER_ID] }),
        );
      });

      it('should not mutate the received filters', async () => {
        const filters = makeFilters();
        const snapshot = structuredClone(filters);

        await controller.exportServices(
          filters,
          res,
          makePartnerReq(PARTNER_ID),
        );

        expect(filters).toEqual(snapshot);
      });

      it('should throw InternalServerErrorException when the guard did not resolve the partner scope', async () => {
        await expect(
          controller.exportServices(
            makeFilters(),
            res,
            makeReq({ partnerScope: undefined }),
          ),
        ).rejects.toBeInstanceOf(InternalServerErrorException);

        expect(
          exportServicesService.getServicesToExportation,
        ).not.toHaveBeenCalled();
        expect(res.setHeader).not.toHaveBeenCalled();
      });
    });

    // -----------------------------------------------------------------------
    // Errors
    // -----------------------------------------------------------------------
    describe('errors', () => {
      it('should throw NotFoundException and not touch the response when no data is returned', async () => {
        exportServicesService.getServicesToExportation.mockResolvedValue([]);

        const promise = controller.exportServices(
          makeFilters(),
          res,
          makeReq(),
        );

        await expect(promise).rejects.toBeInstanceOf(NotFoundException);
        await expect(promise).rejects.toThrow(
          'Nenhuma obra encontrada para os filtros informados.',
        );
        expect(res.setHeader).not.toHaveBeenCalled();
        expect(exportPdfServicesService.export).not.toHaveBeenCalled();
        expect(exportExcelServicesService.export).not.toHaveBeenCalled();
      });

      it('should propagate service errors without setting headers or exporting', async () => {
        const error = new Error('Database unavailable');
        exportServicesService.getServicesToExportation.mockRejectedValue(error);

        await expect(
          controller.exportServices(makeFilters(), res, makeReq()),
        ).rejects.toBe(error);

        expect(res.setHeader).not.toHaveBeenCalled();
        expect(exportPdfServicesService.export).not.toHaveBeenCalled();
        expect(exportExcelServicesService.export).not.toHaveBeenCalled();
      });
    });
  });
});
