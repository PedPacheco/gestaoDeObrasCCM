import * as ExcelJS from 'exceljs';
import type { Response } from 'express';
import { PassThrough } from 'node:stream';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

// Ajuste o caminho para a localização real do service
import type {
  D5NoteScheduleListItemOutput,
  D5SchedulesListOutput,
} from 'src/application/types';
import { ExportD5NotesSchedulesService } from 'src/application/usecases/export/exportD5NotesSchedules.service';

const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const COMPLETED_AT = new Date('2025-06-20T14:00:00.000Z'); // 11:00 em São Paulo
const SCHEDULE_DATE = new Date('2025-06-20T00:00:00.000Z'); // data de calendário (coluna DATE)
const START_TIME = new Date('1970-01-01T08:30:00.000Z'); // hora de relógio (coluna TIME)
const END_TIME = new Date('1970-01-01T17:00:00.000Z');

const HEADERS = [
  'Nota D5',
  'OV/Nota',
  'Ordem/Diagrama',
  'Tipo da obra',
  'Local instalação',
  'Município',
  'Regional',
  'Turma',
  'Responsável',
  'Status D5 (SIGO)',
  'Status D5 (SAP)',
  'MO Retida',
  'Data de entrada',
  'Data de conclusão',
  'Data programação',
  'Hora início',
  'Hora término',
  'Programado',
  'Executado',
  'Equipe LM',
  'Equipe LV',
  'Equipe REG',
  'Técnico',
  'Tipo de serviço',
  'Chave provisória',
  'CHI',
  'Precisa DP',
  'Nº DP',
  'Observação programação',
];

const buildItem = (overrides: Record<string, unknown> = {}) =>
  ({
    nota_d5: 'D5-987654',
    ovnota: 'OV-123456',
    ordemDiagrama: 'ORD-DIAG-1',
    tipo_obra: 'Manutenção',
    local_instalacao: 'LI-000123',
    municipio: 'Guarulhos',
    regional: 'Metropolitana',
    turma: 'Parceira A',
    responsavel: 'João Silva',
    status: 'Em execução',
    status_sap: 'MSPN',
    moRetida: 1500,
    criado_em: CREATED_AT,
    conclusao_nota: COMPLETED_AT,
    data_prog: SCHEDULE_DATE,
    hora_ini: START_TIME,
    hora_ter: END_TIME,
    prog: 3,
    exec: 2,
    equipe_lm: 1,
    equipe_lv: 4,
    equipe_reg: 2,
    tecnico: 'Carlos Técnico',
    tipo_servico: 'Poda',
    chave_provisoria: true,
    chi: 12.5,
    precisaDp: false,
    num_dp: 'DP-555',
    observacao_programacao: 'Levar escada',
    ...overrides,
  }) as unknown as D5NoteScheduleListItemOutput;

const buildData = (items: D5NoteScheduleListItemOutput[] | undefined) =>
  ({ d5Notes: items }) as unknown as D5SchedulesListOutput;

/** Valores de uma linha, sem a posição 0 (o ExcelJS começa na coluna 1). */
const rowValues = (worksheet: ExcelJS.Worksheet, row: number) =>
  (worksheet.getRow(row).values as unknown[]).slice(1);

