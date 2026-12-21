"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { useUser } from "@/contexts/userContext";
import { PARTNERS } from "@/lib/dashboard/constants";
import { FiltersInterface } from "@/types/genericFilterSchema";
import { LoadingComponent } from "../common/Loading";
import AdherenceToScheduleDashboard, {
  AderenciaRow,
  EliminacaoRow,
} from "./adherenceToSchedule/adherenceToSchedule";
import { AdvancePartnerPillarResult } from "./adherenceToSchedule/indicators/types";
import MainComplaintsAndOmbudsmansOffice from "./complaintsAndOmbudsmansOffice/mainComplaintsAndOmbudsmansOffice";
import D5NotesDashboard from "./d5NotesDashboard/components/d5NotesDashboard";
import { D5DashboardData } from "./d5NotesDashboard/types/d5NotesDashboard";

export interface Kpis {
  total: number;
  concludedThisMonth: number;
  portfoliototal: number;
  valueExecutedTotal: number;
  totalConcluded: number;
  withoutSchedule: number;
  executionRate: number;
}

interface ByStatus {
  status: string;
  count: number;
}
interface ByRegional {
  regional: string;
  total: number;
  concluded: number;
}
interface Trend {
  month: string;
  entered: number;
  concluded: number;
}
interface TopPartner {
  partner: string;
  total: number;
}
interface RecentWork {
  ovnota: string;
  status: string;
  partner: string;
  municipio: string;
  executado: number | null;
  entrada: string;
}

export interface DataDashboardInterface {
  kpis: Kpis;
  byStatus: ByStatus[];
  byRegional: ByRegional[];
  trend: Trend[];
  topPartners: TopPartner[];
  partnerDetails: Record<string, { status: string; count: number }[]>;
  recentWorks: RecentWork[];
}

interface Props {
  initialEliminacao: EliminacaoRow[];
  initialAderencia: AderenciaRow[];
  initialSparklinesPartners: any[];
  initialPartnerWeeks: any[];
  initialReasonsReascheduling: any[];
  initialIndicators: AdvancePartnerPillarResult[];
  initialD5Notes: D5DashboardData;
  initialSummary: any;
  initialDailyGoal: number;
  token: string;
  filtersData: FiltersInterface;
}

type Tab = "aderencia-programacao" | "reclamacoes-ouvidoria" | "notas-d5";

export default function AdvancePartnerDashboard({
  token,
  initialAderencia,
  initialDailyGoal,
  initialEliminacao,
  initialSummary,
  initialPartnerWeeks,
  initialReasonsReascheduling,
  initialSparklinesPartners,
  initialIndicators,
  filtersData,
}: Props) {
  const { permissions } = useUser();

  const isLoaded = permissions !== null && permissions !== undefined;

  const tabSwitcherRef = useRef<HTMLDivElement>(null);
  const [tabSwitcherHeight, setTabSwitcherHeight] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>("aderencia-programacao");

  const [complaintsVisited, setComplaintsVisited] = useState<boolean>(false);
  const [d5NotesVisited, setD5NotesVisited] = useState<boolean>(false);

  const selectTab = (tab: Tab) => {
    setActiveTab(tab);
    if (tab === "reclamacoes-ouvidoria") setComplaintsVisited(true);
    if (tab === "notas-d5") setD5NotesVisited(true);
  };

  useEffect(() => {
    if (!tabSwitcherRef.current) return;

    const observer = new ResizeObserver(([entry]) => {
      setTabSwitcherHeight(entry.contentRect.height);
    });

    observer.observe(tabSwitcherRef.current);

    return () => observer.disconnect();
  }, []);

  const filtersTop = 76 + tabSwitcherHeight;

  const allTabs: { key: Tab; label: string }[] = [
    { key: "aderencia-programacao", label: "Aderência à Programação" },
    { key: "reclamacoes-ouvidoria", label: "Reclamações e Ouvidorias" },
    { key: "notas-d5", label: "Notas D5" },
  ];
  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="h-5 overflow-hidden flex items-center justify-center">
            <LoadingComponent color="text-black" />
          </div>

          <span className="text-sm text-zinc-500">
            Carregando dados do Dashboard
          </span>
        </div>
      </div>
    );
  }

  console.log();

  return (
    <>
      {/* ── Tab Switcher ─────────────────────────────────────── */}
      <div
        ref={tabSwitcherRef}
        className="sticky top-16 z-30 bg-white flex justify-between items-center gap-1 px-3 pt-3 pb-0 border-b border-white/5"
      >
        <div className="flex gap-1">
          {allTabs.map(({ key, label }) => (
            <button
              key={key}
              role="tab"
              onClick={() => selectTab(key)}
              className={`px-3 py-2.5 text-base font-semibold tracking-wide rounded-t-xl transition-all duration-200 ${
                activeTab === key
                  ? "bg-gradient-to-br from-[#1e2f42] to-[#192535] text-white border border-b-0 border-white/10 shadow-lg"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 pb-2">
          {PARTNERS.map((item, index) => (
            <div
              key={index}
              className="relative h-12 w-20 opacity-80 transition hover:opacity-100"
            >
              <Image
                title={item.name}
                src={item.logo}
                alt={`Parceira ${index + 1}`}
                fill
                className="object-contain"
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── Tab Content ──────────────────────────────────────── */}
      <div hidden={activeTab !== "aderencia-programacao"}>
        <AdherenceToScheduleDashboard
          initialEliminacao={initialEliminacao}
          initialAderencia={initialAderencia}
          initialSparklinesPartners={initialSparklinesPartners}
          initialPartnerWeeks={initialPartnerWeeks}
          initialDailyGoal={initialDailyGoal}
          initialReasonsReascheduling={initialReasonsReascheduling}
          initialSummary={initialSummary}
          initialIndicators={initialIndicators}
          filtersData={filtersData}
          filtersTop={filtersTop}
          token={token}
        />
      </div>

      {/* Só faz o pedido na primeira visita; depois fica montado e escondido */}
      {complaintsVisited && (
        <div hidden={activeTab !== "reclamacoes-ouvidoria"}>
          <MainComplaintsAndOmbudsmansOffice
            filtersData={filtersData}
            token={token}
          />
        </div>
      )}

      {d5NotesVisited && (
        <div hidden={activeTab !== "notas-d5"}>
          <D5NotesDashboard
            filtersData={filtersData}
            token={token}
            filtersTop={filtersTop}
          />
        </div>
      )}
    </>
  );
}
