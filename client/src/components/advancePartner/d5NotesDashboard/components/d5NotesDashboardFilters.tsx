import { DateFilter } from "@/components/common/filter/DateFilter";
import { MultipleSelectComponent } from "@/components/common/filter/MultipleSelect";
import { FiltersInterface } from "@/types/genericFilterSchema";
import { Dayjs } from "dayjs";
import { D5SapFilter } from "../types/d5NotesDashboard";
import type { LoadMode } from "./d5NotesDashboard";

interface D5NotesDashboardFiltersProps {
  filtersData: FiltersInterface;
  selRegional: string[];
  setSelRegional: (data: string[]) => void;
  selParceira: string[];
  setSelParceira: (data: string[]) => void;
  selMunicipio: string[];
  setSelMunicipio: (data: string[]) => void;
  statusSap: D5SapFilter;
  setStatusSap: (value: D5SapFilter) => void;
  dataCriacaoInicio: Dayjs | null;
  setDataCriacaoInicio: (date: Dayjs | null) => void;
  dataCriacaoFim: Dayjs | null;
  setDataCriacaoFim: (date: Dayjs | null) => void;
  dataConclusaoInicio: Dayjs | null;
  setDataConclusaoInicio: (date: Dayjs | null) => void;
  dataConclusaoFim: Dayjs | null;
  setDataConclusaoFim: (date: Dayjs | null) => void;
  onApplyFilters: (mode: LoadMode) => void;
  isPending: boolean;
  filtersTop: number;
}

const SAP_OPTIONS: { value: D5SapFilter; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "Concluído", label: "Concluído" },
  { value: "Pendente", label: "Pendente" },
];

export function D5NotesDashboardFilters({
  filtersData,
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
  onApplyFilters,
  filtersTop,
  isPending,
}: D5NotesDashboardFiltersProps) {
  return (
    <div
      className="
        sticky z-30
        flex flex-col gap-3
        border border-white/5
        bg-gradient-to-br from-[#1e2f42] to-[#192535]
        p-3 sm:p-4
        shadow-xl backdrop-blur-sm
      "
      style={{ top: filtersTop }}
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {/* ── Grupo 1: Filtros ── */}
        <div className="flex flex-col md:flex-row md:flex-wrap gap-3 md:items-center flex-1 min-w-0">
          {/* Status D5 (SAP) */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-zinc-500 text-xs uppercase tracking-wider whitespace-nowrap">
              Status D5 (SAP)
            </span>
            <div className="flex rounded-xl overflow-hidden border border-white/10">
              {SAP_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setStatusSap(opt.value)}
                  className={`px-2.5 sm:px-3 py-2 text-[10px] sm:text-xs font-bold transition-colors ${
                    statusSap === opt.value
                      ? "bg-[#3b82f6] text-white"
                      : "bg-[#0f1e2e] text-zinc-400 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Datas */}
          <div className="flex flex-wrap gap-2 items-center min-w-0">
            <DateFilter
              startDate={dataCriacaoInicio}
              setStartDate={setDataCriacaoInicio}
              endDate={dataCriacaoFim}
              setEndDate={setDataCriacaoFim}
              startLabel="Criação - Início"
              endLabel="Criação - Fim"
              backgroundColor="#0f1e2e"
              textColor="#a1a1aa"
              svgColor="#94a3b8"
              spacing="!mb-0"
            />
            <DateFilter
              startDate={dataConclusaoInicio}
              setStartDate={setDataConclusaoInicio}
              endDate={dataConclusaoFim}
              setEndDate={setDataConclusaoFim}
              startLabel="Conclusão - Início"
              endLabel="Conclusão - Fim"
              backgroundColor="#0f1e2e"
              textColor="#a1a1aa"
              svgColor="#94a3b8"
              spacing="!mb-0"
            />
          </div>

          {/* Selects */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 flex-1 min-w-0">
            <MultipleSelectComponent
              label="Regionais"
              menuItems={filtersData.regional ?? []}
              selectedItem={selRegional}
              setSelectedItem={setSelRegional}
              valueKey="id"
              displayKey="regional"
              backgroundColor="#0f1e2e"
              textColor="#a1a1aa"
              marginBottom="0"
            />
            <MultipleSelectComponent
              label="Parceira"
              menuItems={filtersData.parceira ?? []}
              selectedItem={selParceira}
              setSelectedItem={setSelParceira}
              valueKey="id"
              displayKey="turma"
              backgroundColor="#0f1e2e"
              textColor="#a1a1aa"
              marginBottom="0"
            />
            <MultipleSelectComponent
              label="Município"
              menuItems={filtersData.municipio ?? []}
              selectedItem={selMunicipio}
              setSelectedItem={setSelMunicipio}
              valueKey="id"
              displayKey="municipio"
              backgroundColor="#0f1e2e"
              textColor="#a1a1aa"
              marginBottom="0"
            />
          </div>
        </div>

        {/* ── Grupo 2: Botões de ação ── */}
        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onApplyFilters("filter")}
            disabled={isPending}
            className="flex-1 lg:flex-none rounded-xl bg-[#3b82f6] px-4 sm:px-6 py-2 text-xs sm:text-sm font-semibold text-white shadow-lg transition-all hover:bg-[#2563eb] hover:shadow-[#3b82f6]/30 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isPending ? "Carregando..." : "Aplicar"}
          </button>

          <button
            type="button"
            onClick={() => onApplyFilters("clear")}
            disabled={isPending}
            className="flex-1 lg:flex-none rounded-xl bg-transparent border border-white/20 px-4 sm:px-6 py-2 text-xs sm:text-sm font-semibold text-zinc-300 transition-all hover:border-white/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            {isPending ? "Carregando..." : "Limpar"}
          </button>
        </div>
      </div>
    </div>
  );
}
