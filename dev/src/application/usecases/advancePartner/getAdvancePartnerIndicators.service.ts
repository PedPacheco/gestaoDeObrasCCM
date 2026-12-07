import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import moment from 'moment';
import { MonitoringInput, Period } from 'src/application/types';
import {
  ADVANCE_PARTNER_REPOSITORY,
  IAdvancePartnerRepository,
} from 'src/domain/contracts/IAdvancePartnerRepository';
import {
  AdvancePartnerMonitoring,
  MonitoringFilter,
  MonitoringIndicatorField,
  MonitoringReflectionField,
} from 'src/domain/types';

@Injectable()
export class GetAdvancePartnerIndicatorsService {
  constructor(
    @Inject(ADVANCE_PARTNER_REPOSITORY)
    private readonly advancePartnerRepository: IAdvancePartnerRepository,
  ) {}

  private toPeriod(d: string): Period {
    const m = moment.utc(d, ['YYYY-MM-DD', 'YYYY-MM'], true);
    if (!m.isValid()) {
      throw new BadRequestException(`Data inválida: ${d}`);
    }
    return { ano: m.year(), mes: m.month() + 1 };
  }

  async execute(params: MonitoringInput): Promise<any[]> {
    // 1. Filtro por período de referência
    const start = params.dataInicial
      ? this.toPeriod(params.dataInicial)
      : undefined;
    const end = params.dataFinal ? this.toPeriod(params.dataFinal) : undefined;

    if (start && end && start.ano * 100 + start.mes > end.ano * 100 + end.mes) {
      throw new BadRequestException(
        'A data inicial não pode ser posterior à data final.',
      );
    }

    const filter: MonitoringFilter = {
      start,
      end,
      partnerId: params.idParceira,
    };

    const [config, monitoringList] = await Promise.all([
      this.advancePartnerRepository.getIndicatorsAdvancePartner(),
      this.advancePartnerRepository.getLatestMonitoringAdvancePartner(filter),
    ]);

    // 2. Funções auxiliares
    const toNumber = (value: unknown, fallback = 0): number => {
      const n = Number(value ?? fallback);
      return Number.isFinite(n) ? n : fallback;
    };

    const periodKey = (m: AdvancePartnerMonitoring) =>
      m.referenceYear * 100 + m.referenceMonth;

    /** Média simples de todos os registos do filtro (parceiras × meses) */
    const avg = (field: MonitoringIndicatorField): number => {
      if (monitoringList.length === 0) return 0;
      const total = monitoringList.reduce(
        (acc, m) => acc + toNumber(m[field]),
        0,
      );
      return total / monitoringList.length;
    };

    // 3. Reflexões: só com uma parceira e a partir do mês de referência mais recente
    const isSinglePartner = (params.idParceira?.length ?? 0) === 1;

    const latestMonitoring = monitoringList.reduce<
      AdvancePartnerMonitoring | undefined
    >(
      (latest, curr) =>
        !latest || periodKey(curr) > periodKey(latest) ? curr : latest,
      undefined,
    );

    const getReflection = (field: MonitoringReflectionField): string | null => {
      if (!isSinglePartner || !latestMonitoring) return null;
      const value = latestMonitoring[field];
      return typeof value === 'string' && value.trim() !== '' ? value : null;
    };

    // 4. Resultado
    return [
      {
        pillar: 'Processos',
        reflection: getReflection('processReflection'),
        indicators: [
          {
            name: 'Nº Semanas Programadas',
            baseline: toNumber(config?.baseline_proc_num_semanas_prog),
            current: avg('processScheduledWeeks'),
            target: toNumber(config?.meta_proc_num_semanas_prog),
            format: 'number',
            direction: 'up',
          },
          {
            name: 'Aderência à Programação',
            baseline: toNumber(config?.baseline_proc_aderencia_prog),
            current: avg('processScheduleAdherence'),
            target: toNumber(config?.meta_proc_aderencia_prog),
            format: 'percentage',
            direction: 'up',
          },
          {
            name: 'Aderência à Eliminação de Restrições',
            baseline: toNumber(config?.baseline_proc_aderencia_restr),
            current: avg('processConstraintRemovalAdherence'),
            target: toNumber(config?.meta_proc_aderencia_restr),
            format: 'percentage',
            direction: 'up',
          },
        ],
      },
      {
        pillar: 'Prazo',
        reflection: getReflection('deadlineReflection'),
        indicators: [
          {
            name: 'Aderência aos Prazos de Execução',
            baseline: toNumber(config?.baseline_prazo_aderencia_exec),
            current: avg('deadlineExecutionAdherence'),
            target: toNumber(config?.meta_prazo_aderencia_exec),
            format: 'percentage',
            direction: 'up',
          },
          {
            name: 'Multas por Transgressões de Prazo',
            baseline: toNumber(config?.baseline_prazo_multas),
            current: avg('deadlineFines'),
            target: toNumber(config?.meta_prazo_multas),
            format: 'currency',
            direction: 'down',
          },
          {
            name: 'Backlog de Obras Vencidas',
            baseline: toNumber(config?.baseline_prazo_backlog),
            current: avg('deadlineOverdueBacklog'),
            target: toNumber(config?.meta_prazo_backlog),
            format: 'number',
            direction: 'down',
          },
        ],
      },
      {
        pillar: 'Retrabalhos',
        reflection: getReflection('reworkReflection'),
        indicators: [
          {
            name: 'Tempo Médio de Resolução Notas D5',
            baseline: toNumber(config?.baseline_retr_tempo_d5),
            current: avg('reworkD5ResolutionTime'),
            target: toNumber(config?.meta_retr_tempo_d5),
            format: 'days',
            direction: 'down',
          },
          {
            name: 'Backlog de Notas D5',
            baseline: toNumber(config?.baseline_retr_backlog_d5_qtd),
            current: avg('reworkD5BacklogQuantity'),
            target: toNumber(config?.meta_retr_backlog_d5_qtd),
            format: 'number',
            direction: 'down',
          },
          {
            name: 'Backlog de Notas D5 (Valor R$)',
            baseline: toNumber(config?.baseline_retr_backlog_d5_valor),
            current: avg('reworkD5BacklogValue'),
            target: toNumber(config?.meta_retr_backlog_d5_valor),
            format: 'currency',
            withoutCurrency: true,
            direction: 'down',
          },
          {
            name: 'Taxa de Retrabalho',
            baseline: toNumber(config?.baseline_retr_taxa),
            current: avg('reworkRate'),
            target: toNumber(config?.meta_retr_taxa),
            format: 'percentage',
            direction: 'down',
          },
        ],
      },
      {
        pillar: 'WPA',
        reflection: getReflection('wpaReflection'),
        indicators: [
          {
            name: 'Ociosidade',
            baseline: toNumber(config?.baseline_wpa_ociosidade),
            current: avg('wpaIdleTime'),
            target: toNumber(config?.meta_wpa_ociosidade),
            format: 'minutes',
            direction: 'down',
          },
          {
            name: 'Tempo Médio Saída Base TMS',
            baseline: toNumber(config?.baseline_wpa_saida_base_tms),
            current: avg('wpaBaseDepartureTime'),
            target: toNumber(config?.meta_wpa_saida_base_tms),
            format: 'minutes',
            direction: 'down',
          },
          {
            name: 'Ocupação via WPA',
            baseline: toNumber(config?.baseline_wpa_ocupacao),
            current: avg('wpaOccupancy'),
            target: toNumber(config?.meta_wpa_ocupacao),
            format: 'percentage',
            direction: 'up',
          },
          {
            name: 'Aderência à Disponibilidade',
            baseline: toNumber(config?.baseline_wpa_aderencia_disp),
            current: avg('wpaAvailabilityAdherence'),
            target: toNumber(config?.meta_wpa_aderencia_disp),
            format: 'percentage',
            direction: 'up',
          },
        ],
      },
      {
        pillar: 'Clientes',
        reflection: getReflection('customerReflection'),
        indicators: [
          {
            name: 'Entrada de Reclamações por Mês',
            baseline: toNumber(config?.baseline_clientes_entrada_reclamacoes),
            current: avg('customerComplaintsReceived'),
            target: toNumber(config?.meta_clientes_entrada_reclamacoes),
            format: 'number',
            direction: 'down',
          },
          {
            name: 'Reclamações Fora do Prazo',
            baseline: toNumber(config?.baseline_clientes_fora_prazo),
            current: avg('customerOverdueComplaints'),
            target: toNumber(config?.meta_clientes_fora_prazo),
            format: 'percentage',
            direction: 'down',
          },
          {
            name: 'Procedência de Reclamações',
            baseline: toNumber(config?.baseline_clientes_procedencia),
            current: avg('customerComplaintsValidity'),
            target: toNumber(config?.meta_clientes_procedencia),
            format: 'percentage',
            direction: 'down',
          },
        ],
      },
    ];
  }
}
