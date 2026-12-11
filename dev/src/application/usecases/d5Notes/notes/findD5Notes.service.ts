import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import moment from 'moment';
import {
  toD5NoteDetailOutput,
  toD5NoteListItemOutput,
} from 'src/application/mappers/d5Notes/d5NotesMapper';
import { mapMotivosD5 } from 'src/domain/constants/d5Notes/reasonsD5';

import type {
  D5NoteDashboardOutput,
  D5NoteDashboardPrazoBreakdown,
  D5NoteDashboardTempoMedio,
  D5NoteDashboardTrendPoint,
  D5NoteDetailOutput,
  D5NoteListItemOutput,
  D5NoteScheduleTotals,
  D5NotesFilterInput,
  D5NotesListOutput,
} from 'src/application/types/usecases/d5Notes/d5Notes.types';
import {
  D5_NOTES_REPOSITORY,
  ID5NotesRepository,
} from 'src/domain/contracts/d5Notes/ID5notesRepository';
import {
  D5_NOTE_THRESHOLDS,
  TimeMetricsService,
} from 'src/domain/services/d5Notes/timeMetrics.service';
import type {
  D5NoteDashboardDate,
  D5NoteDetail,
  D5NoteFilter,
  D5NoteListItem,
  DateRange,
  Pagination,
} from 'src/domain/types';

const PAGE_SIZE = 200;

@Injectable()
export class FindD5NotesService {
  constructor(
    @Inject(D5_NOTES_REPOSITORY)
    private readonly d5NotesRepository: ID5NotesRepository,
    private readonly timeMetrics: TimeMetricsService,
  ) {}

  async get(input: D5NotesFilterInput): Promise<D5NotesListOutput> {
    const filter = this.toFilter(input);

    const [notes, totals] = await Promise.all([
      this.d5NotesRepository.get(filter, this.buildPagination(input.page)),
      this.d5NotesRepository.getTotals(filter),
    ]);

    return {
      d5Notes: notes.map((note) => this.toListItem(note)),
      totals,
    };
  }

  async getDashboard(
    input: D5NotesFilterInput,
  ): Promise<D5NoteDashboardOutput> {
    const filter = this.toFilter(input);
    const data = await this.d5NotesRepository.getDashboard(filter);

    return {
      total: data.total,
      totalMoRetida: data.totalMoRetida,
      moRetidaPorStatus: data.moRetidaPorStatus,
      visaoSigoPendentes: data.visaoSigoPendentes,
      bySapStatus: data.bySapStatus,
      byStatus: data.byStatus,
      byPartner: data.byPartner,
      byRegional: data.byRegional,
      financeiroPorRegional: data.financeiroPorRegional,
      financeiroPorParceira: data.financeiroPorParceira,
      trend: this.buildTrend(data.notesDates),
      prazo: this.buildPrazoBreakdown(data.notesDates),
      tempoMedio: this.buildTempoMedio(data.notesDates),
      motivosD5: this.buildMotivosBreakdown(data.notesMotivos),
      retrabalho: data.retrabalho,
    };
  }

  async getById(id: number): Promise<D5NoteDetailOutput> {
    if (!id) {
      throw new BadRequestException('Obra não foi enviada');
    }

    const note = await this.d5NotesRepository.getById(id);
    if (!note) {
      throw new NotFoundException('Obra não encontrada');
    }

    return toD5NoteDetailOutput(note, this.sumSchedules(note.schedules));
  }

  // ─── Output ─────────────────────────────────────────────────────────

  private toListItem(note: D5NoteListItem): D5NoteListItemOutput {
    const { tmAberto, tmExecucao } = this.timeMetrics.getDeadlineInfo(
      note.createdAt,
      note.completedAt,
    );
    return toD5NoteListItemOutput(note, {
      tmAberto,
      tmExecucao,
      statusPrazo: this.timeMetrics.calculateStatus(tmAberto),
    });
  }

  /** 6e: cálculo passa para domain/rules. */
  private sumSchedules(
    schedules: D5NoteDetail['schedules'],
  ): D5NoteScheduleTotals {
    return schedules.reduce(
      (acc, s) => ({
        totalProgramado: acc.totalProgramado + s.planned,
        totalExecutado: acc.totalExecutado + s.executed,
      }),
      { totalProgramado: 0, totalExecutado: 0 },
    );
  }

  // ─── Dashboard: tendência mensal e distribuição de prazo ────────────

  /** Agrupa por mês de criação (sempre) e de conclusão (quando houver). */
  private buildTrend(
    dates: D5NoteDashboardDate[],
  ): D5NoteDashboardTrendPoint[] {
    const map = new Map<string, D5NoteDashboardTrendPoint>();

    const bump = (date: Date, key: 'criadas' | 'concluidas') => {
      const mes = moment(date).format('MM/YYYY');
      const entry = map.get(mes) ?? { mes, criadas: 0, concluidas: 0 };
      entry[key] += 1;
      map.set(mes, entry);
    };

    for (const { createdAt, completedAt } of dates) {
      bump(createdAt, 'criadas');
      if (completedAt) bump(completedAt, 'concluidas');
    }

    return [...map.values()].sort((a, b) =>
      moment(a.mes, 'MM/YYYY').diff(moment(b.mes, 'MM/YYYY')),
    );
  }

