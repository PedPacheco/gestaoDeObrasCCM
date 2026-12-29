import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { cookies } from "next/headers";

import { ErrorThrower } from "@/components/common/ErrorThrower";
import { fetchData } from "@/actions/fetchData.action";
import { fetchFilters } from "@/actions/fetchFilters.action";
import MainSchduleForDay from "@/components/scheduleComponents/scheduleForDay/MainScheduleForDay";
import { EmotionCacheProvider } from "@/theme/emotionCache";
import { FiltersInterface } from "@/types/genericFilterSchema";
import { Transform } from "@/utils/transform";

dayjs.extend(customParseFormat);

export const dynamic = "force-dynamic";
export const revalidate = 0;

type SavedFilters = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiltersInterface(value: unknown): value is FiltersInterface {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (options) => options === undefined || Array.isArray(options),
    )
  );
}

function parseSavedFilters(value?: string): SavedFilters {
  if (!value) return {};

  try {
    const parsed: unknown = JSON.parse(value);
    if (isRecord(parsed)) return parsed;
  } catch (error: unknown) {
    console.warn("Cookie de filtros de programação inválido; usando filtros vazios.", error);
    return {};
  }

  console.warn("Cookie de filtros de programação em formato inválido; usando filtros vazios.");
  return {};
}

function normalizeSelectedItems(value: unknown): Record<string, string[]> {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    console.warn("Filtros selecionados inválidos no cookie; ignorando os valores.");
    return {};
  }

  const entries = Object.entries(value);
  const validEntries = entries.filter(
    (entry): entry is [string, string[]] =>
      Array.isArray(entry[1]) &&
      entry[1].every((item) => typeof item === "string"),
  );

  if (validEntries.length !== entries.length) {
    console.warn("Alguns filtros salvos são inválidos; ignorando esses valores.");
  }

  return Object.fromEntries(validEntries);
}

function getSavedValue(
  currentFilters: SavedFilters,
  extraFilters: SavedFilters,
  currentKey: string,
  legacyKey: string,
): unknown {
  return Object.prototype.hasOwnProperty.call(extraFilters, currentKey)
    ? extraFilters[currentKey]
    : currentFilters[legacyKey];
}

function formatSavedDate(value: unknown, key: string): string | null {
  if (typeof value !== "string" || !value) return null;

  const parsed = dayjs(value);
  const date = parsed.isValid()
    ? parsed
    : dayjs(value, ["DD/MM/YYYY", "YYYY-MM-DD"], true);

  if (!date.isValid()) {
    console.warn(`Data inválida no filtro salvo "${key}"; ignorando o valor.`);
    return null;
  }

  return date.format("DD/MM/YYYY");
}

function formatSavedBoolean(value: unknown, key: string): string {
  if (value === true || value === "true") return "true";
  if (
    value === undefined ||
    value === false ||
    value === "false" ||
    value === ""
  ) {
    return "false";
  }

  console.warn(`Valor inválido no filtro salvo "${key}"; usando "false".`);
  return "false";
}

function formatSavedText(value: unknown, key: string): string {
  if (value === undefined || value === null || typeof value === "string") {
    return typeof value === "string" ? value : "";
  }

  console.warn(`Valor inválido no filtro salvo "${key}"; ignorando o valor.`);
  return "";
}

