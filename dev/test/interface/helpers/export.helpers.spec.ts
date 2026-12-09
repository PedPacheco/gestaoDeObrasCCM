// src/interface/helpers/export.helpers.spec.ts
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import {
  XLSX_CONTENT_TYPE,
  setPdfHeaders,
  setXlsxHeaders,
} from 'src/interface/helpers/export.helpers';

const makeRes = () => {
  const setHeader = vi.fn();
  return { res: { setHeader } as unknown as Response, setHeader };
};

/** Converte as chamadas a setHeader num objeto { header: valor } */
const headersOf = (setHeader: Mock) =>
  Object.fromEntries(
    setHeader.mock.calls.map(([name, value]) => [name, value]),
  );

describe('export.helpers', () => {
  let res: Response;
  let setHeader: Mock;

  beforeEach(() => {
    ({ res, setHeader } = makeRes());
  });

  describe('XLSX_CONTENT_TYPE', () => {
    it('should be the official MIME type for .xlsx files', () => {
      expect(XLSX_CONTENT_TYPE).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
    });
  });

  describe('setXlsxHeaders', () => {
    it('should set the XLSX Content-Type', () => {
      setXlsxHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledWith('Content-Type', XLSX_CONTENT_TYPE);
    });

    it('should set Content-Disposition as attachment with the file name', () => {
      setXlsxHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="relatorio"',
      );
    });

    it('should set exactly the two expected headers', () => {
      setXlsxHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledTimes(2);
      expect(headersOf(setHeader)).toEqual({
        'Content-Disposition': 'attachment; filename="relatorio"',
        'Content-Type': XLSX_CONTENT_TYPE,
      });
    });

    it('should keep the file name exactly as received (accents and spaces)', () => {
      setXlsxHeaders(res, 'Exportação Recursos Contingência');

      expect(setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="Exportação Recursos Contingência"',
      );
    });

    // Documenta o comportamento atual: ao contrário do PDF, não acrescenta extensão
    it('should not append the .xlsx extension', () => {
      setXlsxHeaders(res, 'relatorio');

      const disposition = headersOf(setHeader)['Content-Disposition'];
      expect(disposition).not.toContain('.xlsx');
    });

    it('should not return anything', () => {
      expect(setXlsxHeaders(res, 'relatorio')).toBeUndefined();
    });
  });

  describe('setPdfHeaders', () => {
    it('should set the PDF Content-Type', () => {
      setPdfHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
    });

    it('should set Content-Disposition as attachment and append .pdf', () => {
      setPdfHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="relatorio.pdf"',
      );
    });

    it('should set exactly the two expected headers', () => {
      setPdfHeaders(res, 'relatorio');

      expect(setHeader).toHaveBeenCalledTimes(2);
      expect(headersOf(setHeader)).toEqual({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="relatorio.pdf"',
      });
    });

    it('should keep the file name exactly as received (accents and spaces)', () => {
      setPdfHeaders(res, 'Relatório Notas D5');

      expect(setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="Relatório Notas D5.pdf"',
      );
    });

    // Documenta o comportamento atual: a extensão é sempre acrescentada
    it('should append .pdf even when the name already has the extension', () => {
      setPdfHeaders(res, 'relatorio.pdf');

      expect(setHeader).toHaveBeenCalledWith(
        'Content-Disposition',
        'attachment; filename="relatorio.pdf.pdf"',
      );
    });

    it('should not return anything', () => {
      expect(setPdfHeaders(res, 'relatorio')).toBeUndefined();
    });
  });
});
