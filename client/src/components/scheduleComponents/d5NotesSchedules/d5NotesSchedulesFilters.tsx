"use client";

import "dayjs/locale/pt-br";

import { useEffect, useMemo, useState } from "react";

import { GenericFilterBar } from "@/components/common/filter/genericFilterBar";
import { useSaveFilters } from "@/hooks/filters/useSaveFilters";
import { STATUS_NOT_AVAILABLE } from "@/lib/statusNotAvaliable";
import {
  ExtraFilterValue,
  FilterFieldConfig,
  FiltersInterface,
} from "@/types/genericFilterSchema";
import { Transform } from "@/utils/transform";
import dayjs from "dayjs";

const STATUS_D5_SAP_OPTIONS = ["Concluído", "Pendente"] as const;

const SCHEDULE_FILTER_SCHEMA: FilterFieldConfig[] = [
  { type: "dateRange", key: "data", label: "Data" }, // gera dataInicial / dataFinal
  {
    type: "select",
    dataKey: "regional",
    filterKey: "idRegional",
    valueKey: "id",
    displayKey: "regional",
  },
  {
    type: "select",
    dataKey: "parceira",
    filterKey: "idParceira",
    valueKey: "id",
    displayKey: "turma",
  },
  {
    type: "select",
    dataKey: "tipo",
    filterKey: "idTipo",
    valueKey: "id",
    displayKey: "tipo_obra",
  },
  {
    type: "select",
    dataKey: "municipio",
    filterKey: "idMunicipio",
    valueKey: "id",
    displayKey: "municipio",
  },
  {
    type: "select",
    dataKey: "grupo",
    filterKey: "idGrupo",
    valueKey: "id",
    displayKey: "grupo",
  },
  {
    type: "options",
    key: "statusSap",
    label: "Status D5 (SAP)",
    options: STATUS_D5_SAP_OPTIONS,
  },
  {
    type: "select",
    dataKey: "notaD5",
    filterKey: "idNotaD5",
    valueKey: "id",
    displayKey: "nota_d5",
    virtualized: true,
  },
  {
    type: "select",
    dataKey: "ovnota",
    filterKey: "idOvnota",
    valueKey: "id",
    displayKey: "ovnota",
    label: "Ov/Nota - Ordem/Diagrama",
    virtualized: true,
    secondaryDisplayKey: "ordemDiagrama",
    searchKeys: ["ovnota", "ordemDiagrama"],
  },
  { type: "checkbox", key: "executado", label: "Executadas" },
  { type: "checkbox", key: "pendente", label: "Pendentes" },
  { type: "checkbox", key: "reprovada", label: "Reprovadas" },
];

function deriveScheduleOptions(
  data: Record<string, any[] | undefined>,
  selectedItems: Record<string, string[]>,
) {
  const next = { ...data };

  const idGrupos = selectedItems.idGrupo?.map(Number);
  if (idGrupos?.length) {
    next.tipo = next.tipo?.filter((item) => idGrupos.includes(item.id_grupo));
  }

  const idRegionais = selectedItems.idRegional?.map(Number);
  if (idRegionais?.length) {
    next.municipio = next.municipio?.filter((item) =>
      idRegionais.includes(item.id_regional),
    );
  }

  return next;
}

function applyScheduleFilters(
  data: FiltersInterface,
  filtersObject: Record<string, any>,
) {
  return deriveScheduleOptions(data, filtersObject.selectedItems ?? {});
}

const EMPTY_EXTRA_VALUES: Record<string, ExtraFilterValue> = {
  dataInicial: null,
  dataFinal: null,
  executado: "",
  pendente: "",
  reprovada: "",
  statusSap: "",
};

interface D5NotesSchedulesFiltersProps {
  data: FiltersInterface;
  url: string;
  searchFilteredData: (
    params: Record<string, string[] | string | boolean | null>,
  ) => void;
  generateExcel: (params: Record<string, string | string[] | boolean>) => void;
  isPending: boolean;
}

