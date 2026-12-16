import { TestingModule } from '@nestjs/testing';
import { ExportExecutionReportService } from 'src/application/usecases/export/exportExecutionReport.service';
import { ExportExecutionReportController } from 'src/interface/controllers/export/exportExecutionReport.controller';
import { Mocked } from 'vitest';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  mockProvider,
} from '../../helpers/export.utils';

describe('ExportExecutionReportController', () => {
  let controller: ExportExecutionReportController;

  let exportExecutionReportService: Mocked<ExportExecutionReportService>;

  beforeEach(async () => {
    const module: TestingModule = await createExportTestingModule(
      ExportExecutionReportController,
      [mockProvider(ExportExecutionReportService, ['export'])],
    );

    controller = module.get(ExportExecutionReportController);

    exportExecutionReportService = module.get(ExportExecutionReportService);
  });

  describe('exportExecutionCapacity (GET /capacidade-execucao)', () => {
    it('should set xlsx headers and delegate to export service', async () => {
      const res = makeMockResponse();
      exportExecutionReportService.export.mockResolvedValue(undefined);

      await controller.exportExecutionReport(res);

      assertXlsxHeaders(res, 'Exportação Relatório de Execução');
      expect(exportExecutionReportService.export).toHaveBeenCalledWith(res);
    });
  });
});
