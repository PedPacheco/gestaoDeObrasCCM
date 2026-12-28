import { MaterialPepPair } from 'src/domain/types';

const normalize = (value: unknown): string | null => {
  if (value == null) return null;
  const v = String(value).trim();
  return v.length ? v : null;
};

export const normalizeMaterial = normalize;
export const normalizePepRef = normalize;

export const isRdaType = (idTipo: number | null | undefined): boolean =>
  idTipo === 54 || idTipo === 55;

/** Para RDA, inclui o tipo na chave para separar fatores de 54 e 55. */
export const fatorKey = (
  material: string,
  pepRef: string | null,
  idTipo?: number,
): string =>
  isRdaType(idTipo) ? `${material}||${idTipo}` : `${material}|${pepRef ?? ''}`;

/** Normaliza os valores e monta a chave. Devolve null se não houver material. */
export const fatorKeyFrom = (
  material: unknown,
  pepRef: unknown,
  idTipo?: number,
): string | null => {
  const m = normalizeMaterial(material);
  if (!m) return null;

  return isRdaType(idTipo)
    ? fatorKey(m, null, idTipo)
    : fatorKey(m, normalizePepRef(pepRef), idTipo);
};

/**
 * Converte as linhas do cn52n em chaves únicas por material, PEP e tipo RDA.
 * As linhas sem def_proj também entram (materiais RDA).
 */
export const toMaterialPepPairs = (
  rows: { material?: unknown; def_proj?: unknown; id_tipo?: number }[],
): MaterialPepPair[] => {
  const pairs = new Map<string, MaterialPepPair>();
  for (const row of rows) {
    const material = normalizeMaterial(row.material);
    if (!material) continue;
    const id_tipo = row.id_tipo ?? 0;
    const pep_ref =
      id_tipo === 54 || id_tipo === 55 ? null : normalizePepRef(row.def_proj);
    pairs.set(fatorKey(material, pep_ref, id_tipo), {
      material,
      pep_ref,
      id_tipo,
    });
  }
  return [...pairs.values()];
};
