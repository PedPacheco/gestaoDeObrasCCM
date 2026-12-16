import { Test, TestingModule } from '@nestjs/testing';
import * as ExcelJS from 'exceljs';
import type { Response } from 'express';
import type { Mock } from 'vitest';

import { ExportExecutionReportService } from 'src/application/usecases/export/exportExecutionReport.service';
import { EXPORT_REPOSITORY } from 'src/domain/contracts/IExportRepository';
import type { ProgrammingExecRow } from 'src/domain/types';
import {
  mockFindByWorkIdResponse,
  mockFindByWorkIdResponseFormatted,
  mockFindByWorkIdResponseFormattedNull,
  mockFindByWorkIdResponseNull,
  mockProgrammingsExecResponse,
} from '../../../mocks/mocksExecutionReport';

const { WorkbookMock } = vi.hoisted(() => ({
  WorkbookMock: vi.fn(),
}));

// Expose Workbook both as named and default export (CJS interop)
vi.mock('exceljs', () => ({
  Workbook: WorkbookMock,
  default: { Workbook: WorkbookMock },
}));

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------
const buildReportRow = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  criado_em: new Date('2026-12-01T13:00:00.000Z'),
  usuario: { nome: 'User' },
  obras: {
    id: 10,
    ovnota: 'OV-001',
    diagrama: null,
    ordem_dci: null,
    ordem_dca: null,
    ordem_dcd: null,
    ordem_dcim: null,
    tipos: { tipo_obra: 'Type' },
    status: { status: 'Status' },
    turmas: { turma: 'Partner' },
  },
  programacoes: {
    id: 100,
    data_prog: new Date('2026-12-01T00:00:00.000Z'),
    prog: 60,
    exec: 60,
    num_dp: null,
    hora_ini: null,
    hora_ter: null,
    chave_provisoria: null,
  },
  ...overrides,
});

const buildProgramming = (
  overrides: Partial<ProgrammingExecRow> = {},
): ProgrammingExecRow => ({
  id: 100,
  id_obra: 10,
  data_prog: new Date('2026-12-01T00:00:00.000Z'),
  exec: 60,
  ...overrides,
});

