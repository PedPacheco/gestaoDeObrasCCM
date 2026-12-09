import type { ExecMonitoringService } from 'src/application/usecases/works/schedule/execMonitoring.service';
import type { MonthlySummaryService } from 'src/application/usecases/works/schedule/getMonthlySummary.service';
import type { GetMonthlySummaryForecastService } from 'src/application/usecases/works/schedule/getMonthlySummaryForecast.service';
import type { GetScheduleValuesService } from 'src/application/usecases/works/schedule/getScheduleValues.service';
import type { GetTotalValuesScheduleService } from 'src/application/usecases/works/schedule/getTotalValuesSchedule.service';
import type { RejectionsOfSchedulesService } from 'src/application/usecases/works/schedule/rejectionOfSchedules.service';

type Result<T extends (...args: never[]) => unknown> = Awaited<ReturnType<T>>;

export type ScheduleValues = Result<GetScheduleValuesService['getValues']>;
export type TotalValues = Result<
  GetTotalValuesScheduleService['getTotalValues']
>;
export type MonthlySummary = Result<MonthlySummaryService['getSummary']>;
export type SecondMonthlySummary = Result<
  MonthlySummaryService['getSecondSummary']
>;
export type MonthlySummaryForecast = Result<
  GetMonthlySummaryForecastService['getSummary']
>;
export type SecondMonthlySummaryForecast = Result<
  GetMonthlySummaryForecastService['getSecondSummary']
>;
export type Rejections = Result<RejectionsOfSchedulesService['get']>;
export type ExecMonitoring = Result<ExecMonitoringService['getData']>;

// ─────────────────────────────────────────────
// Valores das programações
// ─────────────────────────────────────────────

export function makeScheduleWork(
  overrides: Partial<ScheduleValues['works'][number]> = {},
): ScheduleValues['works'][number] {
  return {
    id: 9045,
    ovnota: '12398586',
    ordemdiagrama: '170000002955',
    diagrama: null,
    mun: 'MCR',
    prazo_fim: '2024-03-30T00:00:00.000Z',
    tipo_obra: 'POSTE',
    id_grupo: 1,
    qtde_planejada: '1',
    mo_planejada: '3262.21',
    turma: 'LIG',
    executado: 0,
    data_prog: '2024-10-01T00:00:00.000Z',
    prog: 100,
    exec: null,
    mo_prog: 3262.21,
    mo_exec: 3262.21,
    num_dp: '15563352',
    hora_ini: '1970-01-01T14:30:00.000Z',
    hora_ter: '1970-01-01T17:30:00.000Z',
    equipe_linha_morta: 1,
    equipe_linha_viva: 1,
    equipe_regularizacao: 0,
    id_tecnico: 1,
    observprog: '',
    conjunto: '',
    circuito: '',
    status_programacao: 'PROGRAMADA',
    status: 'EM EXECUÇÃO',
    id_restricao_prog1: 0,
    id_restricao_prog2: 0,
    data_resolucao1: new Date('1970-01-01T00:00:00.000Z'),
    data_resolucao2: new Date('1970-01-01T00:00:00.000Z'),
    status_restricao1: 'SEM RESTRIÇÃO',
    status_restricao2: 'SEM RESTRIÇÃO',
    restricao_aberta: false,
    status_prazo: 'Atenção: 32 dias restantes',
    status_ov_sap: 51,
    encontrado: false,
    id_programacao: 5,
    moExecutadoPontoAPonto: 5456,
    moPlanejadaPontoAPonto: 6000,
    ...overrides,
  } as ScheduleValues['works'][number];
}

export function makeScheduleValuesResponse(
  works = [makeScheduleWork()],
): ScheduleValues {
  return {
    works,
    totals: {
      total_obras: works.length,
      total_mo_planejada: 3262.21,
      total_mo_exec: 3262.21,
      total_ponto_a_ponto_executado: 0,
      total_ponto_a_ponto_programado: 0,
      total_qtde_planejada: 1,
      total_equipe_linha_morta: 0,
      total_equipe_linha_viva: 0,
      total_equipe_regularizacao: 0,
      total_exec: 0,
    },
  } as ScheduleValues;
}

// ─────────────────────────────────────────────
// Valores totais por mês
// ─────────────────────────────────────────────

const MONTHS = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
  'total',
] as const;

export function makeTotalValuesRow(turma = 'COMPEL'): TotalValues[number] {
  return {
    turma,
    ...Object.fromEntries(MONTHS.map((m) => [m, { prog: 0, exec: 0 }])),
  } as TotalValues[number];
}

// ─────────────────────────────────────────────
// Resumo mensal
// ─────────────────────────────────────────────

export function makeMonthlySummary(): MonthlySummary {
  return {
    summary: [
      {
        dataProg: '2026-03-01',
        qtdeSchedules: 25,
        teamsTotal: 8,
        financialGoal: 15000,
        financialGoalWith8: 18000,
        diaryGoal: 1200,
        diaryGoalWith8: 1500,
        totalMoPlan: 15000,
        totalMoProg: 14000,
        totalMoExec: 13000,
        diff: -1000,
      },
    ],
    // Preencha com os campos reais dos totais para evitar o cast
    totals: {} as MonthlySummary['totals'],
    contractValueByMonth: { monthlyValue: 0 },
  } as MonthlySummary;
}

