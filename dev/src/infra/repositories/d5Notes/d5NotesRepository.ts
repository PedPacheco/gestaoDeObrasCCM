import { Injectable } from '@nestjs/common';
import type { ID5NotesRepository } from 'src/domain/contracts/d5Notes/ID5notesRepository';
import { NotFoundError, ValidationError } from 'src/domain/errors/domain.error';
import type {
  D5NoteDashboardData,
  D5NoteDetail,
  D5NoteFilter,
  D5NoteListItem,
  D5NoteTotals,
  Pagination,
  UpdateD5NoteData,
} from 'src/domain/types';
import { Prisma } from 'src/infra/generated/prisma/client';
import { PrismaService } from 'src/infra/prisma/prisma.service'; // ajuste ao caminho atual
import {
  toD5NoteDetail,
  toD5NoteListItem,
  toD5NoteUpdateInput,
  toD5NoteWhere,
} from '../../mappers/d5Notes/d5Notes.mapper';
import {
  D5_NOTE_BY_ID_SELECT,
  D5_NOTE_LIST_SELECT,
} from '../../types/repositories/d5Notes/d5Notes.types';

/** Combinação "pendente no SAP mas ainda sem execução no SIGO", usada no card de resumo do dashboard. */
const SIGO_PENDING_STATUSES = ['AGUARDANDO PROGRAMAÇÃO', 'PROGRAMADO'];

