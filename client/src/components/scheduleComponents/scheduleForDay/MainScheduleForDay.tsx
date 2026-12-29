"use client";

import dynamic from "next/dynamic";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Cookies } from "react-cookie";

import { fetchData } from "@/actions/fetchData.action";
import { exportExcel } from "@/actions/generateExcel.action";
import { TableWithPagination } from "@/components/common/TableWithPagination";
import { useMapFilter } from "@/contexts/mapFilterContext";
import { useUser } from "@/contexts/userContext";
import { useFeedback } from "@/hooks/useFeedback";

import { FormatCurrency } from "@/utils/formatValue";
import { mountUrl } from "@/utils/mountUrl";
import { Transform } from "@/utils/transform";

import { FiltersInterface } from "@/types/genericFilterSchema";
import { MainInterface } from "@/types/mainInterface";
import ScheduleForDayFilters from "./ScheduleForDayFilters";

const ModalComponent = dynamic(() => import("@/components/common/Modal"), {
  ssr: false,
});

const cookies = new Cookies();

dayjs.extend(customParseFormat);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSchedulePageData(
  value: unknown,
): value is { works: any[]; totals?: Record<string, any> | null } {
  return (
    isRecord(value) &&
    Array.isArray(value.works) &&
    (value.totals === undefined ||
      value.totals === null ||
      isRecord(value.totals))
  );
}

function normalizeSelectedItems(value: unknown): Record<string, string[]> {
  if (!isRecord(value)) return {};

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) &&
        entry[1].every((item) => typeof item === "string"),
    ),
  );
}

function getSavedFilterValue(
  filters: Record<string, any>,
  extraFilters: Record<string, any>,
  currentKey: string,
  legacyKey: string,
) {
  return Object.prototype.hasOwnProperty.call(extraFilters, currentKey)
    ? extraFilters[currentKey]
    : filters[legacyKey];
}

function formatSavedDate(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;

  const parsed = dayjs(value);
  const date = parsed.isValid()
    ? parsed
    : dayjs(value, ["DD/MM/YYYY", "YYYY-MM-DD"], true);

  return date.isValid() ? date.format("DD/MM/YYYY") : null;
}

