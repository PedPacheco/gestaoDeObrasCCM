import { TestingModule } from '@nestjs/testing';
import { ExportExecutionCapacityService } from 'src/application/usecases/export/exportExecutionCapacity.service';
import { ExportExecutionCapacityController } from 'src/interface/controllers/export/exportExecutionCapacity.controller';
import { Mocked } from 'vitest';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  mockProvider,
} from '../../helpers/export.utils';

describe('ExportExecutionCapacityController', () => {
  let controller: ExportExecutionCapacityController;

  let exportExecutionCapacityService: Mocked<ExportExecutionCapacityService>;

  beforeEach(async () => {
    const module: TestingModule = await createExportTestingModule(
      ExportExecutionCapacityController,
      [mockProvider(ExportExecutionCapacityService, ['export'])],
    );

    controller = module.get(ExportExecutionCapacityController);

    exportExecutionCapacityService = module.get(ExportExecutionCapacityService);
  });

  describe('exportExecutionCapacity (GET /capacidade-execucao)', () => {
    it('should set xlsx headers and delegate to export service', async () => {
      const res = makeMockResponse();
      exportExecutionCapacityService.export.mockResolvedValue(undefined);

      await controller.exportExecutionCapacity(res);

      assertXlsxHeaders(res, 'Exportação capacidade de execução');
      expect(exportExecutionCapacityService.export).toHaveBeenCalledWith(res);
    });
  });
});