/** Mês calendário atual (usado como período padrão da Taxa de Retrabalho quando não há filtro de Criação). */
function currentMonthRange(): { from: Date; toExclusive: Date } {
  const now = new Date();
  return {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    toExclusive: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
}

@Injectable()
export class D5NotesRepository implements ID5NotesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async get(
    filter: D5NoteFilter,
    pagination?: Pagination,
  ): Promise<D5NoteListItem[]> {
    const rows = await this.prisma.notas_d5.findMany({
      where: toD5NoteWhere(filter),
      select: D5_NOTE_LIST_SELECT,
      orderBy: { criado_em: 'desc' }, // ⚠ copie o orderBy atual
      ...pagination,
    });
    return rows.map(toD5NoteListItem);
  }

  /** ⚠ Confirme com o corpo atual: total de notas e soma da mo_planejada. */
  async getTotals(filter: D5NoteFilter): Promise<D5NoteTotals> {
    const where = toD5NoteWhere(filter);
    const [total, sum] = await Promise.all([
      this.prisma.notas_d5.count({ where }),
      this.prisma.notas_d5.aggregate({ where, _sum: { mo_planejada: true } }),
    ]);
    return {
      total,
      totalMoRetida: Number(sum._sum.mo_planejada ?? 0),
    };
  }

  /** Agregados para o dashboard: contagens por dimensão + datas cruas p/ tendência e prazo. */
  async getDashboard(filter: D5NoteFilter): Promise<D5NoteDashboardData> {
    const where = toD5NoteWhere(filter);

    // Taxa de Retrabalho: segue o filtro de Criação já aplicado; sem filtro,
    // usa o mês calendário atual como período padrão.
    const retrabalhoPeriod = filter.createdAt ?? currentMonthRange();

    const [
      total,
      moSum,
      sapGroups,
      statusGroups,
      partnerGroups,
      municipioGroups,
      notes,
      statusNames,
      partnerNames,
      municipios,
      visaoSigoPendentes,
      notasAbertas,
      executadaStatus,
    ] = await Promise.all([
      this.prisma.notas_d5.count({ where }),
      this.prisma.notas_d5.aggregate({ where, _sum: { mo_planejada: true } }),
      this.prisma.notas_d5.groupBy({
        by: ['status_sap'],
        where,
        _count: true,
      }),
      this.prisma.notas_d5.groupBy({
        by: ['id_status'],
        where,
        _count: true,
        _sum: { mo_planejada: true },
      }),
      this.prisma.notas_d5.groupBy({
        by: ['id_parceira', 'id_status'],
        where,
        _count: true,
        _sum: { mo_planejada: true },
      }),
      this.prisma.notas_d5.groupBy({
        by: ['id_municipio', 'id_status'],
        where,
        _count: true,
        _sum: { mo_planejada: true },
      }),
      this.prisma.notas_d5.findMany({
        where,
        select: { criado_em: true, conclusao_nota: true, motivo_d5: true },
      }),
      this.prisma.status.findMany({ select: { id: true, status: true } }),
      this.prisma.turmas.findMany({ select: { id: true, turma: true } }),
      this.prisma.municipios.findMany({
        select: { id: true, regionais: { select: { regional: true } } },
      }),
      // "Visão SIGO": pendente no SAP e ainda não executada no SIGO — respeita
      // os demais filtros, mas ignora idStatus/statusD5Sap vindos do filtro,
      // já que essas duas dimensões são fixas para esta métrica.
      this.prisma.notas_d5.count({
        where: {
          ...toD5NoteWhere({ ...filter, statusIds: undefined, sapStatus: undefined }),
          status_sap: 'Pendente',
          status: { status: { in: SIGO_PENDING_STATUSES } },
        },
      }),
      // Notas D5 abertas no período da Taxa de Retrabalho — ignora Status e
      // Status D5 (SAP) (resolução da nota), só olha para quando foi criada.
      this.prisma.notas_d5.count({
        where: toD5NoteWhere({
          ...filter,
          statusIds: undefined,
          sapStatus: undefined,
          completedAt: undefined,
          createdAt: retrabalhoPeriod,
        }),
      }),
      this.prisma.status.findFirst({
        where: { status: 'EXECUTADA' },
        select: { id: true },
      }),
    ]);

    // Obras executadas no mesmo período, nas mesmas dimensões de escopo
    // (regional/parceira/tipo/município/grupo) — dimensão "obras", não "notas".
    const obrasExecutadas = executadaStatus
      ? await this.prisma.obras.count({
          where: {
            id_status: executadaStatus.id,
            data_conclusao: {
              gte: retrabalhoPeriod.from,
              lt: retrabalhoPeriod.toExclusive,
            },
            ...(filter.regionIds?.length && {
              municipios: { id_regional: { in: filter.regionIds } },
            }),
            ...(filter.municipalityIds?.length && {
              id_gpm: { in: filter.municipalityIds },
            }),
            ...(filter.groupIds?.length && {
              tipos: { id_grupo: { in: filter.groupIds } },
            }),
            ...(filter.typeIds?.length && { id_tipo: { in: filter.typeIds } }),
            ...(filter.partnerIds?.length && {
              id_turma: { in: filter.partnerIds },
            }),
          },
        })
      : 0;

    const statusNameById = new Map(statusNames.map((s) => [s.id, s.status]));
    const partnerNameById = new Map(partnerNames.map((p) => [p.id, p.turma]));
    const regionByMunicipioId = new Map(
      municipios.map((m) => [m.id, m.regionais?.regional ?? 'Sem regional']),
    );

    // "Notas por Regional": total + concluídas (Executada) + pendentes (Aguardando Programação + Programado).
    const byRegionalMap = new Map<
      string,
      { total: number; concluidas: number; pendentes: number }
    >();
    for (const g of municipioGroups) {
      const label = regionByMunicipioId.get(g.id_municipio) ?? 'Sem regional';
      const statusLabel = statusNameById.get(g.id_status) ?? '';
      const entry = byRegionalMap.get(label) ?? {
        total: 0,
        concluidas: 0,
        pendentes: 0,
      };
      entry.total += g._count;
      if (statusLabel === 'EXECUTADA') entry.concluidas += g._count;
      else if (SIGO_PENDING_STATUSES.includes(statusLabel))
        entry.pendentes += g._count;
      byRegionalMap.set(label, entry);
    }

    // "Notas por Parceira": total + concluídas (Executada) + pendentes (Aguardando Programação + Programado).
    const byPartnerMap = new Map<
      string,
      { total: number; concluidas: number; pendentes: number }
    >();
    for (const g of partnerGroups) {
      const label =
        partnerNameById.get(g.id_parceira) ?? `Parceira ${g.id_parceira}`;
      const statusLabel = statusNameById.get(g.id_status) ?? '';
      const entry = byPartnerMap.get(label) ?? {
        total: 0,
        concluidas: 0,
        pendentes: 0,
      };
      entry.total += g._count;
      if (statusLabel === 'EXECUTADA') entry.concluidas += g._count;
      else if (SIGO_PENDING_STATUSES.includes(statusLabel))
        entry.pendentes += g._count;
      byPartnerMap.set(label, entry);
    }

    // "Financeiro por Regional": MO planejada total + concluída (Executada) + pendente (Aguardando Programação + Programado).
    const financeiroRegionalMap = new Map<
      string,
      { total: number; concluidas: number; pendentes: number }
    >();
    for (const g of municipioGroups) {
      const label = regionByMunicipioId.get(g.id_municipio) ?? 'Sem regional';
      const statusLabel = statusNameById.get(g.id_status) ?? '';
      const mo = Number(g._sum.mo_planejada ?? 0);
      const entry = financeiroRegionalMap.get(label) ?? {
        total: 0,
        concluidas: 0,
        pendentes: 0,
      };
      entry.total += mo;
      if (statusLabel === 'EXECUTADA') entry.concluidas += mo;
      else if (SIGO_PENDING_STATUSES.includes(statusLabel))
        entry.pendentes += mo;
      financeiroRegionalMap.set(label, entry);
    }

    // "Financeiro por Parceira": MO planejada total + concluída (Executada) + pendente (Aguardando Programação + Programado).
    const financeiroPartnerMap = new Map<
      string,
      { total: number; concluidas: number; pendentes: number }
    >();
    for (const g of partnerGroups) {
      const label =
        partnerNameById.get(g.id_parceira) ?? `Parceira ${g.id_parceira}`;
      const statusLabel = statusNameById.get(g.id_status) ?? '';
      const mo = Number(g._sum.mo_planejada ?? 0);
      const entry = financeiroPartnerMap.get(label) ?? {
        total: 0,
        concluidas: 0,
        pendentes: 0,
      };
      entry.total += mo;
      if (statusLabel === 'EXECUTADA') entry.concluidas += mo;
      else if (SIGO_PENDING_STATUSES.includes(statusLabel))
        entry.pendentes += mo;
      financeiroPartnerMap.set(label, entry);
    }

    // Card "MO D5": MO planejada pendente (Aguardando Programação + Programado) vs. já executada.
    const moByStatusName = new Map<string, number>();
    for (const g of statusGroups) {
      const label = statusNameById.get(g.id_status) ?? `Status ${g.id_status}`;
      moByStatusName.set(label, Number(g._sum.mo_planejada ?? 0));
    }
    const moAguardandoProgramacao =
      moByStatusName.get('AGUARDANDO PROGRAMAÇÃO') ?? 0;
    const moProgramado = moByStatusName.get('PROGRAMADO') ?? 0;
    const moRetidaPendente = moAguardandoProgramacao + moProgramado;
    const moRetidaExecutada = moByStatusName.get('EXECUTADA') ?? 0;

    return {
      total,
      totalMoRetida: Number(moSum._sum.mo_planejada ?? 0),
      moRetidaPorStatus: {
        pendente: moRetidaPendente,
        aguardandoProgramacao: moAguardandoProgramacao,
        programado: moProgramado,
        executada: moRetidaExecutada,
      },
      visaoSigoPendentes,
      bySapStatus: sapGroups.map((g) => ({
        label: g.status_sap,
        count: g._count,
      })),
      byStatus: statusGroups.map((g) => ({
        label: statusNameById.get(g.id_status) ?? `Status ${g.id_status}`,
        count: g._count,
      })),
      byPartner: Array.from(byPartnerMap, ([label, counts]) => ({
        label,
        ...counts,
      })).sort((a, b) => b.total - a.total),
      byRegional: Array.from(byRegionalMap, ([label, counts]) => ({
        label,
        ...counts,
      })).sort((a, b) => b.total - a.total),
      financeiroPorRegional: Array.from(
        financeiroRegionalMap,
        ([label, valores]) => ({ label, ...valores }),
      ).sort((a, b) => b.total - a.total),
      financeiroPorParceira: Array.from(
        financeiroPartnerMap,
        ([label, valores]) => ({ label, ...valores }),
      ).sort((a, b) => b.total - a.total),
      notesDates: notes.map((n) => ({
        createdAt: n.criado_em,
        completedAt: n.conclusao_nota,
      })),
      notesMotivos: notes.map((n) => n.motivo_d5),
      retrabalho: {
        notasAbertas,
        obrasExecutadas,
      },
    };
  }

  async getById(id: number): Promise<D5NoteDetail | null> {
    const row = await this.prisma.notas_d5.findUnique({
      where: { id },
      select: D5_NOTE_BY_ID_SELECT,
    });
    return row && toD5NoteDetail(row);
  }

  async update(
    id: number,
    data: UpdateD5NoteData,
    modifyingUserId: number,
  ): Promise<void> {
    try {
      await this.prisma.notas_d5.update({
        where: { id },
        data: toD5NoteUpdateInput(data, modifyingUserId),
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === 'P2025')
          throw new NotFoundError('Nota D5 não encontrada.');
        if (e.code === 'P2003')
          throw new ValidationError('Parceira ou status inexistente.');
      }
      throw e;
    }
  }
}
