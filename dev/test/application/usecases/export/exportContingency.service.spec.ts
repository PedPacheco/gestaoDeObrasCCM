import * as ExcelJS from 'exceljs';
import type { Response } from 'express';
import { PassThrough } from 'node:stream';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';

import { ExportContingencyService } from 'src/application/usecases/export/exportContingency.service';
import type { ContingencyResourceDispatches } from 'src/domain/types';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const AVAILABILITY_DATE = new Date('2025-06-20T00:00:00.000Z');

const HEADERS = [
  'Data de envio',
  'Enviado Por',
  'Parceira',
  'Dia da disponibilidade',
  'Tipo de recurso - Mão de obra',
  'Quantidade de mão de obra',
  'Tipo de recurso - Equipe',
  'Quantidade de equipe',
  'Disponibilizado ao CSD',
];

const buildDispatch = (
  overrides: Partial<ContingencyResourceDispatches> = {},
): ContingencyResourceDispatches =>
  ({
    createdAt: CREATED_AT,
    user: 'João Silva',
    partner: 'Parceira A',
    availabilityDate: AVAILABILITY_DATE,
    laborType: 'Eletricista',
    laborQuantity: 5,
    teamType: 'Linha viva',
    teamQuantity: 2,
    allocatedCsd: 'CSD Norte',
    ...overrides,
  }) as ContingencyResourceDispatches;

/** Valores de uma linha, sem a posição 0 (o ExcelJS começa na coluna 1). */
const rowValues = (worksheet: ExcelJS.Worksheet, row: number) =>
  (worksheet.getRow(row).values as unknown[]).slice(1);