describe('ExportD5NotesSchedulesService', () => {
  let service: ExportD5NotesSchedulesService;

  beforeAll(() => {
    // O toExcelDate usa o fuso do processo: estes testes só são válidos em UTC-3
    if (CREATED_AT.getTimezoneOffset() !== 180) {
      throw new Error('Corra os testes com TZ=America/Sao_Paulo');
    }
  });

  beforeEach(() => {
    service = new ExportD5NotesSchedulesService();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Executa o export num stream real e devolve a folha criada e o ficheiro gerado. */
  const runExport = async (data: D5SchedulesListOutput) => {
    const addWorksheetSpy = vi.spyOn(
      ExcelJS.Workbook.prototype,
      'addWorksheet',
    );
    const stream = new PassThrough();
    const endSpy = vi.spyOn(stream, 'end');
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(chunk)); // evita backpressure
    const finished = new Promise<Buffer>((resolve) =>
      stream.on('end', () => resolve(Buffer.concat(chunks))),
    );

    await service.export(data, stream as unknown as Response);

    return {
      worksheet: addWorksheetSpy.mock.results[0].value as ExcelJS.Worksheet,
      buffer: await finished,
      endSpy,
    };
  };

  describe('export – estrutura da folha', () => {
    it('should create the worksheet "Programações Notas D5"', async () => {
      const { worksheet } = await runExport(buildData([buildItem()]));

      expect(worksheet.name).toBe('Programações Notas D5');
    });

    it('should write the headers in the expected order', async () => {
      const { worksheet } = await runExport(buildData([buildItem()]));

      expect(rowValues(worksheet, 1)).toEqual(HEADERS);
      expect(worksheet.columns).toHaveLength(29);
    });

    it('should make the header bold, frozen and filterable', async () => {
      const { worksheet } = await runExport(buildData([buildItem()]));

      expect(worksheet.getRow(1).font).toMatchObject({ bold: true });
      expect(worksheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
      expect(worksheet.autoFilter).toEqual({
        from: { row: 1, column: 1 },
        to: { row: 1, column: 29 },
      });
    });

    it.each([
      ['criado_em', 'dd/mm/yyyy hh:mm'],
      ['conclusao_nota', 'dd/mm/yyyy hh:mm'],
      ['data_prog', 'dd/mm/yyyy'],
      ['hora_ini', 'hh:mm'],
      ['hora_ter', 'hh:mm'],
    ])('column %s should use the format %s', async (key, numFmt) => {
      const { worksheet } = await runExport(buildData([buildItem()]));

      expect(worksheet.getColumn(key).numFmt).toBe(numFmt);
      expect(worksheet.getRow(2).getCell(key).numFmt).toBe(numFmt);
    });
  });

  describe('export – linhas', () => {
    it('should add one row per note, keeping the order', async () => {
      const { worksheet } = await runExport(
        buildData([
          buildItem(),
          buildItem({ nota_d5: 'D5-2' }),
          buildItem({ nota_d5: 'D5-3' }),
        ]),
      );

      expect(worksheet.rowCount).toBe(4);
      expect(worksheet.getRow(2).getCell('nota_d5').value).toBe('D5-987654');
      expect(worksheet.getRow(4).getCell('nota_d5').value).toBe('D5-3');
    });

    it.each([
      ['an empty list', []],
      ['undefined', undefined],
    ])('should only write the header when d5Notes is %s', async (_, items) => {
      const { worksheet } = await runExport(buildData(items));

      expect(worksheet.rowCount).toBe(1);
      expect(rowValues(worksheet, 1)).toEqual(HEADERS);
    });
  });

  describe('export – resposta', () => {
    it('should end the response after writing the workbook', async () => {
      const { endSpy } = await runExport(buildData([buildItem()]));

      expect(endSpy).toHaveBeenCalled();
    });

    it('should stream a valid XLSX that can be read back', async () => {
      const { buffer } = await runExport(buildData([buildItem()]));

      const loaded = new ExcelJS.Workbook();
      await loaded.xlsx.load(buffer as unknown as ExcelJS.Buffer);
      const worksheet = loaded.getWorksheet('Programações Notas D5')!;

      expect(rowValues(worksheet, 1)).toEqual(HEADERS);
      expect(worksheet.getRow(2).getCell(1).value).toBe('D5-987654');
      expect(worksheet.getRow(2).getCell(12).value).toBe(1500);
    });
  });

  describe('toRow', () => {
    const toRow = (item: D5NoteScheduleListItemOutput) =>
      service['toRow'](item);

    it('should map every field of the note', () => {
      expect(toRow(buildItem())).toStrictEqual({
        nota_d5: 'D5-987654',
        ovnota: 'OV-123456',
        ordemDiagrama: 'ORD-DIAG-1',
        tipo_obra: 'Manutenção',
        local_instalacao: 'LI-000123',
        municipio: 'Guarulhos',
        regional: 'Metropolitana',
        turma: 'Parceira A',
        responsavel: 'João Silva',
        status: 'Em execução',
        status_sap: 'MSPN',
        moRetida: 1500,
        criado_em: new Date('2025-06-15T22:00:00.000Z'),
        conclusao_nota: new Date('2025-06-20T11:00:00.000Z'),
        data_prog: new Date('2025-06-19T21:00:00.000Z'), // comportamento atual: ver nota 2
        hora_ini: new Date('1970-01-01T05:30:00.000Z'), // comportamento atual: ver nota 2
        hora_ter: new Date('1970-01-01T14:00:00.000Z'), // comportamento atual: ver nota 2
        prog: 3,
        exec: 2,
        equipe_lm: 1,
        equipe_lv: 4,
        equipe_reg: 2,
        tecnico: 'Carlos Técnico',
        tipo_servico: 'Poda',
        chave_provisoria: 'Sim',
        chi: 12.5,
        precisaDp: 'Não',
        num_dp: 'DP-555',
        observacao_programacao: 'Levar escada',
      });
    });

    it.each([
      'ovnota',
      'ordemDiagrama',
      'local_instalacao',
      'responsavel',
      'exec',
      'tecnico',
      'tipo_servico',
      'num_dp',
      'observacao_programacao',
    ])('should replace a null %s with an empty string', (field) => {
      expect(toRow(buildItem({ [field]: null }))[field]).toBe('');
      expect(toRow(buildItem({ [field]: undefined }))[field]).toBe('');
    });

    it('should keep 0 in exec instead of replacing it with an empty string', () => {
      expect(toRow(buildItem({ exec: 0 })).exec).toBe(0);
    });

    describe('yesNo', () => {
      it.each([
        [true, 'Sim'],
        [false, 'Não'],
        [null, ''],
        [undefined, ''],
      ])('should map %s to "%s"', (value, expected) => {
        const row = toRow(
          buildItem({ chave_provisoria: value, precisaDp: value }),
        );

        expect(row.chave_provisoria).toBe(expected);
        expect(row.precisaDp).toBe(expected);
      });
    });

    describe('toExcelDate', () => {
      it('should shift the instant to the São Paulo wall clock', () => {
        const row = toRow(buildItem());

        expect((row.criado_em as Date).toISOString()).toBe(
          '2025-06-15T22:00:00.000Z',
        );
      });

      it('should accept ISO strings', () => {
        const row = toRow(buildItem({ criado_em: '2025-06-16T01:00:00.000Z' }));

        expect(row.criado_em).toEqual(new Date('2025-06-15T22:00:00.000Z'));
      });

      it.each([null, undefined, '', 'data-invalida'])(
        'should return null for %s',
        (value) => {
          const row = toRow(
            buildItem({ criado_em: value, conclusao_nota: value }),
          );

          expect(row.criado_em).toBeNull();
          expect(row.conclusao_nota).toBeNull();
        },
      );

      it('should not mutate the original date', () => {
        const createdAt = new Date('2025-06-16T01:00:00.000Z');

        toRow(buildItem({ criado_em: createdAt }));

        expect(createdAt.toISOString()).toBe('2025-06-16T01:00:00.000Z');
      });
    });
  });
});
