// ═══ Notas ══════════════════════════════════════════════════════════

import { DateRange } from '../../shared/shared.types';
import { WorkOrderNumbers } from '../../shared/workOrder.types';

export interface D5NoteFilter {
  regionIds?: number[];
  statusIds?: number[];
  municipalityIds?: number[];
  groupIds?: number[];
  typeIds?: number[];
  partnerIds?: number[];
  workIds?: number[];
  noteIds?: number[];
  sapStatus?: string;
  createdAt?: DateRange;
  completedAt?: DateRange;
}

export interface D5NoteTotals {
  total: number;
  totalMoRetida: number;
}

export interface D5NoteDashboardBucket {
  label: string;
  count: number;
}

/** "Notas por Regional"/"Notas por Parceira": total + concluídas (Executada) + pendentes (Aguardando Programação + Programado). */
export interface D5NoteDashboardStatusSplitBucket {
  label: string;
  total: number;
  concluidas: number;
  pendentes: number;
}

/** Datas cruas por nota, usadas para montar a tendência mensal e o prazo. */
export interface D5NoteDashboardDate {
  createdAt: Date;
  completedAt: Date | null;
}

export interface D5NoteDashboardData extends D5NoteTotals {
  /** Card "MO D5": MO planejada pendente (Aguardando Programação + Programado) vs. já executada. */
  moRetidaPorStatus: {
    pendente: number;
    aguardandoProgramacao: number;
    programado: number;
    executada: number;
  };
  /** Pendente no SAP + ainda em "Aguardando Programação"/"Programado" no SIGO. */
  visaoSigoPendentes: number;
  bySapStatus: D5NoteDashboardBucket[];
  byStatus: D5NoteDashboardBucket[];
  byPartner: D5NoteDashboardStatusSplitBucket[];
  byRegional: D5NoteDashboardStatusSplitBucket[];
  /** "Financeiro por Regional"/"Financeiro por Parceira": mesma ideia do byRegional/byPartner, mas somando mo_planejada em vez de contar notas. */
  financeiroPorRegional: D5NoteDashboardStatusSplitBucket[];
  financeiroPorParceira: D5NoteDashboardStatusSplitBucket[];
  notesDates: D5NoteDashboardDate[];
  /** IDs de motivo (motivo_d5) crus por nota, usados para montar o card "Motivos D5". */
  notesMotivos: number[][];
  /** Taxa de Retrabalho: notas D5 abertas vs. obras executadas no mesmo período. */
  retrabalho: {
    notasAbertas: number;
    obrasExecutadas: number;
  };
}

/** Dados da nota com as relações: usado na lista de notas e na lista de programações. */
export interface D5NoteSummary {
  id: number;
  installationSite: string | null; // local_instalacao
  createdAt: Date; // criado_em
  completedAt: Date | null; // conclusao_nota
  sapStatus: string; // status_sap
  plannedLabor: number; // mo_planejada (Decimal → number)
  noteNumber: string; // nota_d5
  work: WorkOrderNumbers | null; // obras
  municipality: string; // municipios.mun_minusculo
  region: string; // municipios.regionais.regional
  workType: string; // tipos.tipo_obra
  partner: string; // turmas.turma
  status: string; // status.status
  responsibleName: string | null; // novo_tabela_usuarios.nome
}

export interface D5NoteListItem extends D5NoteSummary {
  annualValidation: boolean | null; // validacao_anual
  reasonIds: number[]; // motivo_d5
}

export interface D5NoteDetail extends D5NoteListItem {
  partnerId: number; // id_parceira
  statusId: number; // id_status
  description: string | null; // descricao
  schedules: { planned: number; executed: number }[]; // programacoes_d5 ⚠ exec nullable?
}

/** ⚠ Completar com os campos do UpdateD5NoteDTO. */
export interface UpdateD5NoteData {
  partnerId?: number;
  statusId?: number;
  description?: string;
}
