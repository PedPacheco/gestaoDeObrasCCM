import { Period } from 'src/application/types';

export type GetRestrictionsAdvancePartnerResponse = {
  mes: string;
  data_ref: Date;
  total: number;
  sem_restricao: number;
};

export type GetGripPartnerResponse = {
  semana: string;
  total: number;
  executada: number;
  executada_parcial: number;
  nao_executada: number;
  nao_informada: number;
};

export type GetReaschedulingReasonsResponse = {
  ovnota: string;
  motivo: string;
  observacao_execucao: string;
  data_prog: Date;
  id_obra: number;
  responsavel: string;
  mo_nao_executada: number;
};

export type GetSparklinesByPartnerAderenciaResponse = {
  total: number;
  parceira: string;
  semana: string;
  executada: number;
};

export type GetSparklinesByPartnerEliminacaoResponse = {
  total: number;
  parceira: string;
  semana: string;
  sem_restricao: number;
};

export type GetWeeksByPartnerResponse = {
  parceira: string;
  semanas: number;
};

export interface MonitoringFilter {
  start?: Period;
  end?: Period;
  partnerId?: number[];
}

// domain/entities/advance-partner-monitoring.entity.ts
export interface AdvancePartnerMonitoring {
  id: number;
  partnerId: number;
  referenceYear: number;
  referenceMonth: number;

  // Processos
  processScheduledWeeks: number;
  processScheduleAdherence: number;
  processConstraintRemovalAdherence: number;
  processReflection: string;

  // Prazo
  deadlineExecutionAdherence: number;
  deadlineFines: number;
  deadlineOverdueBacklog: number;
  deadlineReflection: string;

  // Retrabalhos
  reworkD5ResolutionTime: number;
  reworkD5BacklogQuantity: number;
  reworkD5BacklogValue: number;
  reworkRate: number;
  reworkReflection: string;

  // WPA
  wpaIdleTime: number;
  wpaBaseDepartureTime: number;
  wpaOccupancy: number;
  wpaAvailabilityAdherence: number;
  wpaReflection: string;

  // Clientes
  customerComplaintsReceived: number;
  customerOverdueComplaints: number;
  customerComplaintsValidity: number;
  customerReflection: string;

  createdAt: Date;
}

/** Devolve as chaves de T cujo valor é do tipo V */
type KeysOfType<T, V> = {
  [K in keyof T]-?: T[K] extends V ? K : never;
}[keyof T];

/** Campos numéricos que identificam o registo e não são indicadores */
type MonitoringControlField =
  'id' | 'partnerId' | 'referenceYear' | 'referenceMonth';

/** Campos numéricos dos indicadores (usados em avg) */
export type MonitoringIndicatorField = Exclude<
  KeysOfType<AdvancePartnerMonitoring, number>,
  MonitoringControlField
>;

/** Campos de texto das reflexões (usados em getReflection) */
export type MonitoringReflectionField = KeysOfType<
  AdvancePartnerMonitoring,
  string
>;
