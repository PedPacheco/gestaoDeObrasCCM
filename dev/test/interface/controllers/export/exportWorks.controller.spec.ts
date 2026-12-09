import { TestingModule } from '@nestjs/testing';
import type { Mocked } from 'vitest';

import { ExportCompletedWorksService } from 'src/application/usecases/export/exportCompletedWorks.service';
import { ExportFinedWorksService } from 'src/application/usecases/export/exportFinedWorks.service';
import { ExportOrdersService } from 'src/application/usecases/export/exportOrders.service';
import { ExportRejectionsService } from 'src/application/usecases/export/exportRejections.service';
import { ExportSuspensionsService } from 'src/application/usecases/export/exportSuspensions.service';
import { ExportWorksInPortfolioService } from 'src/application/usecases/export/exportWorksInPortfolio.service';
import { GetCompletedWorksService } from 'src/application/usecases/works/management/getCompletedWorks.service';
import { GetWorksInPortfolioService } from 'src/application/usecases/works/management/getWorksInPortfolio.service';
import { ExportWorksController } from 'src/interface/controllers/export/exportWorks.controller';

import { InternalServerErrorException, type Type } from '@nestjs/common';
import { GetWorksDTO } from 'src/interface/dtos/worksDto';
import { AuthenticatedRequest } from 'src/interface/types';
import {
  makeCompletedWorksResponse,
  makeWorksInPortfolioOutput,
} from '../../../mocks/services/worksServices.mock';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  makePartnerReq,
  makeReq,
  mockProvider,
} from '../../helpers/export.utils';

import type { Response } from 'express';

/** module.get devolve o tipo real; aqui devolvemos o tipo do mock */
const getMock = <T>(module: TestingModule, token: Type<T>): Mocked<T> =>
  module.get(token) as Mocked<T>;

const PARTNER_ID = 7;

