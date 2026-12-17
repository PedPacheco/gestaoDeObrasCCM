const BASE_EXCLUDED_PARTNERS = [
  "EDP",
  "ELETROREDE",
  "MONTELBRAS",
  "COMPEL",
  "ROTARY",
] as const;

const UNDEFINED_PARTNER_LABELS = ["NÃO DEFINIDO", "NAO DEFINIDO"] as const;

/** Mantém o comportamento atual (exclui também "NÃO DEFINIDO"). */
export const EXCLUDE_PARCEIRAS: ReadonlySet<string> = new Set([
  ...BASE_EXCLUDED_PARTNERS,
  ...UNDEFINED_PARTNER_LABELS,
]);

const EXCLUDE_PARCEIRAS_BASE: ReadonlySet<string> = new Set(
  BASE_EXCLUDED_PARTNERS,
);

type PartnerFilterOptions = { includeUndefined?: boolean };

export function isExcludedPartner(
  name: string | null | undefined,
  { includeUndefined = false }: PartnerFilterOptions = {},
): boolean {
  if (!name) return true; // sem nome, não aparece no seletor
  const set = includeUndefined ? EXCLUDE_PARCEIRAS_BASE : EXCLUDE_PARCEIRAS;
  return set.has(name.trim().toUpperCase());
}

export function filterPartners<T extends { turma?: string | null }>(
  partners: T[] | null | undefined,
  options?: PartnerFilterOptions,
): T[] {
  return (partners ?? []).filter(
    (item) => !isExcludedPartner(item.turma, options),
  );
}
