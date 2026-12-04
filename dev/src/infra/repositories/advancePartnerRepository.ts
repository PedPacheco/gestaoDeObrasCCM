import { GetRestrictionsAdvancePartnerInput } from 'src/application/types';
import { IAdvancePartnerRepository } from 'src/domain/contracts/IAdvancePartnerRepository';
import {
  GetGripPartnerResponse,
  GetReaschedulingReasonsResponse,
  GetRestrictionsAdvancePartnerResponse,
  GetSparklinesByPartnerAderenciaResponse,
  GetSparklinesByPartnerEliminacaoResponse,
  GetWeeksByPartnerResponse,
} from 'src/domain/types';

import { Injectable } from '@nestjs/common';

import {
  avanca_parceiro_indicadores,
  avanca_parceiro_monitoramento,
  Prisma,
} from '../generated/prisma/client';
import { DbSchema } from '../prisma/dbSchema.provider';
import { PrismaService } from '../prisma/prisma.service';

import {
  CreateAdvancePartnerMonitoringDTO,
  IndicatorsDTO,
} from 'src/interface/dtos/advancePartnerDTO';

type IndicatorColumns = Omit<
  Prisma.avanca_parceiro_monitoramentoUncheckedCreateInput,
  'id' | 'id_parceira' | 'ano_referencia' | 'mes_referencia' | 'criado_em'
>;

