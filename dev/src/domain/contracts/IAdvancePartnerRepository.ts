import { GetRestrictionsAdvancePartnerInput } from 'src/application/types';
import { avanca_parceiro_indicadores } from 'src/infra/generated/prisma/client';
import { CreateAdvancePartnerMonitoringDTO } from 'src/interface/dtos/advancePartnerDTO';
import {
  AdvancePartnerMonitoring,
  GetGripPartnerResponse,
  GetReaschedulingReasonsResponse,
  GetRestrictionsAdvancePartnerResponse,
  GetSparklinesByPartnerAderenciaResponse,
  GetSparklinesByPartnerEliminacaoResponse,
  GetWeeksByPartnerResponse,
  MonitoringFilter,
} from '../types';

export interface IAdvancePartnerRepository {
  getRestrictionsAdvancePartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetRestrictionsAdvancePartnerResponse[]>;
  getGripPartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetGripPartnerResponse[]>;
  getReaschedulingReasons(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetReaschedulingReasonsResponse[]>;
  getSparklinesByPartner(filters: GetRestrictionsAdvancePartnerInput): Promise<{
    aderencia: GetSparklinesByPartnerAderenciaResponse[];
    eliminacao: GetSparklinesByPartnerEliminacaoResponse[];
  }>;
  getWeeksByPartner(
    filters: GetRestrictionsAdvancePartnerInput,
  ): Promise<GetWeeksByPartnerResponse[]>;
  getLatestMonitoringAdvancePartner(
    params: MonitoringFilter,
  ): Promise<AdvancePartnerMonitoring[]>;
  getIndicatorsAdvancePartner(): Promise<avanca_parceiro_indicadores>;
  upsertIndicators(data: CreateAdvancePartnerMonitoringDTO): Promise<void>;
}

export const ADVANCE_PARTNER_REPOSITORY = Symbol('AdvancePartnerRepository');
