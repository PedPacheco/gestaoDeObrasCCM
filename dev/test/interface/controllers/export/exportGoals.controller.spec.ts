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

import { ExportGoalsService } from 'src/application/usecases/export/exportGoals.service';
import { GoalsService } from 'src/application/usecases/goals.service';
import { ExportGoalsController } from 'src/interface/controllers/export/exportGoals.controller';

import { makeGoal } from '../../../factories/goals.factory';
import {
  assertXlsxHeaders,
  createExportTestingModule,
  makeMockResponse,
  makePartnerReq,
  makeReq,
  mockProvider,
} from '../../helpers/export.utils';

describe('ExportGoalsController', () => {
  let controller: ExportGoalsController;
  let goalsService: Mocked<GoalsService>;
  let exportGoalsService: Mocked<ExportGoalsService>;

  const filters = { idRegional: [2] } as any;

  beforeEach(async () => {
    const module: TestingModule = await createExportTestingModule(
      ExportGoalsController,
      [
        mockProvider(GoalsService, ['getGoals']),
        mockProvider(ExportGoalsService, ['export']),
      ],
    );

    controller = module.get(ExportGoalsController);
    goalsService = module.get(GoalsService);
    exportGoalsService = module.get(ExportGoalsService);

    goalsService.getGoals.mockResolvedValue([makeGoal()]);
    exportGoalsService.export.mockResolvedValue(undefined);
  });

  afterEach(() => vi.clearAllMocks());

  describe('exportGoals (GET /metas)', () => {
    it('should fetch the goals, set headers and export', async () => {
      const res = makeMockResponse();

      await controller.exportGoals(filters, res, makeReq());

      expect(goalsService.getGoals).toHaveBeenCalledWith(filters);
      assertXlsxHeaders(res, 'Exportação Metas');
      expect(exportGoalsService.export).toHaveBeenCalledWith([makeGoal()], res);
    });

    // Defesa em profundidade: em produção o blockPartner impede este caso
    it('should still restrict to the partner if a partner scope reaches it', async () => {
      await controller.exportGoals(
        { ...filters, idParceira: [99] },
        makeMockResponse(),
        makePartnerReq(5),
      );

      expect(goalsService.getGoals).toHaveBeenCalledWith({
        idRegional: [2],
        idParceira: [5],
      });
    });

    it('should not add insufficientPermission (partners are blocked by the guard)', async () => {
      await controller.exportGoals(
        filters,
        makeMockResponse(),
        makePartnerReq(5),
      );

      expect(goalsService.getGoals.mock.calls[0][0]).not.toHaveProperty(
        'insufficientPermission',
      );
    });

    it('should fail without querying when the guard has not run', async () => {
      const res = makeMockResponse();

      await expect(
        controller.exportGoals(
          filters,
          res,
          makeReq({ partnerScope: undefined }),
        ),
      ).rejects.toThrow(InternalServerErrorException);

      expect(goalsService.getGoals).not.toHaveBeenCalled();
      expect(res.setHeader).not.toHaveBeenCalled();
    });

    it('should not set headers or export when fetching the goals fails', async () => {
      const res = makeMockResponse();
      goalsService.getGoals.mockRejectedValue(new Error('DB error'));

      await expect(
        controller.exportGoals(filters, res, makeReq()),
      ).rejects.toThrow('DB error');

      expect(res.setHeader).not.toHaveBeenCalled();
      expect(exportGoalsService.export).not.toHaveBeenCalled();
    });

    it('should propagate errors thrown by the export service', async () => {
      exportGoalsService.export.mockRejectedValue(new Error('Export error'));

      await expect(
        controller.exportGoals(filters, makeMockResponse(), makeReq()),
      ).rejects.toThrow('Export error');
    });
  });

  describe('route metadata', () => {
    const handler = ExportGoalsController.prototype.exportGoals;

    it('should be mapped to GET /exportacao/metas', () => {
      expect(Reflect.getMetadata(PATH_METADATA, ExportGoalsController)).toBe(
        'exportacao',
      );
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('metas');
      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
        RequestMethod.GET,
      );
    });

    it('should be protected by AreaViewGuard allowing areas 8 and 1 and blocking partners', () => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, handler);

      expect(guards).toHaveLength(1);
      expect(guards[0].options).toEqual({
        allowedAreas: [8, 1],
        blockPartner: true,
      });
    });
  });
});