export default function D5NotesSchedulesFilters({
  data,
  url,
  isPending,
  generateExcel,
  searchFilteredData,
}: D5NotesSchedulesFiltersProps) {
  const formattedFilters = useMemo<FiltersInterface>(
    () => ({
      ...data,
      status: data.status?.filter(
        (item) => !STATUS_NOT_AVAILABLE.has(Number(item.id)),
      ),
    }),
    [data],
  );

  const { clearFilters, filters, saveFilters, filteredData } = useSaveFilters({
    pageKey: url,
    data: formattedFilters,
    applyFilters: applyScheduleFilters,
  });

  const [selectedItems, setSelectedItems] = useState<Record<string, string[]>>(
    {},
  );
  const [extraValues, setExtraValues] =
    useState<Record<string, ExtraFilterValue>>(EMPTY_EXTRA_VALUES);

  useEffect(() => {
    if (!filters) return;

    setSelectedItems(filters.selectedItems || {});

    const saved = filters.extraFilters;
    if (saved) {
      setExtraValues({
        dataInicial: saved.dataInicial ? dayjs(saved.dataInicial) : null,
        dataFinal: saved.dataFinal ? dayjs(saved.dataFinal) : null,
        executado: saved.executado ?? "",
        pendente: saved.pendente ?? "",
        reprovada: saved.reprovada || "",
        statusSap: saved.statusSap ?? "",
      });
    }
  }, [filters]);

  function buildSavedExtras() {
    const toIso = (value: ExtraFilterValue) =>
      dayjs.isDayjs(value) && value.isValid() ? value.format("YYYY-MM-DD") : "";

    return {
      dataInicial: toIso(extraValues.dataInicial),
      dataFinal: toIso(extraValues.dataFinal),
      executado: (extraValues.executado as string) ?? "",
      pendente: (extraValues.pendente as string) ?? "",
      reprovada: (extraValues.reprovada as string) ?? "",
      statusSap: (extraValues.statusSap as string) ?? "",
    };
  }

  function buildApiParams() {
    const params: Record<string, string> = {
      executado: (extraValues.executado === "true").toString(),
      pendente: (extraValues.pendente === "true").toString(),
      reprovada: (extraValues.reprovada === "true").toString(),
    };

    if (
      dayjs.isDayjs(extraValues.dataInicial) &&
      extraValues.dataInicial.isValid()
    ) {
      params.dataInicial = extraValues.dataInicial.format("DD/MM/YYYY");
    }
    if (
      dayjs.isDayjs(extraValues.dataFinal) &&
      extraValues.dataFinal.isValid()
    ) {
      params.dataFinal = extraValues.dataFinal.format("DD/MM/YYYY");
    }
    if (
      typeof extraValues.statusSap === "string" &&
      extraValues.statusSap !== ""
    ) {
      params.statusSap = extraValues.statusSap;
    }

    return params;
  }

  function handleApplyFilters() {
    saveFilters(selectedItems, buildSavedExtras());

    searchFilteredData({
      ...Transform(selectedItems),
      ...buildApiParams(),
      page: "0",
    });
  }

  function handleClearFilters() {
    setSelectedItems({});
    setExtraValues(EMPTY_EXTRA_VALUES);
    clearFilters();

    searchFilteredData({
      executado: false,
      pendente: false,
      reprovada: false,
      page: "0",
    });
  }

  function handleGenerateExcel() {
    const extraParams = buildApiParams();

    generateExcel({
      ...Transform(selectedItems),
      ...extraParams,
    });
  }

  return (
    <GenericFilterBar
      schema={SCHEDULE_FILTER_SCHEMA}
      data={filteredData}
      deriveOptions={deriveScheduleOptions}
      selectedItems={selectedItems}
      onSelectedItemsChange={setSelectedItems}
      extraValues={extraValues}
      onExtraValuesChange={setExtraValues}
      isPending={isPending}
      onApply={handleApplyFilters}
      onClear={handleClearFilters}
      hasExport={true}
      handleGenerateExcel={handleGenerateExcel}
    />
  );
}
