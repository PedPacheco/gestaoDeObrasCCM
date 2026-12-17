import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

// O guard é substituído por uma classe simples que guarda as opções recebidas,
// para o teste poder confirmar as áreas permitidas.
vi.mock('src/core/guards/newPermission.guard', () => ({
  AreaViewGuard: vi.fn((options: unknown) => {
    class MockAreaViewGuard {
      static options = options;
      canActivate() {
        return true;
      }
    }
    return MockAreaViewGuard;
  }),
}));

// Os caminhos têm de ser exatamente os que o controller importa
vi.mock('src/interface/helpers/applyPartnerScope.helper', () => ({
  applyPartnerScope: vi.fn(),
}));

vi.mock('src/interface/helpers/export.helpers', () => ({
  setXlsxHeaders: vi.fn(),
}));

import type { ContingencyService } from 'src/application/usecases/contingency.service';
import type { ExportContingencyService } from 'src/application/usecases/export/exportContingency.service';
import { ExportContingencyController } from 'src/interface/controllers/export/exportContingency.controller';
import type { DashboardFilterDTO } from 'src/interface/dtos/contingencyDTO';
import { applyPartnerScope } from 'src/interface/helpers/applyPartnerScope.helper';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';
import { makeReq } from '../../helpers/export.utils';

describe('ExportContingencyController', () => {
  let controller: ExportContingencyController;
  let contingencyService: { findContingencyResourceDispatches: Mock };
  let exportContingencyService: { export: Mock };

  const res = {} as Response;
  const workFilters = {
    startDate: '2025-01-01',
  } as unknown as DashboardFilterDTO;
  const scopedFilters = {
    ...workFilters,
    idParceira: [10],
  } as unknown as DashboardFilterDTO;
  const dispatches = [{ id: 1 }, { id: 2 }];

  let req: ReturnType<typeof makeReq>;

  beforeEach(() => {
    vi.clearAllMocks();

    req = makeReq({ partnerScope: { idParceira: [10] } });

    contingencyService = {
      findContingencyResourceDispatches: vi.fn().mockResolvedValue(dispatches),
    };
    exportContingencyService = {
      export: vi.fn().mockResolvedValue('exported'),
    };

    vi.mocked(applyPartnerScope).mockReturnValue(scopedFilters);

    controller = new ExportContingencyController(
      contingencyService as unknown as ContingencyService,
      exportContingencyService as unknown as ExportContingencyService,
    );
  });

  describe('exportContingency', () => {
    it('should apply the partner scope using the query and the request', async () => {
      await controller.exportContingency(workFilters, res, req);

      expect(applyPartnerScope).toHaveBeenCalledTimes(1);
      expect(applyPartnerScope).toHaveBeenCalledWith(workFilters, req);
    });

    it('should fetch the dispatches using the scoped filters', async () => {
      await controller.exportContingency(workFilters, res, req);

      expect(
        contingencyService.findContingencyResourceDispatches,
      ).toHaveBeenCalledTimes(1);
      expect(
        contingencyService.findContingencyResourceDispatches,
      ).toHaveBeenCalledWith(scopedFilters);
    });

    it('should not query the data when the partner scope cannot be resolved', async () => {
      vi.mocked(applyPartnerScope).mockImplementation(() => {
        throw new Error('Restrição de parceira não resolvida');
      });

      await expect(
        controller.exportContingency(workFilters, res, req),
      ).rejects.toThrow('Restrição de parceira não resolvida');

      expect(
        contingencyService.findContingencyResourceDispatches,
      ).not.toHaveBeenCalled();
      expect(setXlsxHeaders).not.toHaveBeenCalled();
      expect(exportContingencyService.export).not.toHaveBeenCalled();
    });

    it('should set the XLSX headers with the file name', async () => {
      await controller.exportContingency(workFilters, res, req);

      expect(setXlsxHeaders).toHaveBeenCalledWith(
        res,
        'Exportação Recursos Contingência',
      );
    });

    it('should export the dispatches to the response and return the result', async () => {
      const result = await controller.exportContingency(workFilters, res, req);

      expect(exportContingencyService.export).toHaveBeenCalledWith(
        dispatches,
        res,
      );
      expect(result).toBe('exported');
    });

    it('should set the headers before exporting', async () => {
      await controller.exportContingency(workFilters, res, req);

      const headersOrder =
        vi.mocked(setXlsxHeaders).mock.invocationCallOrder[0];
      const exportOrder =
        exportContingencyService.export.mock.invocationCallOrder[0];

      expect(headersOrder).toBeLessThan(exportOrder);
    });

    it('should not set headers or export when fetching the data fails', async () => {
      contingencyService.findContingencyResourceDispatches.mockRejectedValue(
        new Error('DB error'),
      );

      await expect(
        controller.exportContingency(workFilters, res, req),
      ).rejects.toThrow('DB error');

      expect(setXlsxHeaders).not.toHaveBeenCalled();
      expect(exportContingencyService.export).not.toHaveBeenCalled();
    });

    it('should propagate errors thrown by the export service', async () => {
      exportContingencyService.export.mockRejectedValue(
        new Error('Export error'),
      );

      await expect(
        controller.exportContingency(workFilters, res, req),
      ).rejects.toThrow('Export error');
    });
  });

  describe('route metadata', () => {
    const handler = ExportContingencyController.prototype.exportContingency;

    it('should be mapped to GET /exportacao/contingencia', () => {
      expect(
        Reflect.getMetadata(PATH_METADATA, ExportContingencyController),
      ).toBe('exportacao');
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('contingencia');
      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
        RequestMethod.GET,
      );
    });

    it('should be protected by AreaViewGuard allowing areas 8 and 1', () => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);

      expect(guards).toHaveLength(1);
      expect(guards[0].options).toEqual({ allowedAreas: [8, 1] });
    });
  });
});
