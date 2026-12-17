import type { GetRestrictionsAdvancePartnerInput } from 'src/application/types';
import type {
  AdvancePartnerMonitoring,
  GetGripPartnerResponse,
  GetReaschedulingReasonsResponse,
  GetRestrictionsAdvancePartnerResponse,
  GetSparklinesByPartnerAderenciaResponse,
  GetSparklinesByPartnerEliminacaoResponse,
  GetWeeksByPartnerResponse,
  MonitoringFilter,
} from 'src/domain/types';
import { Prisma } from 'src/infra/generated/prisma/client';
import type { DbSchema } from 'src/infra/prisma/dbSchema.provider';

import type { CreateAdvancePartnerMonitoringDTO } from 'src/interface/dtos/advancePartnerDTO';
import { avanca_parceiro_monitoramento } from '../generated/prisma/browser';
import {
  GripRow,
  ReschedulingReasonRow,
  RestrictionsRow,
  SparklineAderenciaRow,
  SparklineEliminacaoRow,
  WeeksByPartnerRow,
} from '../types/repositories/advancePartner.types';

type TableRef = ReturnType<DbSchema['table']>;

export type AdvancePartnerFilterTables = {
  partners: TableRef;
  regionais: TableRef;
};

type IndicatorColumns = Omit<
  Prisma.avanca_parceiro_monitoramentoUncheckedCreateInput,
  'id' | 'id_parceira' | 'ano_referencia' | 'mes_referencia' | 'criado_em'
>;

const toDecimalNumber = (v: Prisma.Decimal): number => v.toNumber();

/** Parceiras que não entram nos indicadores (ids da tabela turmas). */
export const EXCLUDED_PARTNER_IDS = [1, 6, 10, 11, 14, 15, 16, 17];

// ─── Filtro → SQL (antigos excludedPartnersFilter / applyCommonFilters) ─

export const toExcludedPartnersSql = ({
  partners,
}: Pick<AdvancePartnerFilterTables, 'partners'>): Prisma.Sql =>
  Prisma.sql`parceira NOT IN (SELECT turma FROM ${partners} WHERE id IN (${Prisma.join(EXCLUDED_PARTNER_IDS)}))`;

export const toCommonFiltersSql = (
  base: Prisma.Sql,
  filters: GetRestrictionsAdvancePartnerInput,
  { partners, regionais }: AdvancePartnerFilterTables,
): Prisma.Sql => {
  const { dataInicial, dataFinal, idRegional, idParceira, responsabilidade } =
    filters;

  let where = base;

  if (dataInicial && dataFinal)
    where = Prisma.sql`${where} AND data_prog BETWEEN ${dataInicial} AND ${dataFinal}`;

  if (idRegional?.length)
    where = Prisma.sql`${where} AND regional IN (SELECT regional FROM ${regionais} WHERE id IN (${Prisma.join(idRegional)}))`;

  if (idParceira?.length)
    where = Prisma.sql`${where} AND parceira IN (SELECT turma FROM ${partners} WHERE id IN (${Prisma.join(idParceira)}))`;

  if (responsabilidade)
    where = Prisma.sql`${where} AND nome_do_responsavel_execucao = ${responsabilidade}`;

  return where;
};

// ─── Filtro → where do Prisma (monitoramento) ──────────────────────

export const toMonitoringWhere = (
  f: MonitoringFilter,
): Prisma.avanca_parceiro_monitoramentoWhereInput => ({
  AND: [
    ...(f.start
      ? [
          {
            OR: [
              { ano_referencia: { gt: f.start.ano } },
              {
                ano_referencia: f.start.ano,
                mes_referencia: { gte: f.start.mes },
              },
            ],
          },
        ]
      : []),
    ...(f.end
      ? [
          {
            OR: [
              { ano_referencia: { lt: f.end.ano } },
              {
                ano_referencia: f.end.ano,
                mes_referencia: { lte: f.end.mes },
              },
            ],
          },
        ]
      : []),
    ...(f.partnerId?.length ? [{ id_parceira: { in: f.partnerId } }] : []),
  ],
});

export const monitoringOrderBy: Prisma.avanca_parceiro_monitoramentoOrderByWithRelationInput[] =
  [{ ano_referencia: 'asc' }, { mes_referencia: 'asc' }];

// ─── Rows (raw) → domínio ──────────────────────────────────────────
// COUNT/SUM chegam como bigint/Decimal no $queryRaw; normalizamos para number.

const toCount = (v: number | bigint | Prisma.Decimal | null): number =>
  v === null ? 0 : Number(v);

export const toRestrictionsResponse = (
  r: RestrictionsRow,
): GetRestrictionsAdvancePartnerResponse => ({
  mes: r.mes,
  data_ref: r.data_ref,
  total: toCount(r.total),
  sem_restricao: toCount(r.sem_restricao),
});

export const toGripResponse = (r: GripRow): GetGripPartnerResponse => ({
  semana: r.semana,
  total: toCount(r.total),
  executada: toCount(r.executada),
  executada_parcial: toCount(r.executada_parcial),
  nao_executada: toCount(r.nao_executada),
  nao_informada: toCount(r.nao_informada),
});

