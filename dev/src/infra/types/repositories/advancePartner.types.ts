import type { Prisma } from 'src/infra/generated/prisma/client';

/**
 * $queryRaw devolve COUNT/SUM como bigint e colunas numeric como Decimal,
 * por isso os campos numéricos aceitam essas variações.
 */
type RawNumber = number | bigint | Prisma.Decimal | null;

export type RestrictionsRow = {
  mes: string;
  data_ref: Date;
  total: RawNumber;
  sem_restricao: RawNumber;
};

export type GripRow = {
  semana: string;
  total: RawNumber;
  executada: RawNumber;
  executada_parcial: RawNumber;
  nao_executada: RawNumber;
  nao_informada: RawNumber;
};

export type ReschedulingReasonRow = {
  ovnota: string;
  motivo: string;
  observacao_execucao: string | null;
  data_prog: Date;
  id_obra: number;
  responsavel: string | null;
  mo_nao_executada: RawNumber;
};

export type SparklineAderenciaRow = {
  parceira: string;
  semana: string;
  total: RawNumber;
  executada: RawNumber;
};

export type SparklineEliminacaoRow = {
  parceira: string;
  semana: string;
  total: RawNumber;
  sem_restricao: RawNumber;
};

export type WeeksByPartnerRow = {
  parceira: string;
  semanas: RawNumber;
};
