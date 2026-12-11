import { useMemo } from "react";
import { Cookies } from "react-cookie";

import { KpiCard } from "../common/KpiCard";
import { FormatCurrencyWhole, NUM } from "@/utils/formatValue";
import { FiltersInterface } from "@/types/genericFilterSchema";
import { D5DashboardData } from "./d5NotesDashboard";

const D5_LIST_COOKIE = "d5NotesFilters";

/** Mesmas duas situações usadas pela "Visão SIGO" no backend (dashboard de Notas D5). */
const SIGO_PENDING_STATUSES = ["AGUARDANDO PROGRAMAÇÃO", "PROGRAMADO"];

/** "Concluídas" da Visão SIGO = Status Executada ou Programado (sem olhar o SAP). */
const SIGO_DONE_STATUSES = ["EXECUTADA", "PROGRAMADO"];

function buildD5ListCookieValue(overrides: {
  idStatus?: string[];
  statusD5Sap?: "Concluído" | "Pendente" | "";
}) {
  return JSON.stringify({
    selectedItems: {
      idStatus: overrides.idStatus ?? [],
    },
    extraFilters: {
      dataCriacaoInicial: "",
      dataCriacaoFinal: "",
      dataConclusaoInicial: "",
      dataConclusaoFinal: "",
      statusD5Sap: overrides.statusD5Sap ?? "",
      notaD5: "",
    },
  });
}

function formatDays(value: number | null): string {
  if (value == null) return "—";
  const rounded = Math.round(value);
  return `${NUM(rounded)} dia${rounded === 1 ? "" : "s"}`;
}

/** Por padrão, maior é melhor (verde). Com `lowerIsBetter`, a lógica se inverte (ex.: Taxa de Retrabalho). */
function ringColor(pct: number, lowerIsBetter = false): string {
  const score = lowerIsBetter ? 100 - pct : pct;
  if (score >= 70) return "#53FF75";
  if (score >= 40) return "#facc15";
  return "#f87171";
}

function ExecutionRateRing({
  label,
  value,
  lowerIsBetter = false,
  size = 64,
  showLabel = true,
}: {
  label: string;
  value: number;
  lowerIsBetter?: boolean;
  /** Diâmetro do anel em px (default 64). */
  size?: number;
  /** Esconde o texto acima do anel (ex.: quando já há um `label` no card). */
  showLabel?: boolean;
}) {
  const pct = Math.max(value, 0);
  const visualPct = Math.min(pct, 100);
  const color = ringColor(pct, lowerIsBetter);

  const radius = 26;
  const stroke = 6;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (visualPct / 100) * circ;

  return (
    <div className="flex flex-col items-center gap-1 shrink-0">
      {showLabel && (
        <p
          className="text-[9px] uppercase tracking-wide text-white/60 font-semibold text-center leading-tight"
          style={{ maxWidth: size }}
        >
          {label}
        </p>
      )}
      <div className="relative" style={{ width: size, height: size }}>
        <svg className="w-full h-full" viewBox="0 0 64 64">
          <circle
            cx={32}
            cy={32}
            r={radius}
            fill="none"
            stroke="#ffffff0d"
            strokeWidth={stroke}
          />
          <circle
            cx={32}
            cy={32}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            transform="rotate(-90 32 32)"
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="font-black leading-none"
            style={{ color, fontSize: size * 0.28 }}
          >
            {pct.toFixed(0)}%
          </span>
        </div>
      </div>
    </div>
  );
}

function StatChip({
  label,
  value,
  color,
  onClick,
  format = NUM,
}: {
  label: string;
  value: number;
  color: string;
  onClick?: () => void;
  format?: (value: number) => string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`
        flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1.5 flex-1 min-w-0
        bg-white/5 border border-white/10 transition-all duration-150
        ${
          onClick
            ? "cursor-pointer hover:bg-white/10 hover:border-white/25 hover:scale-[1.04] active:scale-[0.98]"
            : "cursor-default"
        }
      `}
    >
      <span
        className="text-sm font-bold leading-none tabular-nums truncate max-w-full"
        style={{ color }}
      >
        {format(value)}
      </span>
      <span className="text-[9px] uppercase tracking-wide text-white/60 leading-none truncate">
        {label}
      </span>
    </button>
  );
}

