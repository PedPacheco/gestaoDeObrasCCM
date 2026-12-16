import {
  DP_REGEX,
  getDocumentRule,
  isDocumentMissing,
  MIN_NUM_BRA,
  normalizeServiceType,
  parseDpAndBra,
} from 'src/domain/services/requireDpNumber.service';
import { describe, expect, it } from 'vitest';

// Ajuste o caminho para a localização real do ficheiro

describe('serviceDocument.rules', () => {
  describe('constantes', () => {
    it.each(['12345678', '00000000'])(
      'DP_REGEX should accept "%s"',
      (value) => {
        expect(DP_REGEX.test(value)).toBe(true);
      },
    );

    it.each(['1234567', '123456789', '1234567a', ' 12345678', '1234-5678', ''])(
      'DP_REGEX should reject "%s"',
      (value) => {
        expect(DP_REGEX.test(value)).toBe(false);
      },
    );

    it('should require at least 12 characters for the BRA', () => {
      expect(MIN_NUM_BRA).toBe(12);
    });
  });

  describe('normalizeServiceType', () => {
    it.each([
      ['DP', 'dp'],
      ['  LV  ', 'lv'],
      ['DP   +   LV', 'dp + lv'],
      ['LV\t+\nObra  Livre', 'lv + obra livre'],
      ['Desativação RD', 'desativação rd'],
    ])('should normalize "%s" to "%s"', (input, expected) => {
      expect(normalizeServiceType(input)).toBe(expected);
    });

    it.each([undefined, '', '   '])('should return null for %s', (input) => {
      expect(normalizeServiceType(input)).toBeNull();
    });
  });

  describe('getDocumentRule', () => {
    it.each([
      ['dp', 'DP'],
      ['lv', 'BRA'],
      ['lv + obra livre', 'BRA'],
      ['dp + lv', 'DP_AND_BRA'],
    ])('should map "%s" to %s', (serviceType, rule) => {
      expect(getDocumentRule(serviceType)).toBe(rule);
    });

    it.each([
      ['  DP + LV ', 'DP_AND_BRA'],
      ['LV + Obra   Livre', 'BRA'],
      ['Dp', 'DP'],
    ])(
      'should ignore case and extra spaces ("%s" → %s)',
      (serviceType, rule) => {
        expect(getDocumentRule(serviceType)).toBe(rule);
      },
    );

    it.each(['regularização', 'desativação rd'])(
      'should return null for "%s" (comportamento atual: ver nota 1)',
      (serviceType) => {
        expect(getDocumentRule(serviceType)).toBeNull();
      },
    );

    it.each([
      'obra livre',
      'manutenção',
      'lv + dp', // ordem diferente da lista
      'dp lv',
      'regularizacao', // sem acento
      undefined,
      '',
      '   ',
    ])('should return null for "%s" (fora da lista)', (serviceType) => {
      expect(getDocumentRule(serviceType)).toBeNull();
    });
  });

  describe('parseDpAndBra', () => {
    it.each([undefined, '', '   '])(
      'should return null when the value is "%s"',
      (value) => {
        // Cobre o "Iif (!v)"
        expect(parseDpAndBra(value)).toBeNull();
      },
    );

    it.each(['12345678', 'BRA123456789', '12345678 BRA123456789'])(
      'should return null when there is no separator ("%s")',
      (value) => {
        expect(parseDpAndBra(value)).toBeNull();
      },
    );

    it.each([
      '12345678 - BRA123456789',
      '12345678-BRA123456789',
      '12345678 / BRA123456789',
      '12345678/BRA123456789',
      '  12345678   -   BRA123456789  ',
    ])('should split "%s" into dp and bra', (value) => {
      expect(parseDpAndBra(value)).toEqual({
        dp: '12345678',
        bra: 'BRA123456789',
      });
    });

    it('should split only on the first separator', () => {
      expect(parseDpAndBra('12345678 - BRA-2025/0001')).toEqual({
        dp: '12345678',
        bra: 'BRA-2025/0001',
      });
    });

    it.each([
      ['- BRA123456789', { dp: '', bra: 'BRA123456789' }],
      ['12345678 -', { dp: '12345678', bra: '' }],
      [' / ', { dp: '', bra: '' }],
      ['123 - ABC', { dp: '123', bra: 'ABC' }],
    ])(
      'should not validate the parts of "%s" (comportamento atual: ver nota 3)',
      (value, expected) => {
        expect(parseDpAndBra(value)).toEqual(expected);
      },
    );
  });

  describe('isDocumentMissing', () => {
    it.each([undefined, '', 'manutenção', 'obra livre'])(
      'should return false when the service type "%s" does not require a document',
      (serviceType) => {
        expect(isDocumentMissing(undefined, serviceType)).toBe(false);
      },
    );

    it.each(['regularização', 'desativação rd'])(
      'should return false for "%s" (comportamento atual: ver nota 1)',
      (serviceType) => {
        expect(isDocumentMissing(undefined, serviceType)).toBe(false);
      },
    );

    describe.each(['dp', 'lv', 'dp + lv', 'lv + obra livre', '  DP + LV '])(
      'when the service type is "%s"',
      (serviceType) => {
        it.each([undefined, '', '   ', '0', ' 0 '])(
          'should return true when numDp is "%s"',
          (numDp) => {
            expect(isDocumentMissing(numDp, serviceType)).toBe(true);
          },
        );

        it.each(['12345678', '12345678 - BRA123456789'])(
          'should return false when numDp is "%s"',
          (numDp) => {
            expect(isDocumentMissing(numDp, serviceType)).toBe(false);
          },
        );
      },
    );

    it('should consider "00" as filled (comportamento atual: ver nota 3)', () => {
      expect(isDocumentMissing('00', 'dp')).toBe(false);
    });
  });
});