export default async function ScheduleForDay() {
  const cookieStore = await cookies();
  const cookieParams = cookieStore.get("scheduleForDayFilters")?.value;
  const params = parseSavedFilters(cookieParams);
  const extraFilters = isRecord(params.extraFilters) ? params.extraFilters : {};
  const selectedItems = normalizeSelectedItems(params.selectedItems);

  const filtersValues = {
    ...Transform(selectedItems),
    dataInicial: formatSavedDate(
      getSavedValue(params, extraFilters, "dataInicial", "startDate"),
      "dataInicial",
    ),
    dataFinal: formatSavedDate(
      getSavedValue(params, extraFilters, "dataFinal", "endDate"),
      "dataFinal",
    ),
    executado: formatSavedBoolean(
      getSavedValue(params, extraFilters, "executado", "executed"),
      "executado",
    ),
    pendente: formatSavedBoolean(
      getSavedValue(params, extraFilters, "pendente", "pending"),
      "pendente",
    ),
    ovnota: formatSavedText(
      getSavedValue(params, extraFilters, "ovnota", "ovnota"),
      "ovnota",
    ),
    page: "0",
  };

  let filters: unknown;
  let scheduleData: Awaited<ReturnType<typeof fetchData>>;
  try {
    [filters, scheduleData] = await Promise.all([
      fetchFilters({
        regional: true,
        municipio: true,
        parceira: true,
        grupo: true,
        tipo: true,
        status: true,
        statusProgramacao: true,
        statusSap: true,
        tecnico: true,
      }),
      fetchData(
        `${process.env.NEXT_PUBLIC_API_URL}/programacao/mensal`,
        filtersValues,
        cookieStore.get("token")?.value,
        { cache: "no-store" },
      ),
    ]);
  } catch (error: unknown) {
    return (
      <ErrorThrower
        message={
          error instanceof Error
            ? error.message
            : "Erro ao carregar os dados da programação."
        }
      />
    );
  }

  if (!isFiltersInterface(filters)) {
    return <ErrorThrower message="A resposta dos filtros está inválida." />;
  }

  if (!scheduleData.success) {
    return <ErrorThrower message={scheduleData.message} />;
  }

  const { data, token } = scheduleData;
  if (
    !isRecord(data) ||
    !Array.isArray(data.works) ||
    (data.totals !== undefined &&
      data.totals !== null &&
      !isRecord(data.totals))
  ) {
    return (
      <ErrorThrower message="A resposta da programação está incompleta ou inválida." />
    );
  }

  const columns = {
    id: "ID",
    ovnota: "Nota/Ov",
    ordemdiagrama: "Ordem",
    restricao_aberta: "Restrição !!",
    encontrado: "Ponto a Ponto",
    mun: "Mun",
    regional: "Regional",
    conjunto: "Conjunto",
    circuito: "Circuito",
    prazo_fim: "Prazo",
    status_prazo: "Status prazo",
    status_ov_sap: "Status SAP",
    tipo_obra: "Tipo",
    qtde_planejada: "Quantidade planejada",
    qtde_pend: "Quantidade pendente",
    mo_prog: "MO Programada (SAP)",
    mo_exec: "MO Executada (SAP)",
    moPlanejadaPontoAPonto: "MO Programada (Ponto a Ponto)",
    moExecutadoPontoAPonto: "MO Executada Ponto a Ponto)",
    mo_forecast: "Forecast serviço",
    mat_forecast: "Forecast material",
    forecast_total: "Total forecast",
    turma: "Parceira",
    executado: "Executado",
    status: "Status da Obra",
    status_programacao: "Status da programação",
    data_prog: "Data programada",
    prog: "% Programado",
    exec: "% Executado",
    num_dp: "Número DP",
    hora_ini: "Horário Início",
    hora_ter: "Horário Término",
    equipe_linha_viva: "Equipe LV",
    equipe_linha_morta: "Equipe LM",
    equipe_regularizacao: "Equipe Reg",
    tecnico: "Técnico Responsável",
    total_obras: "Total de obras",
    total_equipe_linha_viva: "Total Equipe LV",
    total_equipe_linha_morta: "Total Equipe LM",
    total_equipe_regularizacao: "Total Equipe Reg",
    total_mo_planejada: "Total MO(SAP) Programado",
    total_mo_exec: "Total MO(SAP) Executado",
    total_ponto_a_ponto_programado: "Total MO(Ponto a ponto) Programado",
    total_ponto_a_ponto_executado: "Total MO(Ponto a ponto) Executado",
    total_qtde_planejada: "Total QTDE planejada",
  };

  return (
    <EmotionCacheProvider>
      <MainSchduleForDay
        columns={columns}
        data={data}
        filtersData={filters}
        token={token}
      />
    </EmotionCacheProvider>
  );
}
