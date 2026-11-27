/** Documento esperado no campo numDp consoante o tipo de serviço. */
export type DocumentRule = 'DP' | 'BRA' | 'DP_AND_BRA';

export interface DpAndBra {
  readonly dp: string; // 8 dígitos
  readonly bra: string; // mínimo 12 caracteres (validado na entidade)
}

export const DP_REGEX = /^\d{8}$/;
export const MIN_NUM_BRA = 12;

/** Tipos de serviço que exigem DP e/ou BRA. */
const SERVICE_TYPES_REQUIRING_DOCUMENT = [
  'dp',
  'lv',
  'regularização',
  'desativação rd',
  'lv + obra livre',
  'dp + lv',
];

/** Normaliza o tipo de serviço (minúsculas, sem espaços extra). */
export function normalizeServiceType(serviceType?: string): string | null {
  const type = serviceType?.trim().toLowerCase().replace(/\s+/g, ' ');
  return type || null;
}

/**
 * - contém "dp" e "lv" → DP ou BRA
 * - contém "lv"        → BRA
 * - restantes da lista → DP
 * - fora da lista      → null (nada é obrigatório)
 */
export function getDocumentRule(serviceType?: string): DocumentRule | null {
  const type = normalizeServiceType(serviceType);
  if (!type || !SERVICE_TYPES_REQUIRING_DOCUMENT.includes(type)) return null;

  const hasDp = type.includes('dp');
  const hasLv = type.includes('lv');

  if (hasDp && hasLv) return 'DP_AND_BRA';
  if (hasLv) return 'BRA';
  if (hasDp) return 'DP';

  return null;
}

export function parseDpAndBra(value?: string): DpAndBra | null {
  const v = value?.trim();
  if (!v) return null;

  const match = v.match(/^(.*?)\s*[-/]\s*(.*)$/);
  if (!match) return null;

  return { dp: match[1].trim(), bra: match[2].trim() };
}

/** Indica se o número (DP/BRA) é obrigatório e está em falta. */
export function isDocumentMissing(
  numDp?: string,
  serviceType?: string,
): boolean {
  if (!getDocumentRule(serviceType)) return false;

  const value = numDp?.trim();
  return !value || value === '0';
}