describe('ExportContingencyService', () => {
  let service: ExportContingencyService;

  beforeEach(() => {
    service = new ExportContingencyService();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('buildWorkbook', () => {
    describe('estrutura da folha', () => {
      it('should create a single worksheet named "Contingência" with the metadata', () => {
        const workbook = service.buildWorkbook([]);

        expect(workbook.worksheets).toHaveLength(1);
        expect(workbook.worksheets[0].name).toBe('Contingência');
        expect(workbook.creator).toBe('Contingência CCM');
        expect(workbook.created).toBeInstanceOf(Date);
      });

      it('should freeze the header row', () => {
        const worksheet = service
          .buildWorkbook([])
          .getWorksheet('Contingência')!;

        expect(worksheet.views[0]).toMatchObject({
          state: 'frozen',
          ySplit: 1,
        });
      });

      it('should write the headers in the same order as the original Forms sheet', () => {
        const worksheet = service
          .buildWorkbook([])
          .getWorksheet('Contingência')!;

        expect(rowValues(worksheet, 1)).toEqual(HEADERS);
        expect(worksheet.columnCount).toBe(HEADERS.length);
      });

      it.each([
        ['createdAt', 20, 'dd/mm/yyyy hh:mm:ss'],
        ['user', 35, undefined],
        ['partner', 25, undefined],
        ['availabilityDate', 20, 'dd/mm/yyyy'],
        ['laborType', 30, undefined],
        ['laborQuantity', 18, '#,##0'],
        ['teamType', 30, undefined],
        ['teamQuantity', 18, '#,##0'],
        ['allocatedCsd', 25, undefined],
      ])(
        'column %s should have width %i and format %s',
        (key, width, numFmt) => {
          const column = service
            .buildWorkbook([])
            .getWorksheet('Contingência')!
            .getColumn(key);

          expect(column.width).toBe(width);
          expect(column.numFmt).toBe(numFmt);
        },
      );

      it('should style the header row', () => {
        const header = service
          .buildWorkbook([])
          .getWorksheet('Contingência')!
          .getRow(1);

        expect(header.height).toBe(20);
        header.eachCell((cell) => {
          expect(cell.font).toMatchObject({
            bold: true,
            color: { argb: 'FFFFFFFF' },
          });
          expect(cell.fill).toMatchObject({
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: 'FF2F3B4C' },
          });
          expect(cell.alignment).toMatchObject({ vertical: 'middle' });
        });
      });
    });

    describe('com dados', () => {
      it('should add one row per dispatch below the header', () => {
        const worksheet = service
          .buildWorkbook([
            buildDispatch(),
            buildDispatch({ user: 'Maria Santos' }),
          ])
          .getWorksheet('Contingência')!;

        expect(worksheet.rowCount).toBe(3);
        expect(worksheet.getRow(3).getCell('user').value).toBe('Maria Santos');
      });

      it('should place each field in its column', () => {
        const worksheet = service
          .buildWorkbook([buildDispatch()])
          .getWorksheet('Contingência')!;

        expect(rowValues(worksheet, 2)).toEqual([
          CREATED_AT,
          'João Silva',
          'Parceira A',
          AVAILABILITY_DATE,
          'Eletricista',
          5,
          'Linha viva',
          2,
          'CSD Norte',
        ]);
      });

      it('should apply the column formats to the data cells', () => {
        const row = service
          .buildWorkbook([buildDispatch()])
          .getWorksheet('Contingência')!
          .getRow(2);

        expect(row.getCell('createdAt').numFmt).toBe('dd/mm/yyyy hh:mm:ss');
        expect(row.getCell('availabilityDate').numFmt).toBe('dd/mm/yyyy');
        expect(row.getCell('laborQuantity').numFmt).toBe('#,##0');
        expect(row.getCell('teamQuantity').numFmt).toBe('#,##0');
      });

      it('should keep createdAt as the original instant (comportamento atual: ver nota)', () => {
        const cell = service
          .buildWorkbook([buildDispatch()])
          .getWorksheet('Contingência')!
          .getRow(2)
          .getCell('createdAt');

        expect((cell.value as Date).toISOString()).toBe(
          '2025-06-16T01:00:00.000Z',
        );
      });

      it('should keep null values as empty cells', () => {
        const row = service
          .buildWorkbook([
            buildDispatch({ user: null, teamType: null } as never),
          ])
          .getWorksheet('Contingência')!
          .getRow(2);

        expect(row.getCell('user').value).toBeNull();
        expect(row.getCell('teamType').value).toBeNull();
      });

      it('should ignore properties that are not columns', () => {
        const worksheet = service
          .buildWorkbook([
            { ...buildDispatch(), id: 99 } as ContingencyResourceDispatches,
          ])
          .getWorksheet('Contingência')!;

        expect(worksheet.columnCount).toBe(HEADERS.length);
        expect(rowValues(worksheet, 2)).not.toContain(99);
      });

      it('should add an autofilter over the header', () => {
        const worksheet = service
          .buildWorkbook([buildDispatch()])
          .getWorksheet('Contingência')!;

        expect(worksheet.autoFilter).toEqual({
          from: { row: 1, column: 1 },
          to: { row: 1, column: HEADERS.length },
        });
      });
    });

    describe('sem dados', () => {
      it('should write the "no data" message in the first cell of row 2', () => {
        const worksheet = service
          .buildWorkbook([])
          .getWorksheet('Contingência')!;

        expect(worksheet.rowCount).toBe(2);
        expect(worksheet.getRow(2).getCell(1).value).toBe(
          'Sem dados para o período selecionado.',
        );
      });

      it('should keep the headers and not add an autofilter', () => {
        const worksheet = service
          .buildWorkbook([])
          .getWorksheet('Contingência')!;

        expect(rowValues(worksheet, 1)).toEqual(HEADERS);
        expect(worksheet.autoFilter).toBeNull();
      });
    });
  });

  describe('export', () => {
    let response: { setHeader: Mock; end: Mock };
    let workbook: ExcelJS.Workbook;
    let writeSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      response = { setHeader: vi.fn(), end: vi.fn() };
      workbook = new ExcelJS.Workbook();
      writeSpy = vi
        .spyOn(workbook.xlsx, 'write')
        .mockResolvedValue(undefined as never);
      vi.spyOn(service, 'buildWorkbook').mockReturnValue(workbook);
    });

    const runExport = (data = [buildDispatch()], fileName?: string) =>
      service.export(data, response as unknown as Response, fileName);

    it('should build the workbook with the given data', async () => {
      const data = [buildDispatch()];

      await runExport(data);

      expect(service.buildWorkbook).toHaveBeenCalledWith(data);
    });

    it('should set the XLSX content type', async () => {
      await runExport();

      expect(response.setHeader).toHaveBeenCalledWith(
        'Content-Type',
        XLSX_MIME,
      );
    });

    it('should use the default file name with the current date', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2025-06-15T15:00:00.000Z'));

      await runExport();

      expect(response.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="recursos_contingencia_2025-06-15.xlsx"',
      );
    });

    it('should use the file name given by the caller', async () => {
      await runExport([buildDispatch()], 'relatorio.xlsx');

      expect(response.setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="relatorio.xlsx"',
      );
    });

    it('should set the headers, write the workbook to the response and then end it', async () => {
      await runExport();

      expect(writeSpy).toHaveBeenCalledWith(response);
      expect(response.end).toHaveBeenCalledTimes(1);

      const lastHeader = Math.max(
        ...response.setHeader.mock.invocationCallOrder,
      );
      const write = writeSpy.mock.invocationCallOrder[0];
      const end = response.end.mock.invocationCallOrder[0];
      expect(lastHeader).toBeLessThan(write);
      expect(write).toBeLessThan(end);
    });

    it('should not end the response when writing fails', async () => {
      writeSpy.mockRejectedValue(new Error('stream error'));

      await expect(runExport()).rejects.toThrow('stream error');
      expect(response.end).not.toHaveBeenCalled();
    });

    it('should resolve to undefined', async () => {
      await expect(runExport()).resolves.toBeUndefined();
    });
  });

  describe('export – ficheiro real', () => {
    it('should stream a valid XLSX that can be read back', async () => {
      const stream = new PassThrough();
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk)); // evita backpressure
      const finished = new Promise<Buffer>((resolve) =>
        stream.on('end', () => resolve(Buffer.concat(chunks))),
      );
      const response = Object.assign(stream, {
        setHeader: vi.fn(),
      }) as unknown as Response;

      await service.export([buildDispatch()], response);
      const buffer = await finished;

      const loaded = new ExcelJS.Workbook();
      await loaded.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      const worksheet = loaded.getWorksheet('Contingência')!;

      expect(rowValues(worksheet, 1)).toEqual(HEADERS);
      expect(worksheet.getRow(2).getCell(2).value).toBe('João Silva');
      expect(worksheet.getRow(2).getCell(6).value).toBe(5);
      expect((worksheet.getRow(2).getCell(1).value as Date).toISOString()).toBe(
        '2025-06-16T01:00:00.000Z',
      );
    });
  });
});