export function makeSecondMonthlySummary(): SecondMonthlySummary {
  return {
    summary: [
      {
        grupo: 'RECOMPOSIÇÃO',
        turma: 'ENGELMIG',
        qtdeSchedules: 49,
        totalMoPlan: 1075887.91,
        totalMoProg: 1075887.91,
        totalMoPend: 0,
        totalMoExec: 556246.19,
        totalMoPrev: 948862.97,
        diff: 55,
      },
    ],
    totals: {} as SecondMonthlySummary['totals'],
  } as SecondMonthlySummary;
}

// ─────────────────────────────────────────────
// Resumo mensal do Forecast
// ─────────────────────────────────────────────

export function makeMonthlySummaryForecast(): MonthlySummaryForecast {
  return {
    summary: [
      {
        dataProg: '2026-03-01',
        qtdeWorks: 20,
        teams: 6,
        financialGoal: 18000,
        diaryGoal: 1200,
        serviceMoProg: 9000,
        serviceMoPlan: 8500,
        serviceMoPend: 500,
        serviceMoExec: 8000,
        serviceMoForecast: 500,
        materialMoProg: 6000,
        materialMoPlan: 5800,
        materialMoPend: 200,
        materialMoExec: 5600,
        materialMoForecast: 200,
        execTotal: 12000,
        forecastTotal: 14000,
        diff: -900,
        isMaterialPendLowerThanProg: true,
        isServicePendLowerThanProg: true,
      },
    ],
    totals: {
      totalQtdeObras: 10,
      totalTeams: 5,
      totalFinancialGoal: 50000,
      totalDiaryGoal: 2000,
      totalServiceMoProg: 15000,
      totalServiceMoPlan: 20000,
      totalServiceMoPend: 5000,
      totalServiceMoExec: 12000,
      totalServiceMoForecast: 15000,
      totalMaterialMoProg: 10000,
      totalMaterialMoPlan: 15000,
      totalMaterialMoPend: 5000,
      totalMaterialMoForecast: 10000,
      totalMaterialMoExec: 8000,
      totalExec: 20000,
      totalForecast: 25000,
      totalDiff: 3000,
    },
  };
}

export function makeSecondMonthlySummaryForecast(): SecondMonthlySummaryForecast {
  return {
    summary: [
      {
        grupo: 'RECOMPOSIÇÃO',
        turma: 'ENGELMIG',
        qtdeWorks: 49,
        totalServiceMoProg: 1075887.91,
        totalServiceMoPlan: 0,
        totalServiceMoPend: 0,
        totalServiceMoPrev: 948862.97,
        totalServiceMoExec: 556246.19,
        totalServiceMoForecast: 60,
        totalMaterialMoProg: 0,
        totalMaterialMoPlan: 0,
        totalMaterialMoPend: 0,
        totalMaterialMoPrev: 0,
        totalMaterialMoExec: 0,
        totalMaterialMoForecast: 30,
        forecastTotal: 90,
        execTotal: 0,
        diff: 55,
      },
    ],
    totals: {
      totalWorks: 12,
      totalServiceMoProgByGrouping: 18000,
      totalServiceMoPlanByGrouping: 22000,
      totalServiceMoPendByGrouping: 4000,
      totalServiceMoExecByGrouping: 15000,
      totalServiceMoForecastByGrouping: 15000,
      totalMaterialMoProgByGrouping: 12000,
      totalMaterialMoPlanByGrouping: 16000,
      totalMaterialMoPendByGrouping: 4000,
      totalMaterialMoExecByGrouping: 9000,
      totalMaterialMoForecastByGrouping: 9000,
      totalExec: 21000,
      totalForecast: 21000,
      totalDiff: 3000,
    },
  };
}

// ─────────────────────────────────────────────
// Reprovações e acompanhamento de execução
// ─────────────────────────────────────────────

export function makeRejection(
  overrides: Partial<Rejections[number]> = {},
): Rejections[number] {
  return {
    motivo: 'CHI',
    data_prog: new Date('2025-05-17T00:00:00.000Z'),
    hora_ini: new Date('2025-05-17T08:00:00.000Z'),
    hora_ter: new Date('2025-05-17T17:00:00.000Z'),
    prog: 80,
    descricao: 'Obra sem chi',
    equip_desligado: 'transformador',
    equipe_linha_morta: 6,
    equipe_linha_viva: 0,
    equipe_regularizacao: 0,
    tipo_servico: 'DP',
    observacao_programacao: null,
    ...overrides,
  };
}

export function makeExecMonitoringItem(
  overrides: Partial<ExecMonitoring[number]> = {},
): ExecMonitoring[number] {
  return {
    mes: 'Jan',
    regional: 'São José',
    id_regional: 1,
    parceira: 'ENGELMIG',
    total: 200,
    acompanhado: 80,
    naoAcompanhado: 120,
    pct: 40,
    ...overrides,
  };
}