describe('ExportWorksController', () => {
  let controller: ExportWorksController;
  let getWorksInPortfolioService: Mocked<GetWorksInPortfolioService>;
  let getCompletedWorksService: Mocked<GetCompletedWorksService>;
  let exportWorksInPortfolioService: Mocked<ExportWorksInPortfolioService>;
  let exportCompletedWorksService: Mocked<ExportCompletedWorksService>;
  let exportFinedWorksService: Mocked<ExportFinedWorksService>;
  let exportSuspensionsService: Mocked<ExportSuspensionsService>;
  let exportRejectionsService: Mocked<ExportRejectionsService>;
  let exportOrdersService: Mocked<ExportOrdersService>;

  beforeEach(async () => {
    const module = await createExportTestingModule(ExportWorksController, [
      mockProvider(GetWorksInPortfolioService, ['getWorksInPortfolio']),
      mockProvider(GetCompletedWorksService, ['getCompletedWorks']),
      mockProvider(ExportWorksInPortfolioService, ['export']),
      mockProvider(ExportCompletedWorksService, ['export']),
      mockProvider(ExportFinedWorksService, ['export']),
      mockProvider(ExportSuspensionsService, ['export']),
      mockProvider(ExportRejectionsService, ['export']),
      mockProvider(ExportOrdersService, ['export']),
    ]);

    controller = module.get(ExportWorksController);
    getWorksInPortfolioService = getMock(module, GetWorksInPortfolioService);
    getCompletedWorksService = getMock(module, GetCompletedWorksService);
    exportWorksInPortfolioService = getMock(
      module,
      ExportWorksInPortfolioService,
    );
    exportCompletedWorksService = getMock(module, ExportCompletedWorksService);
    exportFinedWorksService = getMock(module, ExportFinedWorksService);
    exportSuspensionsService = getMock(module, ExportSuspensionsService);
    exportRejectionsService = getMock(module, ExportRejectionsService);
    exportOrdersService = getMock(module, ExportOrdersService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // Endpoints restricted by partner scope
  // -------------------------------------------------------------------------
  describe.each([
    {
      method: 'exportWorksInPortfolio',
      filename: 'Exportação obras em carteira',
      call: (f: GetWorksDTO, res: Response, req: AuthenticatedRequest) =>
        controller.exportWorksInPortfolio(f, res, req),
      fetch: () => getWorksInPortfolioService.getWorksInPortfolio,
      exporter: () => exportWorksInPortfolioService.export,
      makeData: () => makeWorksInPortfolioOutput(),
    },
    {
      method: 'exportCompletedWorks',
      filename: 'Exportação obras executadas',
      call: (f: GetWorksDTO, res: Response, req: AuthenticatedRequest) =>
        controller.exportCompletedWorks(f, res, req),
      fetch: () => getCompletedWorksService.getCompletedWorks,
      exporter: () => exportCompletedWorksService.export,
      makeData: () => makeCompletedWorksResponse(),
    },
  ])('$method', ({ filename, call, fetch, exporter, makeData }) => {
    let data: ReturnType<typeof makeData>;
    let res: Mocked<Response>;
    const makeFilters = () => ({ page: 1, idRegional: [2] }) as GetWorksDTO;

    beforeEach(() => {
      data = makeData();
      res = makeMockResponse();
      fetch().mockResolvedValue(data as never);
      exporter().mockResolvedValue(undefined);
    });

    it('should restrict partner users, set xlsx headers and delegate to export service', async () => {
      const filters = makeFilters();

      await call(filters, res, makePartnerReq(PARTNER_ID));

      expect(fetch()).toHaveBeenCalledWith({
        ...filters,
        idParceira: [PARTNER_ID],
        insufficientPermission: true,
      });
      assertXlsxHeaders(res, filename);
      expect(exporter()).toHaveBeenCalledWith(data, res);
    });

    it('should override the partner filter sent in the query for partner users', async () => {
      await call(
        { ...makeFilters(), idParceira: [99] },
        res,
        makePartnerReq(PARTNER_ID),
      );

      expect(fetch()).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [PARTNER_ID] }),
      );
    });

    it('should not change the filters for internal users', async () => {
      const filters = makeFilters();

      await call(filters, res, makeReq());

      expect(fetch()).toHaveBeenCalledWith(filters);
      assertXlsxHeaders(res, filename);
      expect(exporter()).toHaveBeenCalledWith(data, res);
    });

    it('should not mutate the received filters', async () => {
      const filters = makeFilters();
      const snapshot = structuredClone(filters);

      await call(filters, res, makePartnerReq(PARTNER_ID));

      expect(filters).toEqual(snapshot);
    });

    it('should throw InternalServerErrorException when the guard did not resolve the partner scope', async () => {
      await expect(
        call(makeFilters(), res, makeReq({ partnerScope: undefined })),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(fetch()).not.toHaveBeenCalled();
      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exporter()).not.toHaveBeenCalled();
    });

    it('should propagate fetch errors without setting headers or exporting', async () => {
      const error = new Error('Database unavailable');
      fetch().mockRejectedValue(error);

      await expect(call(makeFilters(), res, makeReq())).rejects.toBe(error);

      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exporter()).not.toHaveBeenCalled();
    });
  });

  // -------------------------------------------------------------------------
  // exportFinedWorks (date range)
  // -------------------------------------------------------------------------
  describe('exportFinedWorks', () => {
    it('should set xlsx headers and forward the date range to the export service', async () => {
      const res = makeMockResponse();
      exportFinedWorksService.export.mockResolvedValue(undefined);

      await controller.exportFinedWorks(res, '2025-01-01', '2025-01-31');

      assertXlsxHeaders(res, 'Exportação a serem multadas');
      expect(exportFinedWorksService.export).toHaveBeenCalledWith(
        res,
        '2025-01-01',
        '2025-01-31',
      );
    });

    it('should forward undefined dates when startDate and endDate are omitted', async () => {
      const res = makeMockResponse();
      exportFinedWorksService.export.mockResolvedValue(undefined);

      await controller.exportFinedWorks(res);

      expect(exportFinedWorksService.export).toHaveBeenCalledWith(
        res,
        undefined,
        undefined,
      );
    });
  });

  // -------------------------------------------------------------------------
  // Endpoints without filters
  // -------------------------------------------------------------------------
  describe.each([
    {
      method: 'exportSuspensions',
      filename: 'Exportação Suspensões',
      call: (res: Response) => controller.exportSuspensions(res),
      exporter: () => exportSuspensionsService.export,
    },
    {
      method: 'exportRejections',
      filename: 'Exportação das reprovações',
      call: (res: Response) => controller.exportRejections(res),
      exporter: () => exportRejectionsService.export,
    },
    {
      method: 'exportOrders',
      filename: 'Exportação Ordens/Diagramas',
      call: (res: Response) => controller.exportOrders(res),
      exporter: () => exportOrdersService.export,
    },
  ])('$method', ({ filename, call, exporter }) => {
    it('should set xlsx headers and delegate to the export service', async () => {
      const res = makeMockResponse();
      exporter().mockResolvedValue(undefined);

      await call(res);

      assertXlsxHeaders(res, filename);
      expect(exporter()).toHaveBeenCalledWith(res);
    });
  });
});
