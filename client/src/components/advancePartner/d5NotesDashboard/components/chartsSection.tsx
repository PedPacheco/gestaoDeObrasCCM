"use client";

import { ChartCard } from "@/components/dashboard/common/ChartCard";
import { ChartTooltip } from "@/components/dashboard/common/ChartTooltip";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  D5DashboardPrazo,
  D5DashboardStatusSplitBucket,
  D5DashboardTrendPoint,
} from "../types/d5NotesDashboard";

const AXIS_TICK_X = { fill: "#94a3b8", fontSize: 12, fontWeight: 500 } as const;
const AXIS_TICK_Y = { fill: "#64748b", fontSize: 12 } as const;
const LEGEND_FORMATTER = (v: string) => (
  <span style={{ color: "#cbd5e1", fontSize: 12 }}>{v}</span>
);

const currencyTick = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(v);

const PRAZO_COLORS: Record<string, string> = {
  "No prazo": "#53FF75",
  Atenção: "#facc15",
  Crítico: "#fb923c",
  Atrasado: "#f87171",
};

function monthLabel(mes: string) {
  const [mm, yyyy] = mes.split("/");
  const names = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];
  return `${names[parseInt(mm, 10) - 1]}/${yyyy.slice(2)}`;
}

export function D5TrendChart({ trend }: { trend: D5DashboardTrendPoint[] }) {
  const trendData = trend.map((t) => ({
    mes: monthLabel(t.mes),
    Criadas: t.criadas,
    Concluídas: t.concluidas,
  }));

  return (
    <ChartCard title="Notas D5 — Criadas vs Concluídas (Mensal)">
      <div className="h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={trendData}
            margin={{ left: 8, right: 16, top: 8, bottom: 0 }}
            barGap={1}
          >
            <defs>
              <linearGradient id="gCriadas" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#1d4ed8" />
              </linearGradient>
              <linearGradient id="gConcluidas" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4ade80" />
                <stop offset="100%" stopColor="#16a34a" />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#ffffff0a"
              vertical={false}
            />
            <XAxis
              dataKey="mes"
              tick={AXIS_TICK_X}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={AXIS_TICK_Y}
              axisLine={false}
              tickLine={false}
              width={32}
            />
            <Tooltip content={<ChartTooltip metricConfig="number" />} />
            <Legend
              iconType="circle"
              iconSize={9}
              formatter={LEGEND_FORMATTER}
              wrapperStyle={{ paddingTop: 14 }}
            />
            <Bar
              dataKey="Criadas"
              fill="url(#gCriadas)"
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
            />
            <Line
              type="monotone"
              dataKey="Concluídas"
              stroke="#4ade80"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#4ade80", strokeWidth: 0 }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function D5PrazoChart({ prazo }: { prazo: D5DashboardPrazo }) {
  const prazoData = [
    { label: "No prazo", Quantidade: prazo.noPrazo },
    { label: "Atenção", Quantidade: prazo.atencao },
    { label: "Crítico", Quantidade: prazo.critico },
    { label: "Atrasado", Quantidade: prazo.atrasado },
  ];

  return (
    <ChartCard title="Notas Abertas por Prazo">
      <div className="h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={prazoData}
            margin={{ left: 8, right: 16, top: 8, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#ffffff0a"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK_X}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={AXIS_TICK_Y}
              axisLine={false}
              tickLine={false}
              width={32}
              allowDecimals={false}
            />
            <Tooltip content={<ChartTooltip metricConfig="number" />} />
            <Bar dataKey="Quantidade" radius={[4, 4, 0, 0]} maxBarSize={48}>
              {prazoData.map((entry) => (
                <Cell
                  key={entry.label}
                  fill={PRAZO_COLORS[entry.label] ?? "#60a5fa"}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function D5StatusSplitChart({
  title,
  data,
  currency = false,
}: {
  title: string;
  data: D5DashboardStatusSplitBucket[];
  currency?: boolean;
}) {
  const chartData = data.map((b) => ({
    label: b.label,
    Total: b.total,
    Concluídas: b.concluidas,
    Pendentes: b.pendentes,
  }));

  return (
    <ChartCard title={title}>
      <div className="h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ left: 8, right: 16, top: 8, bottom: 0 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#ffffff0a"
              vertical={false}
            />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK_X}
              axisLine={false}
              tickLine={false}
              interval={0}
              angle={-20}
              textAnchor="end"
              height={50}
            />
            <YAxis
              tick={AXIS_TICK_Y}
              axisLine={false}
              tickLine={false}
              width={currency ? 56 : 32}
              allowDecimals={currency}
              tickFormatter={currency ? currencyTick : undefined}
            />
            <Tooltip
              content={
                <ChartTooltip metricConfig={currency ? undefined : "number"} />
              }
            />
            <Legend formatter={LEGEND_FORMATTER} />
            <Bar
              dataKey="Total"
              fill="#38bdf8"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
            />
            <Bar
              dataKey="Concluídas"
              fill="#53FF75"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
            />
            <Bar
              dataKey="Pendentes"
              fill="#facc15"
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
