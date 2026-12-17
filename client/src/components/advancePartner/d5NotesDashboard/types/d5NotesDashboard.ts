export interface D5DashboardBucket {
  label: string;
  count: number;
}

/** "Notas por Regional"/"Notas por Parceira": total + concluídas (Executada) + pendentes (Aguardando Programação + Programado). */
export interface D5DashboardStatusSplitBucket {
  label: string;
  total: number;
  concluidas: number;
  pendentes: number;
}

export interface D5DashboardTrendPoint {
  mes: string; // "MM/YYYY"
  criadas: number;
  concluidas: number;
}

export interface D5DashboardPrazo {
  noPrazo: number;
  atencao: number;
  critico: number;
  atrasado: number;
  concluidas: number;
}

export interface D5DashboardRetrabalho {
  notasAbertas: number;
  obrasExecutadas: number;
}

/** Médias do card "SLA D5": TM-Aberto (notas ainda abertas) e TM-Execução (notas concluídas). */
export interface D5DashboardTempoMedio {
  tmAberto: number | null;
  tmExecucao: number | null;
}

/** Card "MO D5": MO planejada pendente (Aguardando Programação + Programado) vs. já executada. */
export interface D5DashboardMoRetidaPorStatus {
  pendente: number;
  aguardandoProgramacao: number;
  programado: number;
  executada: number;
}

export interface D5DashboardData {
  total: number;
  totalMoRetida: number;
  moRetidaPorStatus: D5DashboardMoRetidaPorStatus;
  visaoSigoPendentes: number;
  bySapStatus: D5DashboardBucket[];
  byStatus: D5DashboardBucket[];
  byPartner: D5DashboardStatusSplitBucket[];
  byRegional: D5DashboardStatusSplitBucket[];
  /** "Financeiro por Regional"/"Financeiro por Parceira": mesma ideia do byRegional/byPartner, mas somando mo_planejada em vez de contar notas. */
  financeiroPorRegional: D5DashboardStatusSplitBucket[];
  financeiroPorParceira: D5DashboardStatusSplitBucket[];
  trend: D5DashboardTrendPoint[];
  prazo: D5DashboardPrazo;
  tempoMedio: D5DashboardTempoMedio;
  /** Card "Motivos D5": contagem por motivo, separando também por "/" (ex.: "Estrutura/Poste" → "Estrutura" + "Poste"). */
  motivosD5: D5DashboardBucket[];
  retrabalho: D5DashboardRetrabalho;
}

export const EMPTY_D5_DASHBOARD: D5DashboardData = {
  total: 0,
  totalMoRetida: 0,
  moRetidaPorStatus: {
    pendente: 0,
    aguardandoProgramacao: 0,
    programado: 0,
    executada: 0,
  },
  visaoSigoPendentes: 0,
  bySapStatus: [],
  byStatus: [],
  byPartner: [],
  byRegional: [],
  financeiroPorRegional: [],
  financeiroPorParceira: [],
  trend: [],
  prazo: { noPrazo: 0, atencao: 0, critico: 0, atrasado: 0, concluidas: 0 },
  tempoMedio: { tmAberto: null, tmExecucao: null },
  motivosD5: [],
  retrabalho: { notasAbertas: 0, obrasExecutadas: 0 },
};

export type D5SapFilter = "" | "Concluído" | "Pendente";

export type D5DashboardResult =
  | { ok: true; data: D5DashboardData }
  | { ok: false; error: string };