/** Como StatChip, mas com uma seta que expande o detalhamento (ex.: Pendentes → Aguard. Prog. + Programado) dentro do próprio card. */
/** Como StatChip, mas com o detalhamento sempre visível abaixo (ex.: Pendentes → Aguard. Prog. + Programado). */
function StatChipWithDetails({
  label,
  value,
  color,
  onClick,
  format = NUM,
  details,
}: {
  label: string;
  value: number;
  color: string;
  onClick?: () => void;
  format?: (value: number) => string;
  details: { label: string; value: number }[];
}) {
  return (
    <div
      onClick={onClick}
      className={`
        flex flex-1 min-w-0 flex-col gap-0.5 rounded-lg px-2 py-1.5
        bg-white/5 border border-white/10 transition-all duration-150
        ${onClick ? "cursor-pointer hover:bg-white/10 hover:border-white/25" : ""}
      `}
    >
      <span
        className="text-sm font-bold leading-none tabular-nums truncate"
        style={{ color }}
      >
        {format(value)}
      </span>

      <span className="text-[9px] uppercase tracking-wide text-white/60 leading-none truncate">
        {label}
      </span>

      <div className="mt-1 flex flex-col gap-0.5 border-t border-white/10 pt-1">
        {details.map((item, index) => (
          <div key={index} className="flex items-center justify-between gap-2">
            <span className="text-[9px] text-white/50 truncate">
              {item.label}
            </span>
            <span className="text-[10px] font-medium tabular-nums text-white">
              {format(item.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function D5NotesKpiSection({
  data,
  filtersData,
}: {
  data: D5DashboardData;
  filtersData: FiltersInterface;
}) {
  const cookies = useMemo(() => new Cookies(), []);

  const sigoStatusIds = useMemo(
    () =>
      (filtersData.status ?? [])
        .filter((s) => SIGO_PENDING_STATUSES.includes(s.status))
        .map((s) => String(s.id)),
    [filtersData.status],
  );

  const sigoDoneStatusIds = useMemo(
    () =>
      (filtersData.status ?? [])
        .filter((s) => SIGO_DONE_STATUSES.includes(s.status))
        .map((s) => String(s.id)),
    [filtersData.status],
  );

  const executadaStatusIds = useMemo(
    () =>
      (filtersData.status ?? [])
        .filter((s) => s.status === "EXECUTADA")
        .map((s) => String(s.id)),
    [filtersData.status],
  );

  const metrics = useMemo(() => {
    const concluidoSap =
      data.bySapStatus.find((b) => b.label === "Concluído")?.count ?? 0;
    const pendenteSap =
      data.bySapStatus.find((b) => b.label === "Pendente")?.count ?? 0;

    const sigoConcluidas = data.byStatus
      .filter((b) => SIGO_DONE_STATUSES.includes(b.label))
      .reduce((sum, b) => sum + b.count, 0);

    const sigoTotal = sigoConcluidas + data.visaoSigoPendentes;
    const txExecSigo =
      sigoTotal > 0 ? Math.round((sigoConcluidas / sigoTotal) * 1000) / 10 : 0;

    const { notasAbertas, obrasExecutadas } = data.retrabalho;
    const taxaRetrabalho =
      obrasExecutadas > 0
        ? Math.round((notasAbertas / obrasExecutadas) * 1000) / 10
        : 0;

    return {
      concluidoSap,
      pendenteSap,
      visaoSigoPendentes: data.visaoSigoPendentes,
      sigoConcluidas,
      txExecSigo,
      notasAbertas,
      obrasExecutadas,
      taxaRetrabalho,
    };
  }, [data]);

  function goToD5List(overrides: {
    idStatus?: string[];
    statusD5Sap?: "Concluído" | "Pendente" | "";
  }) {
    cookies.set(D5_LIST_COOKIE, buildD5ListCookieValue(overrides), {
      path: "/",
      maxAge: 1200,
    });
    window.open("/notas-d5", "_blank", "noopener,noreferrer");
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 px-4 sm:px-5">
      <KpiCard
        label="Notas D5 - QTD"
        hoverFocus
        value={NUM(data.total)}
        gradient="bg-gradient-to-br from-[#182638] to-[#1c2f42]"
        accent="#60a5fa"
        heightClass="h-full"
        ringCard={
            <>
              <ExecutionRateRing
                label="Taxa de Execução"
                value={metrics.txExecSigo}
                size={84}
              />

              <div className="flex flex-col gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/50 font-semibold mb-1">
                    Visão SIGO
                  </p>
                  <div className="flex gap-1.5">
                    <StatChip
                      label="Concluídas"
                      value={metrics.sigoConcluidas}
                      color="#53FF75"
                      onClick={
                        sigoDoneStatusIds.length
                          ? () => goToD5List({ idStatus: sigoDoneStatusIds })
                          : undefined
                      }
                    />
                    <StatChip
                      label="Pendentes"
                      value={metrics.visaoSigoPendentes}
                      color="#facc15"
                      onClick={
                        sigoStatusIds.length
                          ? () =>
                              goToD5List({
                                idStatus: sigoStatusIds,
                                statusD5Sap: "Pendente",
                              })
                          : undefined
                      }
                    />
                  </div>
                </div>

                <div>
                  <p className="text-[10px] uppercase tracking-wider text-white/50 font-semibold mb-1">
                    Visão SAP
                  </p>
                  <div className="flex gap-1.5">
                    <StatChip
                      label="Concluídas"
                      value={metrics.concluidoSap}
                      color="#53FF75"
                      onClick={() => goToD5List({ statusD5Sap: "Concluído" })}
                    />
                    <StatChip
                      label="Pendentes"
                      value={metrics.pendenteSap}
                      color="#facc15"
                      onClick={() => goToD5List({ statusD5Sap: "Pendente" })}
                    />
                  </div>
                </div>
              </div>
            </>
          }
      />

      <KpiCard
        label="MO D5 - R$"
        hoverFocus
        value={FormatCurrencyWhole(data.totalMoRetida)}
        valueSizeClass="text-xl"
        gradient="bg-gradient-to-br from-[#182638] to-[#1c2f42]"
        accent="#53FF75"
        heightClass="min-h-full"
        ringCard={
          <div>
            <p className="text-[10px] uppercase tracking-wider text-white/50 font-semibold mb-1">
              Visão SIGO
            </p>
            <div className="flex flex-col gap-1.5">
              <StatChip
                label="MO Exec"
                value={data.moRetidaPorStatus.executada}
                color="#53FF75"
                format={FormatCurrencyWhole}
                onClick={
                  executadaStatusIds.length
                    ? () => goToD5List({ idStatus: executadaStatusIds })
                    : undefined
                }
              />
              <StatChipWithDetails
                label="Pendentes"
                value={data.moRetidaPorStatus.pendente}
                color="#facc15"
                format={FormatCurrencyWhole}
                onClick={
                  sigoStatusIds.length
                    ? () => goToD5List({ idStatus: sigoStatusIds })
                    : undefined
                }
                details={[
                  {
                    label: "Aguardando Programação",
                    value: data.moRetidaPorStatus.aguardandoProgramacao,
                  },
                  {
                    label: "Programado",
                    value: data.moRetidaPorStatus.programado,
                  },
                ]}
              />
            </div>
          </div>
        }
      />

      <KpiCard
        label="Taxa de Retrabalho"
        hoverFocus
        gradient="bg-gradient-to-br from-[#182638] to-[#1c2f42]"
        accent="#f59e0b"
        heightClass="h-full"
        contentAlign="items-center"
        ringCard={
          <ExecutionRateRing
            label="Taxa Retrabalho"
            value={metrics.taxaRetrabalho}
            lowerIsBetter
            size={84}
          />
        }
        sub={[
          { subLabel: "Notas Criadas:", subValue: NUM(metrics.notasAbertas) },
          {
            subLabel: "Obras Executadas:",
            subValue: NUM(metrics.obrasExecutadas),
          },
        ]}
      />

      <KpiCard
        label="SLA D5"
        hoverFocus
        gradient="bg-gradient-to-br from-[#182638] to-[#1c2f42]"
        accent="#f87171"
        heightClass="h-full"
        subEmphasis
        sub={[
          {
            subLabel: "TM Aberto:",
            subValue: formatDays(data.tempoMedio.tmAberto),
          },
          {
            subLabel: "TM Execução:",
            subValue: formatDays(data.tempoMedio.tmExecucao),
          },
        ]}
      />
    </div>
  );
}