describe('ExportExecutionReportService', () => {
  let service: ExportExecutionReportService;

  const mockRepository = {
    exportExecutionReport: vi.fn(),
    findProgrammingsExecByWorkIds: vi.fn(),
  };

  const mockResponse = {
    setHeader: vi.fn(),
  } as unknown as Response;

  let addRowsMock: Mock;
  let writeMock: Mock;
  let workBookMock: {
    addWorksheet: Mock;
    xlsx: { write: Mock };
  };

  const getWrittenRows = (): Record<string, unknown>[] =>
    addRowsMock.mock.calls.flatMap(([batch]) => batch);

  beforeEach(async () => {
    addRowsMock = vi.fn();
    writeMock = vi.fn().mockResolvedValue(undefined);
    workBookMock = {
      addWorksheet: vi.fn().mockReturnValue({ addRows: addRowsMock }),
      xlsx: { write: writeMock },
    };

    (ExcelJS.Workbook as Mock).mockImplementation(function () {
      return workBookMock;
    });

    mockRepository.findProgrammingsExecByWorkIds.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExportExecutionReportService,
        { provide: EXPORT_REPOSITORY, useValue: mockRepository },
      ],
    }).compile();

    service = module.get<ExportExecutionReportService>(
      ExportExecutionReportService,
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('export', () => {
    it('should create an Excel file with the provided data', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue(
        mockFindByWorkIdResponse,
      );
      mockRepository.findProgrammingsExecByWorkIds.mockResolvedValue(
        mockProgrammingsExecResponse,
      );

      await service.export(mockResponse);

      expect(ExcelJS.Workbook).toHaveBeenCalledTimes(1);
      expect(workBookMock.addWorksheet).toHaveBeenCalledWith(
        'Relatórios de execução',
      );
      expect(addRowsMock).toHaveBeenCalledWith(
        mockFindByWorkIdResponseFormatted,
      );
      expect(writeMock).toHaveBeenCalledWith(mockResponse);
    });

    it('should create an Excel file with null values when relations are missing', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue(
        mockFindByWorkIdResponseNull,
      );

      await service.export(mockResponse);

      expect(mockRepository.findProgrammingsExecByWorkIds).toHaveBeenCalledWith(
        [],
      );
      expect(addRowsMock).toHaveBeenCalledWith(
        mockFindByWorkIdResponseFormattedNull,
      );
      expect(writeMock).toHaveBeenCalledWith(mockResponse);
    });

    it('should set flattened fields to null when nested values are missing', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue([
        buildReportRow({
          usuario: { nome: null },
          obras: {
            id: 10,
            ovnota: null,
            diagrama: null,
            ordem_dci: null,
            ordem_dca: null,
            ordem_dcd: null,
            ordem_dcim: null,
            tipos: null,
            status: null,
            turmas: null,
          },
          programacoes: {
            id: null,
            data_prog: null,
            prog: null,
            exec: null,
            num_dp: null,
            hora_ini: null,
            hora_ter: null,
            chave_provisoria: null,
          },
        }),
      ]);

      await service.export(mockResponse);

      const [row] = getWrittenRows();

      expect(row).toMatchObject({
        nome_usuario: null,
        ovnota: null,
        tipo_obra: null,
        status_obra: null,
        parceira: null,
        executado: null,
        data_prog: null,
        prog: null,
        exec: null,
      });
      expect(row.usuario).toBeUndefined();
      expect(row.obras).toBeUndefined();
      expect(row.programacoes).toBeUndefined();
    });

    it('should fetch programmings only for distinct and non-null work ids', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue([
        buildReportRow({ id: 1 }),
        buildReportRow({ id: 2 }),
        buildReportRow({ id: 3, obras: { ...buildReportRow().obras, id: 20 } }),
        buildReportRow({ id: 4, obras: null }),
        buildReportRow({
          id: 5,
          obras: { ...buildReportRow().obras, id: null },
        }),
      ]);

      await service.export(mockResponse);

      expect(
        mockRepository.findProgrammingsExecByWorkIds,
      ).toHaveBeenCalledTimes(1);
      expect(mockRepository.findProgrammingsExecByWorkIds).toHaveBeenCalledWith(
        [10, 20],
      );
    });

    it('should show the accumulated total executed for each programming of the same work', async () => {
      const baseProgramming = buildReportRow().programacoes;

      mockRepository.exportExecutionReport.mockResolvedValue([
        buildReportRow({
          id: 1,
          programacoes: { ...baseProgramming, id: 100 },
        }),
        buildReportRow({
          id: 2,
          programacoes: { ...baseProgramming, id: 101 },
        }),
      ]);
      mockRepository.findProgrammingsExecByWorkIds.mockResolvedValue([
        buildProgramming({
          id: 101,
          data_prog: new Date('2026-12-08T00:00:00.000Z'),
          exec: 40,
        }),
        buildProgramming({ id: 100, exec: 60 }),
      ]);

      await service.export(mockResponse);

      const rows = getWrittenRows();

      expect(rows[0].executado).toBe(60);
      expect(rows[1].executado).toBe(100);
    });

    it('should set total executed to null when the programming has no accumulated value', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue([
        buildReportRow({
          programacoes: { ...buildReportRow().programacoes, id: 999 },
        }),
      ]);
      mockRepository.findProgrammingsExecByWorkIds.mockResolvedValue([
        buildProgramming({ id: 100 }),
      ]);

      await service.export(mockResponse);

      const [row] = getWrittenRows();

      expect(row.executado).toBeNull();
    });

    it('should add rows in batches of 1000', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue(
        Array.from({ length: 1001 }, (_, index) =>
          buildReportRow({ id: index + 1 }),
        ),
      );

      await service.export(mockResponse);

      expect(addRowsMock).toHaveBeenCalledTimes(2);
      expect(addRowsMock.mock.calls[0][0]).toHaveLength(1000);
      expect(addRowsMock.mock.calls[1][0]).toHaveLength(1);
    });

    it('should write an empty workbook when there is no data', async () => {
      mockRepository.exportExecutionReport.mockResolvedValue([]);

      await service.export(mockResponse);

      expect(mockRepository.findProgrammingsExecByWorkIds).toHaveBeenCalledWith(
        [],
      );
      expect(addRowsMock).not.toHaveBeenCalled();
      expect(writeMock).toHaveBeenCalledWith(mockResponse);
    });

    it('should throw an error when exportExecutionReport fails', async () => {
      const expectedError = new Error('Error fetching report data');
      mockRepository.exportExecutionReport.mockRejectedValue(expectedError);

      await expect(service.export(mockResponse)).rejects.toThrow(expectedError);
      expect(
        mockRepository.findProgrammingsExecByWorkIds,
      ).not.toHaveBeenCalled();
      expect(writeMock).not.toHaveBeenCalled();
    });

    it('should throw an error when findProgrammingsExecByWorkIds fails', async () => {
      const expectedError = new Error('Error fetching programmings');
      mockRepository.exportExecutionReport.mockResolvedValue([
        buildReportRow(),
      ]);
      mockRepository.findProgrammingsExecByWorkIds.mockRejectedValue(
        expectedError,
      );

      await expect(service.export(mockResponse)).rejects.toThrow(expectedError);
      expect(writeMock).not.toHaveBeenCalled();
    });
  });

  describe('buildAccumulatedExec', () => {
    it('should return an empty map when there are no programmings', () => {
      const result = service['buildAccumulatedExec']([]);

      expect(result.size).toBe(0);
    });

    it('should accumulate exec per work in chronological order', () => {
      const result = service['buildAccumulatedExec']([
        buildProgramming({
          id: 101,
          data_prog: new Date('2026-12-08T00:00:00.000Z'),
          exec: 40,
        }),
        buildProgramming({ id: 100, exec: 60 }),
      ]);

      expect(result.get(100)).toBe(60);
      expect(result.get(101)).toBe(100);
    });

    it('should restart the accumulation when the work changes', () => {
      const result = service['buildAccumulatedExec']([
        buildProgramming({ id: 200, id_obra: 20, exec: 30 }),
        buildProgramming({ id: 100, id_obra: 10, exec: 60 }),
        buildProgramming({
          id: 101,
          id_obra: 10,
          data_prog: new Date('2026-12-08T00:00:00.000Z'),
          exec: 40,
        }),
      ]);

      expect(result.get(100)).toBe(60);
      expect(result.get(101)).toBe(100);
      expect(result.get(200)).toBe(30);
    });

    it('should treat a null exec as zero', () => {
      const result = service['buildAccumulatedExec']([
        buildProgramming({ id: 100, exec: 50 }),
        buildProgramming({
          id: 101,
          data_prog: new Date('2026-12-08T00:00:00.000Z'),
          exec: null,
        }),
      ]);

      expect(result.get(100)).toBe(50);
      expect(result.get(101)).toBe(50);
    });

    it('should use the id as a tiebreaker when dates are equal', () => {
      const result = service['buildAccumulatedExec']([
        buildProgramming({ id: 2, exec: 10 }),
        buildProgramming({ id: 1, exec: 20 }),
      ]);

      expect(result.get(1)).toBe(20);
      expect(result.get(2)).toBe(30);
    });

    it('should place programmings without date at the end', () => {
      const result = service['buildAccumulatedExec']([
        buildProgramming({ id: 1, data_prog: null, exec: 5 }),
        buildProgramming({ id: 2, data_prog: null, exec: 15 }),
        buildProgramming({ id: 3, exec: 10 }),
      ]);

      expect(result.get(3)).toBe(10);
      expect(result.get(1)).toBe(15);
      expect(result.get(2)).toBe(30);
    });

    it('should not mutate the input array', () => {
      const input = [
        buildProgramming({
          id: 101,
          data_prog: new Date('2026-12-08T00:00:00.000Z'),
        }),
        buildProgramming({ id: 100 }),
      ];
      const snapshot = [...input];

      service['buildAccumulatedExec'](input);

      expect(input).toEqual(snapshot);
    });
  });
});