  /** Mesmos limiares (3/5/7 dias) do TimeMetricsService, só para notas ainda abertas. */
  private buildPrazoBreakdown(
    dates: D5NoteDashboardDate[],
  ): D5NoteDashboardPrazoBreakdown {
    const result: D5NoteDashboardPrazoBreakdown = {
      noPrazo: 0,
      atencao: 0,
      critico: 0,
      atrasado: 0,
      concluidas: 0,
    };

    for (const { createdAt, completedAt } of dates) {
      if (completedAt) {
        result.concluidas += 1;
        continue;
      }

      const { tmAberto } = this.timeMetrics.calculateTM(createdAt, null);
      if (tmAberto == null) continue;

      if (tmAberto <= D5_NOTE_THRESHOLDS.ON_TIME_MAX_DAYS) result.noPrazo += 1;
      else if (tmAberto <= D5_NOTE_THRESHOLDS.ATTENTION_MAX_DAYS)
        result.atencao += 1;
      else if (tmAberto <= D5_NOTE_THRESHOLDS.CRITICAL_MAX_DAYS)
        result.critico += 1;
      else result.atrasado += 1;
    }

    return result;
  }

  /** Card "SLA D5": média de TM-Aberto (notas abertas) e de TM-Execução (notas concluídas). */
  private buildTempoMedio(
    dates: D5NoteDashboardDate[],
  ): D5NoteDashboardTempoMedio {
    let somaAberto = 0;
    let qtdAberto = 0;
    let somaExecucao = 0;
    let qtdExecucao = 0;

    for (const { createdAt, completedAt } of dates) {
      const { tmAberto, tmExecucao } = this.timeMetrics.calculateTM(
        createdAt,
        completedAt,
      );

      if (tmAberto != null) {
        somaAberto += tmAberto;
        qtdAberto += 1;
      }
      if (tmExecucao != null) {
        somaExecucao += tmExecucao;
        qtdExecucao += 1;
      }
    }

    return {
      tmAberto: qtdAberto > 0 ? Math.round((somaAberto / qtdAberto) * 10) / 10 : null,
      tmExecucao:
        qtdExecucao > 0 ? Math.round((somaExecucao / qtdExecucao) * 10) / 10 : null,
    };
  }

  /**
   * Card "Motivos D5": conta cada motivo individualmente. Um mesmo motivo cadastrado
   * (ex.: "Estrutura/Poste") vira 2 motivos distintos ("Estrutura" e "Poste") porque o
   * nome tem "/"; por segurança também separa por "," caso apareça.
   */
  private buildMotivosBreakdown(
    notesMotivos: number[][],
  ): { label: string; count: number }[] {
    const counts = new Map<string, number>();

    for (const ids of notesMotivos) {
      for (const motivo of mapMotivosD5(ids)) {
        for (const parte of motivo.split(/[/,]/)) {
          const label = parte.trim();
          if (!label) continue;
          counts.set(label, (counts.get(label) ?? 0) + 1);
        }
      }
    }

    return [...counts.entries()]
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count);
  }

  // ─── Filtros (antigo buildWhereClause) ──────────────────────────────

  private toFilter(input: D5NotesFilterInput): D5NoteFilter {
    return {
      regionIds: input.idRegional,
      statusIds: input.idStatus,
      municipalityIds: input.idMunicipio,
      groupIds: input.idGrupo,
      typeIds: input.idTipo,
      partnerIds: input.idParceira,
      workIds: input.idOvnota,
      noteIds: input.idNotaD5,
      sapStatus: input.statusD5Sap,
      createdAt: this.buildDateRange(
        'criação',
        input.dataCriacaoInicial,
        input.dataCriacaoFinal,
      ),
      completedAt: this.buildDateRange(
        'conclusão',
        input.dataConclusaoInicial,
        input.dataConclusaoFinal,
      ),
    };
  }

  private buildPagination(page?: number): Pagination | undefined {
    if (page === undefined) return undefined;
    return { skip: page * PAGE_SIZE, take: PAGE_SIZE };
  }

  private buildDateRange(
    label: string,
    start?: string,
    end?: string,
  ): DateRange | undefined {
    if (!start && !end) return undefined;

    const range: DateRange = {};
    if (start) {
      range.from = moment(start).startOf('day').toDate();
    }
    if (end) {
      // dia seguinte, exclusivo: garante que o dia final é incluído por inteiro
      range.toExclusive = moment(end).startOf('day').add(1, 'day').toDate();
    }
    if (range.from && range.toExclusive && range.from >= range.toExclusive) {
      throw new BadRequestException(
        `A data inicial de ${label} não pode ser posterior à data final`,
      );
    }
    return range;
  }
}
