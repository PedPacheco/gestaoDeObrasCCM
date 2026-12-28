import {
  fatorKey,
  fatorKeyFrom,
  isRdaType,
  normalizeMaterial,
  normalizePepRef,
  toMaterialPepPairs,
} from 'src/utils/factorKey.util';
import { describe, expect, it } from 'vitest';
describe('normalizeMaterial / normalizePepRef', () => {
  it('exposes the same normalizer under both aliases', () => {
    expect(normalizeMaterial).toBe(normalizePepRef);
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['a whitespace-only string', '   \t\n '],
  ])('returns null for %s', (_label, input) => {
    expect(normalizeMaterial(input)).toBeNull();
  });

  it('trims surrounding whitespace from strings', () => {
    expect(normalizeMaterial('  MAT-001  ')).toBe('MAT-001');
  });

  it('keeps a non-empty string unchanged', () => {
    expect(normalizePepRef('PEP.123')).toBe('PEP.123');
  });

  it('converts numbers to strings', () => {
    expect(normalizeMaterial(12345)).toBe('12345');
  });

  it('does not treat zero as empty', () => {
    expect(normalizeMaterial(0)).toBe('0');
  });

  it('converts booleans to strings', () => {
    expect(normalizeMaterial(false)).toBe('false');
  });
});

describe('isRdaType', () => {
  it.each([54, 55])('returns true for RDA type %i', (idTipo) => {
    expect(isRdaType(idTipo)).toBe(true);
  });

  it.each([
    ['type 53', 53],
    ['type 56', 56],
    ['zero', 0],
    ['a negative number', -54],
    ['null', null],
    ['undefined', undefined],
  ])('returns false for %s', (_label, idTipo) => {
    expect(isRdaType(idTipo)).toBe(false);
  });
});

describe('fatorKey', () => {
  describe('for RDA types', () => {
    it('includes material, PEP and type in the key', () => {
      expect(fatorKey('MAT', 'PEP', 54)).toBe('MAT||54');
    });

    it('uses an empty PEP segment when pepRef is null', () => {
      expect(fatorKey('MAT', null, 55)).toBe('MAT||55');
    });

    it('produces different keys for types 54 and 55', () => {
      expect(fatorKey('MAT', 'PEP', 54)).not.toBe(fatorKey('MAT', 'PEP', 55));
    });
  });

  describe('for non-RDA types', () => {
    it('omits the type from the key', () => {
      expect(fatorKey('MAT', 'PEP', 10)).toBe('MAT|PEP');
    });

    it('omits the type when idTipo is not provided', () => {
      expect(fatorKey('MAT', 'PEP')).toBe('MAT|PEP');
    });

    it('uses an empty PEP segment when pepRef is null', () => {
      expect(fatorKey('MAT', null)).toBe('MAT|');
    });

    it('produces the same key regardless of the non-RDA type', () => {
      expect(fatorKey('MAT', 'PEP', 1)).toBe(fatorKey('MAT', 'PEP', 2));
    });
  });
});

describe('fatorKeyFrom', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty string', ''],
    ['a whitespace-only string', '   '],
  ])('returns null when material is %s', (_label, material) => {
    expect(fatorKeyFrom(material, 'PEP', 54)).toBeNull();
  });

  it('normalizes material and PEP before building the key', () => {
    expect(fatorKeyFrom('  MAT  ', '  PEP  ')).toBe('MAT|PEP');
  });

  it('converts numeric material to a string key', () => {
    expect(fatorKeyFrom(100, 'PEP')).toBe('100|PEP');
  });

  it('uses an empty PEP segment when PEP is blank', () => {
    expect(fatorKeyFrom('MAT', '   ')).toBe('MAT|');
  });

  it('uses an empty PEP segment when PEP is missing', () => {
    expect(fatorKeyFrom('MAT', undefined)).toBe('MAT|');
  });

  it('includes the type for RDA materials', () => {
    expect(fatorKeyFrom(' MAT ', null, 55)).toBe('MAT||55');
  });

  it('omits the type for non-RDA materials', () => {
    expect(fatorKeyFrom('MAT', 'PEP', 7)).toBe('MAT|PEP');
  });
});

