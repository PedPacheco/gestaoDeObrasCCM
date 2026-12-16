import { MaterialPepPair } from 'src/domain/types';

const normalize = (value: unknown): string | null => {
  if (value == null) return null;
  const v = String(value).trim();
  return v.length ? v : null;
};

export const normalizeMaterial = normalize;
export const normalizePepRef = normalize;

/** Chave usada no Map de fatores. Quando não há PEP, fica "material|". */
export const fatorKey = (material: string, pepRef: string | null): string =>
  `${material}|${pepRef ?? ''}`;

/** Normaliza os valores e monta a chave. Devolve null se não houver material. */
export const fatorKeyFrom = (
  material: unknown,
  pepRef: unknown,
): string | null => {
  const m = normalizeMaterial(material);
  return m ? fatorKey(m, normalizePepRef(pepRef)) : null;
};

/**
 * Converte as linhas do cn52n em pares únicos (material, pep_ref).
 * As linhas sem def_proj também entram (materiais RDA).
 */
export const toMaterialPepPairs = (
  rows: { material?: unknown; def_proj?: unknown }[],
): MaterialPepPair[] => {
  const pairs = new Map<string, MaterialPepPair>();
  for (const row of rows) {
    const material = normalizeMaterial(row.material);
    if (!material) continue;
    const pep_ref = normalizePepRef(row.def_proj);
    pairs.set(fatorKey(material, pep_ref), { material, pep_ref });
  }
  return [...pairs.values()];
};
