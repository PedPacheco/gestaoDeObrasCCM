"use client";

import { Dayjs } from "dayjs";
import { useEffect, useState, useTransition } from "react";

import { TabLoading } from "@/components/common/tabStatus";
import { useSaveFilters } from "@/hooks/filters/useSaveFilters";
import { useFeedback } from "@/hooks/useFeedback";
import { FiltersInterface } from "@/types/genericFilterSchema";

import {
  D5DashboardData,
  D5SapFilter,
  EMPTY_D5_DASHBOARD,
} from "../types/d5NotesDashboard";
import {
  D5PrazoChart,
  D5StatusSplitChart,
  D5TrendChart,
} from "./chartsSection";
import { D5NotesDashboardFilters } from "./d5NotesDashboardFilters";
import { D5NotesKpiSection } from "./kpiSection";
import { loadD5Dashboard } from "./loadD5Dashboard";
import { D5NotesMotivosSection } from "./motivosSection";

export type LoadMode = "filter" | "clear";

interface Props {
  filtersData: FiltersInterface;
  token: string;
  filtersTop: number;
}

export default function D5NotesDashboard({
  filtersData,
  token,
  filtersTop,
}: Props) {
  const { showError } = useFeedback();
  const [isPending, startTransition] = useTransition();

  const { filteredData } = useSaveFilters({
    pageKey: "d5NotesDashboardFilters",
    data: filtersData,
  });

  const [data, setData] = useState<D5DashboardData>(EMPTY_D5_DASHBOARD);
  const [initialLoading, setInitialLoading] = useState(true);

  const [selRegional, setSelRegional] = useState<string[]>([]);
  const [selParceira, setSelParceira] = useState<string[]>([]);
  const [selMunicipio, setSelMunicipio] = useState<string[]>([]);
  const [statusSap, setStatusSap] = useState<D5SapFilter>("");
  const [dataCriacaoInicio, setDataCriacaoInicio] = useState<Dayjs | null>(
    null,
  );
  const [dataCriacaoFim, setDataCriacaoFim] = useState<Dayjs | null>(null);
  const [dataConclusaoInicio, setDataConclusaoInicio] = useState<Dayjs | null>(
    null,
  );
  const [dataConclusaoFim, setDataConclusaoFim] = useState<Dayjs | null>(null);

  useEffect(() => {
    let active = true;

    loadD5Dashboard(token).then((result) => {
      if (!active) return; // desmontado ou Strict Mode
      if (result.ok) setData(result.data);
      else showError(result.error);
      setInitialLoading(false);
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // CONFIRMAR: nomes dos parâmetros e formato de data esperados pelo DTO
  const buildParams = (): Record<string, string[]> | undefined => {
    const params: Record<string, string[]> = {};

    if (selRegional.length) params.idRegional = selRegional;
    if (selParceira.length) params.idParceira = selParceira;
    if (selMunicipio.length) params.idMunicipio = selMunicipio;
    if (statusSap) params.statusD5Sap = [statusSap];

    const dates = {
      dataCriacaoInicial: dataCriacaoInicio,
      dataCriacaoFinal: dataCriacaoFim,
      dataConclusaoInicial: dataConclusaoInicio,
      dataConclusaoFinal: dataConclusaoFim,
    };
    Object.entries(dates).forEach(([key, date]) => {
      if (date?.isValid()) params[key] = [date.format("YYYY-MM-DD")];
    });

    return Object.keys(params).length ? params : undefined;
  };

  const clearSelection = () => {
    setSelRegional([]);
    setSelParceira([]);
    setSelMunicipio([]);
    setStatusSap("");
    setDataCriacaoInicio(null);
    setDataCriacaoFim(null);
    setDataConclusaoInicio(null);
    setDataConclusaoFim(null);
  };

  const loadMetrics = (mode: LoadMode = "filter") => {
    const isClear = mode === "clear";
    if (isClear) clearSelection();

    // No modo "clear" não se usa o estado: os setters ainda não foram aplicados
    const params = isClear ? undefined : buildParams();

    startTransition(async () => {
      const result = await loadD5Dashboard(token, params);
      if (!result.ok) {
        showError(result.error);
        return;
      }
      startTransition(() => setData(result.data));
    });
  };

  if (initialLoading) {
    return <TabLoading message="Carregando dados" />;
  }

  console.log("Carregou o dashboard das Notas D5");

  return (
    <div className="flex flex-col gap-4 sm:gap-6 pb-6">
      <D5NotesDashboardFilters
        filtersData={filteredData}
        selRegional={selRegional}
        setSelRegional={setSelRegional}
        selParceira={selParceira}
        setSelParceira={setSelParceira}
        selMunicipio={selMunicipio}
        setSelMunicipio={setSelMunicipio}
        statusSap={statusSap}
        setStatusSap={setStatusSap}
        dataCriacaoInicio={dataCriacaoInicio}
        setDataCriacaoInicio={setDataCriacaoInicio}
        dataCriacaoFim={dataCriacaoFim}
        setDataCriacaoFim={setDataCriacaoFim}
        dataConclusaoInicio={dataConclusaoInicio}
        setDataConclusaoInicio={setDataConclusaoInicio}
        dataConclusaoFim={dataConclusaoFim}
        setDataConclusaoFim={setDataConclusaoFim}
        onApplyFilters={loadMetrics}
        isPending={isPending}
        filtersTop={filtersTop}
      />

      <D5NotesKpiSection data={data} filtersData={filtersData} />

      <D5NotesMotivosSection motivos={data.motivosD5} />

      <div className="flex flex-col gap-4 px-4 sm:px-5">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <D5TrendChart trend={data.trend} />
          <D5PrazoChart prazo={data.prazo} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <D5StatusSplitChart
            title="Notas por Regional"
            data={data.byRegional}
          />
          <D5StatusSplitChart
            title="Notas por Parceira"
            data={data.byPartner}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <D5StatusSplitChart
            title="Financeiro por Regional"
            data={data.financeiroPorRegional}
            currency
          />
          <D5StatusSplitChart
            title="Financeiro por Parceira"
            data={data.financeiroPorParceira}
            currency
          />
        </div>
      </div>
    </div>
  );
}
