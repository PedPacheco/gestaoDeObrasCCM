import dayjs from "dayjs";

import { Transform } from "@/utils/transform";

interface SavedD5NotesScheduleFilters {
  selectedItems?: Record<string, string[]>;
  extraFilters?: Record<string, unknown>;
}

const BOOLEAN_FILTERS = ["executado", "pendente", "reprovada"] as const;
const DATE_FILTERS = ["dataInicial", "dataFinal"] as const;

export function buildD5NotesScheduleApiParams(
  filters: SavedD5NotesScheduleFilters | undefined,
  page: number | string,
): Record<string, string> {
  const params: Record<string, string> = {
    ...Transform(filters?.selectedItems ?? {}),
    page: String(page),
  };
  const extras = filters?.extraFilters ?? {};

  for (const key of BOOLEAN_FILTERS) {
    const value = extras[key];
    if (value === "true" || value === "false") params[key] = value;
  }

  for (const key of DATE_FILTERS) {
    const value = extras[key];
    if (typeof value !== "string" || !value) continue;

    const date = dayjs(value);
    if (date.isValid()) params[key] = date.format("DD/MM/YYYY");
  }

  const statusSap = extras.statusSap;
  if (statusSap === "Concluído" || statusSap === "Pendente") {
    params.statusSap = statusSap;
  }

  return params;
}
