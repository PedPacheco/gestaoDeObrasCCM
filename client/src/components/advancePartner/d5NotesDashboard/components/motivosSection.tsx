import { ChartCard } from "@/components/dashboard/common/ChartCard";
import { NUM } from "@/utils/formatValue";
import { D5DashboardBucket } from "../types/d5NotesDashboard";

function MotivoCard({ label, count }: { label: string; count: number }) {
  return (
    <div
      title={label}
      className="
        flex flex-col gap-0.5 rounded-lg px-2 py-2 min-w-0
        bg-white/5 border border-white/10
        transition-all duration-150 hover:bg-white/10 hover:border-white/20
      "
    >
      <span className="text-base font-black leading-none text-white tabular-nums">
        {NUM(count)}
      </span>
      <span
        className="text-[11px] leading-tight truncate"
        style={{ color: "#53FF75" }}
      >
        {label}
      </span>
    </div>
  );
}

export function D5NotesMotivosSection({
  motivos,
}: {
  motivos: D5DashboardBucket[];
}) {
  if (!motivos.length) return null;

  return (
    <div className="px-4 sm:px-5">
      <ChartCard title="Motivos D5">
        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-10 gap-2">
          {motivos.map((motivo) => (
            <MotivoCard
              key={motivo.label}
              label={motivo.label}
              count={motivo.count}
            />
          ))}
        </div>
      </ChartCard>
    </div>
  );
}