describe('toMaterialPepPairs', () => {
  it('returns an empty array for empty input', () => {
    expect(toMaterialPepPairs([])).toEqual([]);
  });

  it('maps a valid row to a normalized pair', () => {
    expect(
      toMaterialPepPairs([
        { material: ' MAT ', def_proj: ' PEP ', id_tipo: 10 },
      ]),
    ).toEqual([{ material: 'MAT', pep_ref: 'PEP', id_tipo: 10 }]);
  });

  it('skips rows without a usable material', () => {
    const result = toMaterialPepPairs([
      { material: null, def_proj: 'PEP' },
      { material: '   ', def_proj: 'PEP' },
      { def_proj: 'PEP' },
      { material: 'MAT', def_proj: 'PEP' },
    ]);

    expect(result).toEqual([{ material: 'MAT', pep_ref: 'PEP', id_tipo: 0 }]);
  });

  it('defaults id_tipo to 0 when it is missing', () => {
    expect(toMaterialPepPairs([{ material: 'MAT', def_proj: 'PEP' }])).toEqual([
      { material: 'MAT', pep_ref: 'PEP', id_tipo: 0 },
    ]);
  });

  it('keeps rows without def_proj and sets pep_ref to null', () => {
    expect(toMaterialPepPairs([{ material: 'MAT', id_tipo: 54 }])).toEqual([
      { material: 'MAT', pep_ref: null, id_tipo: 54 },
    ]);
  });

  it('sets pep_ref to null when def_proj is blank', () => {
    expect(
      toMaterialPepPairs([{ material: 'MAT', def_proj: '  ', id_tipo: 1 }]),
    ).toEqual([{ material: 'MAT', pep_ref: null, id_tipo: 1 }]);
  });

  it('deduplicates rows that normalize to the same key', () => {
    const result = toMaterialPepPairs([
      { material: 'MAT', def_proj: 'PEP', id_tipo: 1 },
      { material: ' MAT ', def_proj: ' PEP ', id_tipo: 1 },
    ]);

    expect(result).toHaveLength(1);
  });

  it('keeps separate pairs for RDA types 54 and 55 with the same material and PEP', () => {
    const result = toMaterialPepPairs([
      { material: 'MAT', def_proj: 'PEP', id_tipo: 54 },
      { material: 'MAT', def_proj: 'PEP', id_tipo: 55 },
    ]);

    expect(result).toEqual([
      { material: 'MAT', pep_ref: null, id_tipo: 54 },
      { material: 'MAT', pep_ref: null, id_tipo: 55 },
    ]);
  });

  it('merges non-RDA rows with different types and keeps the last one', () => {
    const result = toMaterialPepPairs([
      { material: 'MAT', def_proj: 'PEP', id_tipo: 1 },
      { material: 'MAT', def_proj: 'PEP', id_tipo: 2 },
    ]);

    expect(result).toEqual([{ material: 'MAT', pep_ref: 'PEP', id_tipo: 2 }]);
  });

  it('keeps RDA and non-RDA pairs separate for the same material and PEP', () => {
    const result = toMaterialPepPairs([
      { material: 'MAT', def_proj: 'PEP', id_tipo: 10 },
      { material: 'MAT', def_proj: 'PEP', id_tipo: 54 },
    ]);

    expect(result).toHaveLength(2);
  });

  it('preserves the order in which each key first appears', () => {
    const result = toMaterialPepPairs([
      { material: 'B', def_proj: 'P1' },
      { material: 'A', def_proj: 'P2' },
      { material: 'B', def_proj: 'P1' },
    ]);

    expect(result.map((p) => p.material)).toEqual(['B', 'A']);
  });

  it('converts numeric material and def_proj to strings', () => {
    expect(
      toMaterialPepPairs([{ material: 123, def_proj: 456, id_tipo: 55 }]),
    ).toEqual([{ material: '123', pep_ref: null, id_tipo: 55 }]);
  });
});
