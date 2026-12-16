import * as ExcelJS from 'exceljs';
import { GetPulicationRestricitionOutput } from 'src/application/types';
import { ExportPublicationRestrictionService } from 'src/application/usecases/export/exportPublicationRestriction.service';
import { mockGetPublicationRestrictionResponse } from '../../../mocks/mockRestrictions';

// mocks compartilhados (fora do vi.mock)
const addRowsMock = vi.fn();
const addWorksheetMock = vi.fn();
const writeMock = vi.fn();

vi.mock('exceljs', () => {
  return {
    Workbook: vi.fn().mockImplementation(function () {
      return {
        addWorksheet: addWorksheetMock,
        xlsx: {
          write: writeMock,
        },
      };
    }),
  };
});

describe('ExportPublicationRestrictionService', () => {
  let service: ExportPublicationRestrictionService;
  let mockResponse: any;

  beforeEach(() => {
    service = new ExportPublicationRestrictionService();

    mockResponse = {};

    addRowsMock.mockReset();
    writeMock.mockReset();

    addWorksheetMock.mockReturnValue({
      columns: [],
      addRows: addRowsMock,
    });

    writeMock.mockResolvedValue(undefined);
  });

  // ============================================================
  // 🚀 SUCESSO
  // ============================================================

  it('should create workbook, add worksheet, set columns and write response', async () => {
    const data = {
      works: [
        {
          ovnota: '1',
          ordemdiagrama: 'D1',
          criado_em: new Date('2026-04-17T09:45:00'),
          data_resolucao: new Date('2026-04-17T09:45:00'),
        },
        {
          ovnota: '2',
          ordemdiagrama: 'D2',
          criado_em: new Date('2026-04-17T00:00:00'),
          data_resolucao: new Date('2026-04-17T00:00:00'),
        },
      ],
    } as unknown as GetPulicationRestricitionOutput;

    await service.export(data, mockResponse);

    expect(ExcelJS.Workbook).toHaveBeenCalled();

    expect(addWorksheetMock).toHaveBeenCalledWith('Restrições Publicação');

    const worksheet = addWorksheetMock.mock.results[0].value;

    expect(worksheet.columns.length).toBeGreaterThan(0);

    expect(addRowsMock).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          ovnota: '1',
          ordemdiagrama: 'D1',
        }),
      ]),
    );

    expect(writeMock).toHaveBeenCalledWith(mockResponse);
  });

  // ============================================================
  // 🔥 BATCHING
  // ============================================================

  it('should split data into batches of 1000', async () => {
    const works: GetPulicationRestricitionOutput = {
      works: Array.from(
        { length: 2500 },
        (_, i) =>
          ({
            ovnota: String(i),
          }) as unknown as GetPulicationRestricitionOutput['works'][number],
      ),
    };

    await service.export(works, mockResponse);

    expect(addRowsMock).toHaveBeenCalledTimes(3);

    expect(addRowsMock.mock.calls[0][0].length).toBe(1000);
    expect(addRowsMock.mock.calls[1][0].length).toBe(1000);
    expect(addRowsMock.mock.calls[2][0].length).toBe(500);
  });

  // ============================================================
  // 📦 EDGE CASE
  // ============================================================

  it('should handle empty works array', async () => {
    await service.export({ works: [] }, mockResponse);

    expect(addRowsMock).not.toHaveBeenCalled();
    expect(writeMock).toHaveBeenCalledWith(mockResponse);
  });

  // ============================================================
  // ⚠️ ERRO
  // ============================================================

  it('should throw error if write fails', async () => {
    writeMock.mockRejectedValueOnce(new Error('write error'));

    await expect(
      service.export(mockGetPublicationRestrictionResponse, mockResponse),
    ).rejects.toThrow('write error');
  });

  // ============================================================
  // 🧠 COLUNAS
  // ============================================================

  it('should define worksheet columns correctly', async () => {
    await service.export({ works: [] }, mockResponse);

    const worksheet = addWorksheetMock.mock.results[0].value;

    expect(worksheet.columns).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ header: 'Ovnota', key: 'ovnota' }),
        expect.objectContaining({ header: 'Diagrama', key: 'ordemdiagrama' }),
        expect.objectContaining({ header: 'Municipio', key: 'mun' }),
      ]),
    );
  });
});
