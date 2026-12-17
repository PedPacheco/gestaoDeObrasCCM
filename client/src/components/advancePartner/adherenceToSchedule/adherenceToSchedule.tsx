"use client";

import { useAdherenceToScheduleFilters } from "@/hooks/advancePartner/useAdvancePartnerFilters";
import { AdvancePartnerFilters } from "./adherenceToScheduleFilters";
import { ChartReasonsReascheduling } from "./chartReasonsReascheduling";

import { AdvancePartnerIndicatorsSection } from "@/components/advancePartner/adherenceToSchedule/indicators/components/advancePartnerIndicator";
import { AdvancePartnerPillarResult } from "@/components/advancePartner/adherenceToSchedule/indicators/types";
import { KpiSection } from "./kpiSection";
import { SparklinesSection } from "./sparklinesSection";

// ── Types ──────────────────────────────────────────────────────────────────

export interface EliminacaoRow {
  month: string;
  total: number;
  withRestriction: number;
  withoutRestriction: number;
  pct: number;
}

export interface AderenciaRow {
  week: string;
  total: number;
  executed: number;
  partialExecuted: number;
  notExecuted: number;
  notInformed: number;
  pct: number;
}

export interface MotivoRow {
  id_obra: number;
  ovnota: string;
  motivo: string;
  data_prog: string;
  responsavel?: string;
  mo_nao_executada: number;
  observacao_execucao?: string | null;
}

interface Props {
  initialEliminacao: EliminacaoRow[];
  initialAderencia: AderenciaRow[];
  initialSparklinesPartners: any[];
  initialPartnerWeeks: any[];
  initialReasonsReascheduling: any[];
  initialIndicators: AdvancePartnerPillarResult[];
  initialSummary: any;
  initialDailyGoal: number;
  filtersData: any;
  token: string;
  filtersTop: number;
}

export function pctExact(num: number, den: number) {
  if (den === 0) return 0;
  return Math.round((num / den) * 100 * 10) / 10;
}

export function pctColorGripSchedule(pct: number) {
  if (pct >= 85) {
    return {
      bg: "#053715",
      text: "#53FF75",
      bar: "#53FF75",
    };
  }

  if (pct >= 71 && pct < 85) {
    return {
      bg: "#451a03",
      text: "#facc15",
      bar: "#facc15",
    };
  }

  return {
    bg: "#450a0a",
    text: "#f87171",
    bar: "#ef4444",
  };
}

export function pctColorRestrictionsElimination(pct: number) {
  if (pct >= 100) {
    return {
      bg: "#053715",
      text: "#53FF75",
      bar: "#53FF75",
    };
  }

  if (pct >= 86 && pct < 100) {
    return {
      bg: "#451a03",
      text: "#facc15",
      bar: "#facc15",
    };
  }

  return {
    bg: "#450a0a",
    text: "#f87171",
    bar: "#ef4444",
  };
}

export default function AdherenceToScheduleDashboard({
  initialEliminacao,
  initialAderencia,
  initialPartnerWeeks,
  initialSummary,
  initialReasonsReascheduling,
  initialSparklinesPartners,
  initialDailyGoal,
  initialIndicators,
  filtersData,
  filtersTop,
  token,
}: Props) {
  const {
    aderencia,
    applyFilters,
    eliminacao,
    indicadores,
    startDate,
    endDate,
    finalWeek,
    initialWeek,
    isPending,
    motivos,
    resetFilters,
    selParceira,
    selRegional,
    motivoTab,
    semanasMap,
    setStartDate,
    setEndDate,
    setFinalWeek,
    setInitialWeek,
    setSelParceira,
    setSelRegional,
    setMotivoTab,
    sparklines,
    taxaExec,
    dailyGoal,
    filterMode,
    setFilterMode,
  } = useAdherenceToScheduleFilters({
    token,
    filtersData,
    initialEliminacao,
    initialAderencia,
    initialPartnerWeeks,
    initialReasonsReascheduling,
    initialSparklinesPartners,
    initialSummary,
    initialDailyGoal,
    initialIndicators,
  });

  console.log(initialIndicators);

  return (
    // Removido: useState desnecessário que não estava em uso
    // Layout principal: flex-col com gap consistente e padding lateral responsivo
    <div className="flex flex-col gap-4 sm:gap-6 pb-6">
      {/* ── Filtros ── */}
      <AdvancePartnerFilters
        startDate={startDate}
        endDate={endDate}
        filtersData={filtersData}
        initialWeek={initialWeek}
        finalWeek={finalWeek}
        selectedParceira={selParceira}
        selectedRegional={selRegional}
        filterMode={filterMode}
        motivoTab={motivoTab}
        setMotivoTab={setMotivoTab}
        setFilterMode={setFilterMode}
        setSelectedParceira={setSelParceira}
        setSelectedRegional={setSelRegional}
        setStartDate={setStartDate}
        setEndDate={setEndDate}
        setFinalWeek={setFinalWeek}
        setInitialWeek={setInitialWeek}
        applyFilters={applyFilters}
        clearFilters={resetFilters}
        isPending={isPending}
        filtersTop={filtersTop}
      />

      {/* ── KPIs ── */}
      <KpiSection
        aderencia={aderencia}
        eliminacao={eliminacao}
        taxaExec={taxaExec}
        reasonsReascheduling={motivos}
        dailyGoal={dailyGoal}
      />

      {/* ── Sparklines: 3 cards — Empresas | Eliminação | Aderência ── */}
      <SparklinesSection
        sparklines={sparklines}
        filtersPartner={filtersData.parceira}
        loading={isPending}
        semanasMap={semanasMap}
      />

      {/* ── Motivos de Reprogramação ── */}
      {/* Padding lateral padronizado via px-4 sm:px-5 para consistência com KpiSection/SparklinesSection */}
      <div className="w-full px-4 sm:px-5">
        <ChartReasonsReascheduling
          motivos={motivos}
          aderencia={aderencia}
          isPending={isPending}
        />
      </div>

      <div className="w-full px-4 sm:px-5">
        <AdvancePartnerIndicatorsSection
          indicators={indicadores}
          partners={filtersData.parceira || []}
        />
      </div>
    </div>
  );
}
