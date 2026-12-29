import {
  HttpStatus,
  RequestMethod,
} from '@nestjs/common';
import {
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GapAnalysisAuditController } from 'src/interface/controllers/gap-analysis-audit.controller';

describe('GapAnalysisAuditController', () => {
  const service = {
    findAll: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  let controller: GapAnalysisAuditController;

  beforeEach(() => {
    vi.resetAllMocks();
    controller = new GapAnalysisAuditController(service as never);
  });

  it('registers the gap-analysis routes and HTTP methods', () => {
    expect(Reflect.getMetadata(PATH_METADATA, GapAnalysisAuditController)).toBe(
      'gap-analysis',
    );
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        GapAnalysisAuditController.prototype.findAll,
      ),
    ).toBe(RequestMethod.GET);
    expect(
      Reflect.getMetadata(
        PATH_METADATA,
        GapAnalysisAuditController.prototype.createMany,
      ),
    ).toBe('batch');
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        GapAnalysisAuditController.prototype.update,
      ),
    ).toBe(RequestMethod.PATCH);
    expect(
      Reflect.getMetadata(
        METHOD_METADATA,
        GapAnalysisAuditController.prototype.delete,
      ),
    ).toBe(RequestMethod.DELETE);
  });

  it('returns findAll data with HTTP 200', async () => {
    const data = [{ id: 1 }];
    service.findAll.mockResolvedValue(data);

    await expect(controller.findAll()).resolves.toEqual({
      statusCode: HttpStatus.OK,
      data,
    });
  });

  it('creates a single audit with HTTP 201', async () => {
    const dto = { id_parceira: 5 };
    const data = { id: 10 };
    service.create.mockResolvedValue(data);

    await expect(controller.create(dto as never)).resolves.toEqual({
      statusCode: HttpStatus.CREATED,
      data,
    });
    expect(service.create).toHaveBeenCalledWith(dto);
  });

  it('creates a batch from dto.items and returns HTTP 201', async () => {
    const items = [{ id_parceira: 1 }, { id_parceira: 2 }];
    service.createMany.mockResolvedValue({ count: 2 });

    await expect(
      controller.createMany({ items } as never),
    ).resolves.toEqual({
      statusCode: HttpStatus.CREATED,
      data: { count: 2 },
    });
    expect(service.createMany).toHaveBeenCalledWith(items);
  });

  it('passes id and dto to update and returns HTTP 200', async () => {
    const dto = { id_parceira: 6 };
    const data = { id: 12 };
    service.update.mockResolvedValue(data);

    await expect(controller.update(12, dto as never)).resolves.toEqual({
      statusCode: HttpStatus.OK,
      data,
    });
    expect(service.update).toHaveBeenCalledWith(12, dto);
  });

  it('passes id to delete and returns HTTP 200', async () => {
    const data = { id: 13 };
    service.delete.mockResolvedValue(data);

    await expect(controller.delete(13)).resolves.toEqual({
      statusCode: HttpStatus.OK,
      data,
    });
    expect(service.delete).toHaveBeenCalledWith(13);
  });
});