export const toReschedulingReasonResponse = (
  r: ReschedulingReasonRow,
): GetReaschedulingReasonsResponse => ({
  ovnota: r.ovnota,
  motivo: r.motivo,
  observacao_execucao: r.observacao_execucao,
  data_prog: r.data_prog,
  id_obra: r.id_obra,
  responsavel: r.responsavel,
  mo_nao_executada: toCount(r.mo_nao_executada),
});

export const toSparklineAderencia = (
  r: SparklineAderenciaRow,
): GetSparklinesByPartnerAderenciaResponse => ({
  parceira: r.parceira,
  semana: r.semana,
  total: toCount(r.total),
  executada: toCount(r.executada),
});

export const toSparklineEliminacao = (
  r: SparklineEliminacaoRow,
): GetSparklinesByPartnerEliminacaoResponse => ({
  parceira: r.parceira,
  semana: r.semana,
  total: toCount(r.total),
  sem_restricao: toCount(r.sem_restricao),
});

export const toWeeksByPartnerResponse = (
  r: WeeksByPartnerRow,
): GetWeeksByPartnerResponse => ({
  parceira: r.parceira,
  semanas: toCount(r.semanas),
});

// ─── Domínio → Prisma (monitoramento) ──────────────────────────────

export const toIndicatorColumns = (
  d: CreateAdvancePartnerMonitoringDTO,
): IndicatorColumns => ({
  proc_num_semanas_prog: d.procNumSemanasProg,
  proc_aderencia_elim_restr: d.procAderenciaElimRestr,
  proc_aderencia_prog: d.procAderenciaProg,
  prazo_aderencia_exec: d.prazoAderenciaExec,
  prazo_multas: d.prazoMultas,
  prazo_backlog_vencidas: d.prazoBacklogVencidas,
  retr_tempo_resol_d5: d.retrTempoResolD5,
  retr_backlog_d5_qtd: d.retrBacklogD5Qtd,
  retr_backlog_d5_valor: d.retrBacklogD5Valor,
  retr_taxa: d.retrTaxa,
  wpa_ociosidade: d.wpaOciosidade,
  wpa_tms_saida_base: d.wpaTmsSaidaBase,
  wpa_ocupacao: d.wpaOcupacao,
  wpa_aderencia_disp: d.wpaAderenciaDisp,
  cli_entrada_reclamacoes: d.cliEntradaReclamacoes,
  cli_reclamacoes_fora_prazo: d.cliReclamacoesForaPrazo,
  cli_procedencia_reclamacoes: d.cliProcedenciaReclamacoes,
  proc_reflexao: d.procReflexao,
  prazo_reflexao: d.prazoReflexao,
  retr_reflexao: d.retrReflexao,
  wpa_reflexao: d.wpaReflexao,
  cli_reflexao: d.cliReflexao,
});

export const toMonitoringUpsertArgs = (
  d: CreateAdvancePartnerMonitoringDTO,
): Prisma.avanca_parceiro_monitoramentoUpsertArgs => {
  const columns = toIndicatorColumns(d);
  const key = {
    id_parceira: d.idParceira,
    ano_referencia: d.anoReferencia,
    mes_referencia: d.mesReferencia,
  };

  return {
    where: { uk_parceira_periodo: key },
    update: columns,
    create: { ...key, ...columns },
  };
};

export const toAdvancePartnerMonitoring = (
  r: avanca_parceiro_monitoramento,
): AdvancePartnerMonitoring => ({
  id: r.id,
  partnerId: r.id_parceira,
  referenceYear: r.ano_referencia,
  referenceMonth: r.mes_referencia,

  processScheduledWeeks: toDecimalNumber(r.proc_num_semanas_prog),
  processScheduleAdherence: toDecimalNumber(r.proc_aderencia_prog),
  processConstraintRemovalAdherence: toDecimalNumber(
    r.proc_aderencia_elim_restr,
  ),
  processReflection: r.proc_reflexao,

  deadlineExecutionAdherence: toDecimalNumber(r.prazo_aderencia_exec),
  deadlineFines: toDecimalNumber(r.prazo_multas),
  deadlineOverdueBacklog: r.prazo_backlog_vencidas,
  deadlineReflection: r.prazo_reflexao,

  reworkD5ResolutionTime: r.retr_tempo_resol_d5,
  reworkD5BacklogQuantity: r.retr_backlog_d5_qtd,
  reworkD5BacklogValue: toDecimalNumber(r.retr_backlog_d5_valor),
  reworkRate: toDecimalNumber(r.retr_taxa),
  reworkReflection: r.retr_reflexao,

  wpaIdleTime: r.wpa_ociosidade,
  wpaBaseDepartureTime: r.wpa_tms_saida_base,
  wpaOccupancy: toDecimalNumber(r.wpa_ocupacao),
  wpaAvailabilityAdherence: toDecimalNumber(r.wpa_aderencia_disp),
  wpaReflection: r.wpa_reflexao,

  customerComplaintsReceived: r.cli_entrada_reclamacoes,
  customerOverdueComplaints: toDecimalNumber(r.cli_reclamacoes_fora_prazo),
  customerComplaintsValidity: toDecimalNumber(r.cli_procedencia_reclamacoes),
  customerReflection: r.cli_reflexao,

  createdAt: r.criado_em,
});
