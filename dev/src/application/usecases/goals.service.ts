import {
  GOALS_REPOSITORY,
  IGoalsRepository,
} from 'src/domain/contracts/IGoalsRepository';
import { GetGoalsResponse } from 'src/domain/types';
import { GoalsDTO } from 'src/interface/dtos/goalsDto';

import { Inject, Injectable } from '@nestjs/common';

import { GoalGroupedResponse } from '../types';

@Injectable()
export class GoalsService {
  constructor(
    // @Inject(CACHE_MANAGER) private cacheManager: Cache,
    @Inject(GOALS_REPOSITORY) private goalsRepository: IGoalsRepository,
  ) {}

  async getGoals(filters: GoalsDTO): Promise<GoalGroupedResponse[]> {
    const result = await this.goalsRepository.getGoals(filters);

    const response = this.transformData(result, filters.btzero);

    return response;
  }

  private transformData(
    data: GetGoalsResponse[],
    btzero: boolean,
  ): GoalGroupedResponse[] {
    const months = [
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
    ];

    const grouped: Record<string, GoalGroupedResponse> = {};

    for (const item of data) {
      const { id_parceira, id_regional } = item;
      const id_tipo = btzero ? 48 : item.id_tipo;
      const tipo_obra = btzero ? 'BT ZERO' : item.tipo_obra;

      // carteira NÃO faz parte da chave porque deve ser somada
      const key = `${id_tipo}-${tipo_obra}-${item.turma}-${item.regional}-${item.anocalc}-${item.empreendimento}`;

      if (!grouped[key]) {
        grouped[key] = {
          id_tipo,
          id_parceira,
          id_regional,
          tipo_obra,
          turma: item.turma,
          regional: item.regional,
          anocalc: item.anocalc,
          carteira: 0,
          empreendimento: item.empreendimento ?? undefined,

          jan: { meta: 0, prog: 0, real: 0 },
          fev: { meta: 0, prog: 0, real: 0 },
          mar: { meta: 0, prog: 0, real: 0 },
          abr: { meta: 0, prog: 0, real: 0 },
          mai: { meta: 0, prog: 0, real: 0 },
          jun: { meta: 0, prog: 0, real: 0 },
          jul: { meta: 0, prog: 0, real: 0 },
          ago: { meta: 0, prog: 0, real: 0 },
          set: { meta: 0, prog: 0, real: 0 },
          out: { meta: 0, prog: 0, real: 0 },
          nov: { meta: 0, prog: 0, real: 0 },
          dez: { meta: 0, prog: 0, real: 0 },
        };

        // meses zerados
        months.forEach((month) => {
          grouped[key][month] = {
            meta: 0,
            prog: 0,
            real: 0,
          };
        });
      }

      // soma carteira
      grouped[key].carteira += Number(item.carteira ?? 0);

      // soma valores dos meses (Number() garante conversão correta de Decimal/BigInt do Prisma)
      months.forEach((month) => {
        grouped[key][month].meta += Number(item[`${month}fismeta`] ?? 0);
        grouped[key][month].prog += Number(item[`${month}fisprog`] ?? 0);
        grouped[key][month].real += Number(item[`${month}fisreal`] ?? 0);
      });
    }

    return Object.values(grouped);
  }
}
