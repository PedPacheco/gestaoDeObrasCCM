import { RequestMethod } from '@nestjs/common';
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants.js';
import type { ComplaintsAndOmbudsmansOfficeService } from 'src/application/usecases/complaintsAndOmbudsmansOffice.service';
import { ComplaintsAndOmbudsmansOfficeController } from 'src/interface/controllers/complaintsAndOmbudsmansOffice.controller';
import type { ComplaintsAndOmbudsmansOfficeDTO } from 'src/interface/dtos/complaintsAndOmbudsmansOfficeDTO';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  class FakeAreaViewGuard {
    canActivate() {
      return true;
    }
  }

  // não é um vi.fn(): não é limpo por clearMocks / mockReset / restoreMocks
  const areaViewGuardCalls: unknown[][] = [];

  return {
    FakeAreaViewGuard,
    areaViewGuardCalls,
    AreaViewGuard: (...args: unknown[]) => {
      areaViewGuardCalls.push(args);
      return FakeAreaViewGuard;
    },
  };
});

vi.mock('src/core/guards/newPermission.guard', () => ({
  AreaViewGuard: mocks.AreaViewGuard,
}));

vi.mock(
  'src/application/usecases/complaintsAndOmbudsmansOffice.service',
  () => ({
    ComplaintsAndOmbudsmansOfficeService: class {},
  }),
);

describe('ComplaintsAndOmbudsmansOfficeController', () => {
  let controller: ComplaintsAndOmbudsmansOfficeController;
  let service: { getMetrics: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    service = { getMetrics: vi.fn() };
    controller = new ComplaintsAndOmbudsmansOfficeController(
      service as unknown as ComplaintsAndOmbudsmansOfficeService,
    );
  });

  describe('route metadata', () => {
    it('is mapped to the "reclamacoes-ouvidoria" path', () => {
      expect(
        Reflect.getMetadata(
          PATH_METADATA,
          ComplaintsAndOmbudsmansOfficeController,
        ),
      ).toBe('reclamacoes-ouvidoria');
    });

    it('exposes getMetrics as a GET endpoint on the controller root', () => {
      const handler =
        ComplaintsAndOmbudsmansOfficeController.prototype.getMetrics;

      expect(Reflect.getMetadata(METHOD_METADATA, handler)).toBe(
        RequestMethod.GET,
      );
      expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe('/');
    });

    it('builds the area guard allowing only areas 8 and 1', () => {
      expect(mocks.areaViewGuardCalls).toHaveLength(1);
      expect(mocks.areaViewGuardCalls[0]).toEqual([{ allowedAreas: [8, 1] }]);
    });

    it('protects getMetrics with the area guard', () => {
      const handler =
        ComplaintsAndOmbudsmansOfficeController.prototype.getMetrics;

      expect(Reflect.getMetadata(GUARDS_METADATA, handler)).toEqual([
        mocks.FakeAreaViewGuard,
      ]);
    });
  });

  describe('getMetrics', () => {
    it('is defined', () => {
      expect(controller).toBeDefined();
      expect(controller.getMetrics).toBeTypeOf('function');
    });

    it('forwards the received filters to the service unchanged', async () => {
      const filters = {
        idParceira: [3],
        ano: [2026],
      } as unknown as ComplaintsAndOmbudsmansOfficeDTO;
      service.getMetrics.mockResolvedValue([]);

      await controller.getMetrics(filters);

      expect(service.getMetrics).toHaveBeenCalledTimes(1);
      expect(service.getMetrics.mock.calls[0]?.[0]).toBe(filters);
    });

    it('returns exactly what the service resolves', async () => {
      const filters = {} as ComplaintsAndOmbudsmansOfficeDTO;
      const metrics = { total: 10, procedentes: 4, improcedentes: 6 };
      service.getMetrics.mockResolvedValue(metrics);

      await expect(controller.getMetrics(filters)).resolves.toBe(metrics);
    });

    it('works with an empty filter object', async () => {
      const filters = {} as ComplaintsAndOmbudsmansOfficeDTO;
      service.getMetrics.mockResolvedValue([]);

      await expect(controller.getMetrics(filters)).resolves.toEqual([]);
      expect(service.getMetrics).toHaveBeenCalledWith({});
    });

    it('propagates errors thrown by the service', async () => {
      const error = new Error('database unavailable');
      service.getMetrics.mockRejectedValue(error);

      await expect(
        controller.getMetrics({} as ComplaintsAndOmbudsmansOfficeDTO),
      ).rejects.toBe(error);
    });
  });
});
