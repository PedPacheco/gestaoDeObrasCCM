// hooks/useD5NotesDashboardFilters.ts
"use client";

import { Dayjs } from "dayjs";
import { useCallback, useState, useTransition } from "react";

import { fetchData } from "@/actions/fetchData.action";

import {
  D5DashboardData,
  EMPTY_D5_DASHBOARD,
} from "@/components/advancePartner/d5NotesDashboard/types/d5NotesDashboard";
import { Transform } from "@/utils/transform";

export type D5SapFilter = "" | "Concluído" | "Pendente";

interface UseD5NotesDashboardFiltersProps {
  token: string;
  initialData: D5DashboardData;
}

export function useD5NotesDashboardFilters({
  token,
  initialData,
}: UseD5NotesDashboardFiltersProps) {
  const [isPending, startTransition] = useTransition();
  const [data, setData] = useState<D5DashboardData>(
    initialData ?? EMPTY_D5_DASHBOARD,
  );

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

  const buildParams = useCallback((): Record<string, string> => {
    const params = Transform({
      idRegional: selRegional,
      idParceira: selParceira,
      idMunicipio: selMunicipio,
    });

    if (statusSap) params.statusD5Sap = statusSap;
    if (dataCriacaoInicio)
      params.dataCriacaoInicial = dataCriacaoInicio.format("YYYY-MM-DD");
    if (dataCriacaoFim)
      params.dataCriacaoFinal = dataCriacaoFim.format("YYYY-MM-DD");
    if (dataConclusaoInicio)
      params.dataConclusaoInicial = dataConclusaoInicio.format("YYYY-MM-DD");
    if (dataConclusaoFim)
      params.dataConclusaoFinal = dataConclusaoFim.format("YYYY-MM-DD");

    return params;
  }, [
    selRegional,
    selParceira,
    selMunicipio,
    statusSap,
    dataCriacaoInicio,
    dataCriacaoFim,
    dataConclusaoInicio,
    dataConclusaoFim,
  ]);

  const fetchDashboard = useCallback(
    async (params: Record<string, string>) => {
      const response = await fetchData(
        `${process.env.NEXT_PUBLIC_API_URL}/notas-d5/dashboard`,
        params,
        token,
        { cache: "no-store" },
      );

      if (response.success) {
        setData(response.data ?? EMPTY_D5_DASHBOARD);
      }
    },
    [token],
  );

  const applyFilters = useCallback(() => {
    const params = buildParams();

    startTransition(async () => {
      try {
        await fetchDashboard(params);
      } catch (error) {
        console.error("[NotasD5Dashboard] erro ao aplicar filtros:", error);
      }
    });
  }, [buildParams, fetchDashboard]);

  const resetFilters = useCallback(() => {
    setSelRegional([]);
    setSelParceira([]);
    setSelMunicipio([]);
    setStatusSap("");
    setDataCriacaoInicio(null);
    setDataCriacaoFim(null);
    setDataConclusaoInicio(null);
    setDataConclusaoFim(null);

    startTransition(async () => {
      try {
        await fetchDashboard({});
      } catch (error) {
        console.error("[NotasD5Dashboard] erro ao limpar filtros:", error);
      }
    });
  }, [fetchDashboard]);

  return {
    data,
    isPending,
    selRegional,
    setSelRegional,
    selParceira,
    setSelParceira,
    selMunicipio,
    setSelMunicipio,
    statusSap,
    setStatusSap,
    dataCriacaoInicio,
    setDataCriacaoInicio,
    dataCriacaoFim,
    setDataCriacaoFim,
    dataConclusaoInicio,
    setDataConclusaoInicio,
    dataConclusaoFim,
    setDataConclusaoFim,
    applyFilters,
    resetFilters,
  };
}