export default function MainSchduleForDay({
  columns,
  data,
  filtersData,
  token,
}: MainInterface<any>) {
  const { permissions } = useUser();

  const { showError } = useFeedback();
  const { setOvnotas } = useMapFilter();

  const [filteredData, setFilteredData] = useState(data);
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);

  const [isPending, startTransition] = useTransition();
  const [filteredFilters, setFilteredFilters] =
    useState<FiltersInterface>(filtersData);

  // Ajusta filtros baseado na permissão
  useEffect(() => {
    if (permissions?.userType === "PARCEIRO") {
      const { parceira, ...rest } = filtersData;
      setFilteredFilters(rest);
    } else {
      setFilteredFilters(filtersData);
    }
  }, [filtersData, permissions?.userType]);

  const toggleModal = () => setOpen((prev) => !prev);

  const generateExcel = useCallback(
    async (params: Record<string, string | boolean | null>) => {
      const { page, ...formattedParams } = params;

      const url = mountUrl(
        `${process.env.NEXT_PUBLIC_API_URL}/exportacao/programacao`,
        formattedParams,
      );

      try {
        if (token) {
          const response = await exportExcel(url, token);

          if (!response.success) {
            showError(response.message);
            return;
          }

          const downloadUrl = window.URL.createObjectURL(response.data);
          const link = document.createElement("a");
          link.href = downloadUrl;
          link.download = "Exportação Programação.xlsx";
          document.body.append(link);
          link.click();

          document.body.removeChild(link);
          window.URL.revokeObjectURL(downloadUrl);
        }
      } catch (error: any) {
        showError(`Erro ao gerar a planilha: ${error.message}`);
      }
    },
    [showError, token],
  );

  const fetchSchedule = useCallback(
    (params: Record<string, string | boolean | null>) => {
      startTransition(async () => {
        try {
          const response = await fetchData(
            `${process.env.NEXT_PUBLIC_API_URL}/programacao/mensal`,
            params,
            token,
            { cache: "no-store" },
          );

          if (!response.success) {
            showError(response.message);
            return;
          }

          if (!isSchedulePageData(response.data)) {
            showError("A resposta da programação está incompleta ou inválida.");
            return;
          }

          setFilteredData(response.data);
          setOvnotas(response.data?.works);
        } catch (error: any) {
          showError(error.message);
        }
      });
    },
    [showError, token, setOvnotas],
  );

  const handleChangePage = (event: unknown, newPage: number) => {
    setPage(newPage);

    const savedFilters = cookies.get("scheduleForDayFilters");
    const currentFilters = isRecord(savedFilters) ? savedFilters : {};
    const extraFilters = isRecord(currentFilters.extraFilters)
      ? currentFilters.extraFilters
      : {};
    const selectedItems = normalizeSelectedItems(currentFilters.selectedItems);

    const dataInicial = getSavedFilterValue(
      currentFilters,
      extraFilters,
      "dataInicial",
      "startDate",
    );
    const dataFinal = getSavedFilterValue(
      currentFilters,
      extraFilters,
      "dataFinal",
      "endDate",
    );
    const executado = getSavedFilterValue(
      currentFilters,
      extraFilters,
      "executado",
      "executed",
    );
    const pendente = getSavedFilterValue(
      currentFilters,
      extraFilters,
      "pendente",
      "pending",
    );
    const ovnota = getSavedFilterValue(
      currentFilters,
      extraFilters,
      "ovnota",
      "ovnota",
    );

    const newSelectedItems = {
      ...Transform(selectedItems),
      executado: executado === true || executado === "true" ? "true" : "false",
      pendente: pendente === true || pendente === "true" ? "true" : "false",
      dataInicial: formatSavedDate(dataInicial),
      dataFinal: formatSavedDate(dataFinal),
      page: newPage.toString(),
      ovnota: typeof ovnota === "string" && ovnota ? ovnota : null,
      statusPrazo:
        typeof currentFilters.deadlindStatus === "string"
          ? currentFilters.deadlindStatus
          : null,
    };

    fetchSchedule(newSelectedItems);
  };

  return (
    <div className="w-full flex flex-col items-center overflow-y-auto">
      <div className="my-6 w-11/12 flex flex-col">
        <ScheduleForDayFilters
          data={filteredFilters}
          openModal={toggleModal}
          generateExcel={generateExcel}
          isPending={isPending}
          setPage={setPage}
          searchFilteredData={fetchSchedule}
        />
      </div>

      <TableWithPagination
        columns={columns}
        totals={filteredData?.totals || null}
        data={filteredData?.works || []}
        sliceEndIndex={9}
        page={page}
        handleChangePage={handleChangePage}
      />

      <ModalComponent
        open={open}
        onClose={toggleModal}
        title="Valores totais"
        className="w-[95vw] max-w-[95vw]"
      >
        <div className="flex flex-wrap justify-center gap-3 w-full">
          {Object.entries(columns)
            .slice(36)
            .map(([column, value]) => {
              const item: Record<string, any> = filteredData?.totals || {};
              let valueFormatted = item[column];

              if (
                [
                  "total_mo_planejada",
                  "total_mo_exec",
                  "total_mo_suspensa",
                  "total_ponto_a_ponto_programado",
                  "total_ponto_a_ponto_executado",
                ].includes(column)
              ) {
                valueFormatted = FormatCurrency(item[column]);
              }

              return (
                <div key={column} className="flex flex-row shrink-0">
                  <span className="px-2 py-1 bg-[#212E3E] text-zinc-200 flex items-center whitespace-nowrap">
                    <p>{value}</p>
                  </span>
                  <div className="px-3 py-2 border border-solid flex justify-center items-center whitespace-nowrap">
                    <p>
                      {typeof valueFormatted === "number"
                        ? Number(valueFormatted.toFixed(2)).toLocaleString(
                            "pt-BR",
                          )
                        : valueFormatted}
                    </p>
                  </div>
                </div>
              );
            })}
        </div>
      </ModalComponent>
    </div>
  );
}
