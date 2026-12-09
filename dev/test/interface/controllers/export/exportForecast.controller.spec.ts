import { TestingModule } from '@nestjs/testing';
import { ExportForecastService } from 'src/application/usecases/export/exportForecast.service';
import { ExportForecastController } from 'src/interface/controllers/export/exportForecast.controller';
import { Mocked } from 'vitest';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  mockProvider,
} from '../../helpers/export.utils';

describe('ExportForecastController', () => {
  let controller: ExportForecastController;

  let exportForecastService: Mocked<ExportForecastService>;

  beforeEach(async () => {
    const module: TestingModule = await createExportTestingModule(
      ExportForecastController,
      [mockProvider(ExportForecastService, ['export'])],
    );

    controller = module.get(ExportForecastController);

    exportForecastService = module.get(ExportForecastService);
  });

  describe('exportExecutionCapacity (GET /capacidade-execucao)', () => {
    it('should set xlsx headers and delegate to export service', async () => {
      const res = makeMockResponse();
      exportForecastService.export.mockResolvedValue(undefined);

      await controller.exportForecast(res);

      assertXlsxHeaders(res, 'Exportação do Forecast');
      expect(exportForecastService.export).toHaveBeenCalledWith(res);
    });
  });
});