@Injectable()
export class AdvancePartnerRepository implements IAdvancePartnerRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schema: DbSchema,
  ) {}

  private readonly excludedPartners = [1, 6, 10, 11, 14, 15, 16];

  // Referências de tabelas/views resolvidas pelo schema do ambiente
  private get programacoesView() {
    return this.schema.table('exportacao_programacoes_obras');
  }

  private get executionCapacity() {
    return this.schema.table('capacidade_execucao');
  }

  private get partners() {
    return this.schema.table('turmas');
  }

  private get regionais() {
    return this.schema.table('regionais');
  }

  /** Exclui as parceiras que não devem entrar nos indicadores */
  private excludedPartnersFilter(): Prisma.Sql {
    return Prisma.sql`parceira NOT IN (SELECT turma FROM ${this.partners} WHERE id IN (${Prisma.join(this.excludedPartners)}))`;
  }

  private applyCommonFilters(
    where: Prisma.Sql,
    filters: GetRestrictionsAdvancePartnerInput,
  ): Prisma.Sql {
    const { dataInicial, dataFinal, idRegional, idParceira, responsabilidade } =
      filters;

    if (dataInicial && dataFinal)
      where = Prisma.sql`${where} AND data_prog BETWEEN ${dataInicial} AND ${dataFinal}`;

    if (idRegional?.length)
      where = Prisma.sql`${where} AND regional IN (SELECT regional FROM ${this.regionais} WHERE id IN (${Prisma.join(idRegional)}))`;

    if (idParceira?.length)
      where = Prisma.sql`${where} AND parceira IN (SELECT turma FROM ${this.partners} WHERE id IN (${Prisma.join(idParceira)}))`;

    if (responsabilidade)
      where = Prisma.sql`${where} AND nome_do_responsavel_execucao = ${responsabilidade}`;

    return where;
  }

  async getRestrictionsAdvancePartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetRestrictionsAdvancePartnerResponse[]> {
    // Filtro base: exclui REPROVADO e REPROG. PREVISTA — validado contra BI em 05/05/2026
    const where = this.applyCommonFilters(
      Prisma.sql`WHERE
        (status_programacao IS NULL OR UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROG. PREVISTA'))
        AND ${this.excludedPartnersFilter()}`,
      filters,
    );

    // Conta linhas de programação (sem GROUP BY ovnota) para alinhar com resumo-mensal.
    // Regra por linha: sem restrição = restricao_programacao vazia/nula OU status resolvido/concluído.
    const query = Prisma.sql`
      SELECT
        TO_CHAR(data_prog, 'MM/YYYY') AS mes,
        MIN(data_prog) AS data_ref,
        COUNT(*) AS total,
        SUM(CASE
          WHEN restricao_programacao IS NULL OR TRIM(restricao_programacao) = ''
            OR UPPER(TRIM(status_restricao)) IN ('RESOLVIDO','RESOLVIDA','CONCLUIDO','CONCLUIDA','CONCLUÍDO','CONCLUÍDA')
          THEN 1 ELSE 0
        END) AS sem_restricao
      FROM ${this.programacoesView}
      ${where}
      GROUP BY TO_CHAR(data_prog, 'MM/YYYY')
      ORDER BY MIN(data_prog)
    `;

    return this.prisma.$queryRaw<GetRestrictionsAdvancePartnerResponse[]>(
      query,
    );
  }

  async getGripPartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetGripPartnerResponse[]> {
    const where = this.applyCommonFilters(
      Prisma.sql`WHERE
        UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROVADA')
        AND UPPER(TRIM(COALESCE(restricao_execucao, ''))) NOT IN ('REPROGRAMAÇÃO PREVISTA', 'REPROGRAMACAO PREVISTA', 'REPROG. PREVISTA')
        AND prog IS NOT NULL AND prog > 0
        AND ${this.excludedPartnersFilter()}`,
      filters,
    );

    const query = Prisma.sql`
      SELECT
        semana,
        COUNT(*) AS total,
        SUM(CASE WHEN cat = 'executada'         THEN 1 ELSE 0 END) AS executada,
        SUM(CASE WHEN cat = 'executada_parcial' THEN 1 ELSE 0 END) AS executada_parcial,
        SUM(CASE WHEN cat = 'nao_executada'     THEN 1 ELSE 0 END) AS nao_executada,
        SUM(CASE WHEN cat = 'nao_informada'     THEN 1 ELSE 0 END) AS nao_informada
      FROM (
        SELECT
          TO_CHAR((data_prog - EXTRACT(DOW FROM data_prog)::integer), 'DD/MM/YYYY') AS semana,
          data_prog AS data_ref,
          CASE
            WHEN exec IS NULL  THEN 'nao_informada'
            WHEN exec = 0      THEN 'nao_executada'
            WHEN exec < prog   THEN 'executada_parcial'
            ELSE                    'executada'
          END AS cat
        FROM ${this.programacoesView}
        ${where}
      ) sub
      GROUP BY semana
      ORDER BY MIN(data_ref)
    `;

    return this.prisma.$queryRaw<GetGripPartnerResponse[]>(query);
  }

  async getReaschedulingReasons(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetReaschedulingReasonsResponse[]> {
    // Motivos = restricao_execucao (razão pela qual a obra não foi executada).
    // Exclui REPROVADO, REPROG. PREVISTA e valores nulos/vazios.
    const where = this.applyCommonFilters(
      Prisma.sql`WHERE
        (status_programacao IS NULL OR UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROG. PREVISTA'))
        AND restricao_execucao IS NOT NULL
        AND TRIM(restricao_execucao) != ''
        AND UPPER(TRIM(restricao_execucao)) NOT IN ('REPROG. PREVISTA', 'REPROGRAMAÇÃO PREVISTA', 'REPROGRAMACAO PREVISTA')
        AND ${this.excludedPartnersFilter()}`,
      filters,
    );

    const query = Prisma.sql`
      SELECT ovnota, restricao_execucao AS motivo, observacao_execucao, data_prog, id_obra,
      nome_do_responsavel_execucao AS responsavel, mo_planejada * (GREATEST(prog - COALESCE(exec, 0), 0)::numeric / 100) AS mo_nao_executada
      FROM ${this.programacoesView}
      ${where}
      ORDER BY ovnota
    `;

    return this.prisma.$queryRaw<GetReaschedulingReasonsResponse[]>(query);
  }

  async getSparklinesByPartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<{
    aderencia: GetSparklinesByPartnerAderenciaResponse[];
    eliminacao: GetSparklinesByPartnerEliminacaoResponse[];
  }> {
    // Motivos = restricao_execucao (razão pela qual a obra não foi executada).
    // Exclui REPROVADO, REPROG. PREVISTA e valores nulos/vazios.
    const where = this.applyCommonFilters(
      Prisma.sql`WHERE
      UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROVADA')
      AND UPPER(TRIM(COALESCE(restricao_execucao, ''))) NOT IN ('REPROGRAMAÇÃO PREVISTA', 'REPROGRAMACAO PREVISTA', 'REPROG. PREVISTA')
      AND ${this.excludedPartnersFilter()}`,
      filters,
    );

    // ── Aderência: agrupado por parceira + domingo da semana (Dom-Sáb = WEEKNUM padrão DAX) ──
    const adQuery = Prisma.sql`
      SELECT
        parceira,
        TO_CHAR((data_prog - EXTRACT(DOW FROM data_prog)::integer), 'DD/MM/YYYY') AS semana,
        COUNT(*) AS total,
        SUM(CASE
          WHEN exec IS NULL  THEN 0
          WHEN exec = 0      THEN 0
          WHEN exec < prog   THEN 0
          ELSE 1
        END) AS executada
      FROM ${this.programacoesView}
      ${where}
      GROUP BY parceira, (data_prog - EXTRACT(DOW FROM data_prog)::integer)
      ORDER BY parceira
    `;

    // ── Eliminação: por semana (Dom-Sáb = WEEKNUM padrão DAX) e parceira, dedup por ovnota ──
    const elQuery = Prisma.sql`
      SELECT
        parceira,
        semana,
        COUNT(*) AS total,
        SUM(CASE WHEN has_restricao = 0 THEN 1 ELSE 0 END) AS sem_restricao
      FROM (
        SELECT
          parceira,
          TO_CHAR((data_prog - EXTRACT(DOW FROM data_prog)::integer), 'DD/MM/YYYY') AS semana,
          ovnota,
          MAX(CASE
            WHEN restricao_programacao IS NOT NULL
              AND TRIM(restricao_programacao) != ''
              AND (status_restricao IS NULL
                   OR UPPER(TRIM(status_restricao)) NOT IN ('RESOLVIDO','RESOLVIDA','CONCLUIDO','CONCLUIDA','CONCLUÍDO','CONCLUÍDA'))
            THEN 1 ELSE 0
          END) AS has_restricao
        FROM ${this.programacoesView}
        ${where}
        GROUP BY parceira, (data_prog - EXTRACT(DOW FROM data_prog)::integer), ovnota
      ) sub
      GROUP BY parceira, semana
      ORDER BY parceira
    `;

    const [aderencia, eliminacao] = await Promise.all([
      this.prisma.$queryRaw<GetSparklinesByPartnerAderenciaResponse[]>(adQuery),
      this.prisma.$queryRaw<GetSparklinesByPartnerEliminacaoResponse[]>(
        elQuery,
      ),
    ]);

    return { aderencia, eliminacao };
  }

  async getWeeksByPartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetWeeksByPartnerResponse[]> {
    // Início da semana atual (domingo). As semanas anteriores não entram na contagem.
    const inicioSemanaAtual = Prisma.sql`(CURRENT_DATE - EXTRACT(DOW FROM CURRENT_DATE)::integer)::date`;

    // Exclui programações reprovadas e com reprogramação prevista, além das parceiras excluídas.
    const where = this.applyCommonFilters(
      Prisma.sql`WHERE data_prog >= ${inicioSemanaAtual}
        AND (status_programacao IS NULL OR UPPER(TRIM(status_programacao)) NOT IN ('REPROVADO', 'REPROG. PREVISTA'))
        AND ${this.excludedPartnersFilter()}`,
      { ...filters, dataFinal: undefined, dataInicial: undefined },
    );

    const query = Prisma.sql`
      WITH semana_equipes AS (
        -- Equipas alocadas por parceira e semana (domingo a sábado)
        SELECT
          parceira,
          (data_prog - EXTRACT(DOW FROM data_prog)::integer)::date AS semana_inicio,
          SUM(
            COALESCE(equipe_linha_morta, 0) +
            COALESCE(equipe_linha_viva, 0) +
            COALESCE(equipe_regularizacao, 0)
          ) AS equipes_alocadas
        FROM ${this.programacoesView}
        ${where}
        GROUP BY 1, 2
      ),
      cap_mes AS (
        -- Capacidade semanal por parceira, ANO e mês (colunas jan..dez passam a linhas)
        SELECT
          t.turma AS parceira,
          ce.ano,
          v.mes,
          SUM(COALESCE(v.cap, 0)) * 5 AS cap
        FROM ${this.executionCapacity} AS ce
        JOIN ${this.partners} t ON t.id = ce.id_turma
        CROSS JOIN LATERAL (VALUES
          (1, ce.jan), (2, ce.fev), (3, ce.mar), (4, ce.abr),
          (5, ce.mai), (6, ce.jun), (7, ce.jul), (8, ce.ago),
          (9, ce.set), (10, ce."out"), (11, ce.nov), (12, ce.dez)
        ) AS v(mes, cap)
        WHERE ce.ano >= TO_CHAR(CURRENT_DATE, 'YYYY')
        GROUP BY t.turma, ce.ano, v.mes
      ),
      semana_com_cap AS (
        -- Cada semana usa a capacidade do seu próprio ano e mês
        SELECT
          s.parceira,
          s.semana_inicio,
          s.equipes_alocadas,
          COALESCE(c.cap, 0) AS equipes_disponiveis
        FROM semana_equipes s
        LEFT JOIN cap_mes c
          ON  c.parceira = s.parceira
          AND c.ano      = TO_CHAR(s.semana_inicio, 'YYYY')
          AND c.mes      = EXTRACT(MONTH FROM s.semana_inicio)::integer
      )
      SELECT
        parceira,
        (COUNT(*) FILTER (
          WHERE equipes_disponiveis > 0
            AND equipes_alocadas::float / equipes_disponiveis >= 0.7
        ) + 1)::int AS semanas
      FROM semana_com_cap
      GROUP BY parceira
      ORDER BY parceira
    `;

    return this.prisma.$queryRaw<GetWeeksByPartnerResponse[]>(query);
  }

  async getIndicatorsAdvancePartner(): Promise<avanca_parceiro_indicadores> {
    return await this.prisma.avanca_parceiro_indicadores.findFirst({
      orderBy: { id: 'desc' },
    });
  }

  async getLatestMonitoringAdvancePartner(
    params: IndicatorsDTO,
  ): Promise<avanca_parceiro_monitoramento[]> {
    return this.prisma.avanca_parceiro_monitoramento.findMany({
      where: {
        criado_em: { gte: params.dataInicial, lte: params.dataFinal },
        ...(params.idParceira?.length > 0
          ? {
              id_parceira: {
                in: params.idParceira,
              },
            }
          : {}),
      },
    });
  }

  async upsertIndicators(
    data: CreateAdvancePartnerMonitoringDTO,
  ): Promise<void> {
    const columns = this.toInidcatorColumns(data);

    await this.prisma.avanca_parceiro_monitoramento.upsert({
      where: {
        uk_parceira_periodo: {
          id_parceira: data.idParceira,
          ano_referencia: data.anoReferencia,
          mes_referencia: data.mesReferencia,
        },
      },
      update: columns,
      create: {
        id_parceira: data.idParceira,
        ano_referencia: data.anoReferencia,
        mes_referencia: data.mesReferencia,
        ...columns,
      },
    });
  }

  private toInidcatorColumns(
    data: CreateAdvancePartnerMonitoringDTO,
  ): IndicatorColumns {
    return {
      proc_num_semanas_prog: data.procNumSemanasProg,
      proc_aderencia_elim_restr: data.procAderenciaElimRestr,
      proc_aderencia_prog: data.procAderenciaProg,
      prazo_aderencia_exec: data.prazoAderenciaExec,
      prazo_multas: data.prazoMultas,
      prazo_backlog_vencidas: data.prazoBacklogVencidas,
      retr_tempo_resol_d5: data.retrTempoResolD5,
      retr_backlog_d5_qtd: data.retrBacklogD5Qtd,
      retr_backlog_d5_valor: data.retrBacklogD5Valor,
      retr_taxa: data.retrTaxa,
      wpa_ociosidade: data.wpaOciosidade,
      wpa_tms_saida_base: data.wpaTmsSaidaBase,
      wpa_ocupacao: data.wpaOcupacao,
      wpa_aderencia_disp: data.wpaAderenciaDisp,
      cli_entrada_reclamacoes: data.cliEntradaReclamacoes,
      cli_reclamacoes_fora_prazo: data.cliReclamacoesForaPrazo,
      cli_procedencia_reclamacoes: data.cliProcedenciaReclamacoes,
      proc_reflexao: data.procReflexao,
      prazo_reflexao: data.prazoReflexao,
      retr_reflexao: data.retrReflexao,
      wpa_reflexao: data.wpaReflexao,
      cli_reflexao: data.cliReflexao,
    };
  }
}
