import { HttpStatus, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mocked,
} from 'vitest';

import { ExecutionReportService } from 'src/application/usecases/executionReport.service'; // ajuste o caminho
import { ExecutionReportController } from 'src/interface/controllers/executionReport.controller';
import type { UpdateExecutionReportDTO } from 'src/interface/dtos/executionReportDTO';
import { mockUpdateExecutionReportDTO } from '../../mocks/mocksExecutionReport';
import { makeReq } from '../helpers/export.utils';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const WORK_ID = 10;
const REPORT_ID = 1;
const USER_ID = 42;

const makeBody = (): UpdateExecutionReportDTO =>
  ({
    executionReportData: mockUpdateExecutionReportDTO,
  }) as unknown as UpdateExecutionReportDTO;

const makeFile = (name = 'relatorio.pdf'): Express.Multer.File =>
  ({
    fieldname: 'files',
    originalname: name,
    mimetype: 'application/pdf',
    size: 1024,
    buffer: Buffer.from('file'),
  }) as Express.Multer.File;

/** Argumentos esperados no service.update: (id, dados + userId, ficheiros) */
const expectedUpdateArgs = (
  files: Express.Multer.File[] | undefined,
  userId = USER_ID,
) => [REPORT_ID, { ...mockUpdateExecutionReportDTO, userId }, files];

describe('ExecutionReportController', () => {
  let controller: ExecutionReportController;
  let service: Mocked<ExecutionReportService>;

  beforeEach(async () => {
    service = {
      findByWorkId: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    } as unknown as Mocked<ExecutionReportService>;

    const module = await Test.createTestingModule({
      controllers: [ExecutionReportController],
      providers: [{ provide: ExecutionReportService, useValue: service }],
    }).compile();

    controller = module.get(ExecutionReportController);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // findByWorkId
  // -------------------------------------------------------------------------
  describe('findByWorkId', () => {
    it('should fetch the reports of the given work and return them', async () => {
      const data = [{ id: REPORT_ID }] as never;
      service.findByWorkId.mockResolvedValue(data);

      const result = await controller.findByWorkId(WORK_ID);

      expect(service.findByWorkId).toHaveBeenCalledWith(WORK_ID);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Relatórios de execução retornados com sucesso',
        data,
      });
    });

    it('should return an empty list when the work has no reports', async () => {
      service.findByWorkId.mockResolvedValue([]);

      const result = await controller.findByWorkId(WORK_ID);

      expect(result).toMatchObject({ data: [] });
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Obra não encontrada');
      service.findByWorkId.mockRejectedValue(error);

      await expect(controller.findByWorkId(WORK_ID)).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // update
  // -------------------------------------------------------------------------
  describe('update', () => {
    const req = () => makeReq({ user: { sub: USER_ID } });

    beforeEach(() => {
      service.update.mockResolvedValue(undefined as never);
    });

    it('should update the report with the uploaded files and return a success message', async () => {
      const files = [makeFile()];

      const result = await controller.update(
        req(),
        REPORT_ID,
        makeBody(),
        files,
      );

      expect(service.update).toHaveBeenCalledWith(...expectedUpdateArgs(files));
      expect(result).toStrictEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Atualização do relatório feita com sucesso',
      });
    });

    it('should take the user id from the JWT sub claim', async () => {
      // Regressão: o controller lia req.user.id, que não existe no payload
      const legacyReq = makeReq({
        user: { sub: USER_ID, id: 999 } as never,
      });

      await controller.update(legacyReq, REPORT_ID, makeBody(), []);

      expect(service.update).toHaveBeenCalledWith(...expectedUpdateArgs([]));
    });

    it('should forward the request when no files are uploaded', async () => {
      await controller.update(req(), REPORT_ID, makeBody(), undefined);

      expect(service.update).toHaveBeenCalledWith(
        ...expectedUpdateArgs(undefined),
      );
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Relatório não encontrado');
      service.update.mockRejectedValue(error);

      await expect(
        controller.update(req(), REPORT_ID, makeBody(), []),
      ).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // delete
  // -------------------------------------------------------------------------
  describe('delete', () => {
    it('should delete the given report and return a success message', async () => {
      service.delete.mockResolvedValue(undefined as never);

      const result = await controller.delete(REPORT_ID);

      expect(service.delete).toHaveBeenCalledWith(REPORT_ID);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Relatório excluído com sucesso',
      });
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Relatório não encontrado');
      service.delete.mockRejectedValue(error);

      await expect(controller.delete(REPORT_ID)).rejects.toBe(error);
    });
  });
});
