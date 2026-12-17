import { Injectable } from '@nestjs/common';

import { IGoalsRepository } from 'src/domain/contracts/IGoalsRepository';
import { GoalsDTO } from 'src/interface/dtos/goalsDto';

import { GetGoalsResponse } from 'src/domain/types';
import { Prisma } from '../generated/prisma/client';
import { DbSchema } from '../prisma/dbSchema.provider';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class GoalsRepository implements IGoalsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly schema: DbSchema,
  ) {}

  private readonly btzeroTipos = [48, 25, 50];
  private readonly rdaTipos = [54, 55, 35];
  private readonly excludedTipos = [48, 49, 54, 55, 35, 25, 50];

  async getGoals(filters: GoalsDTO): Promise<GetGoalsResponse[]> {
    const {
      idParceira: parceira,
      idRegional: regional,
      idTipo: tipo,
      ano,
      anoPlan,
      btzero,
      idEmpreendimento: empreendimento,
      rda,
    } = filters;

    const t = (name: string) => this.schema.table(name);
    const anoPlanIsNull = anoPlan ? Prisma.sql`${anoPlan}::integer` : null;

    let query = Prisma.sql`SELECT
      id_tipo,
      metas_anuais.id_turma as id_parceira,
      metas_anuais.id_regional,
      tipo_obra,
      turma,
      regional,
      empreendimento,
      anocalc,
      SUM(janfismeta) AS janfismeta,
      SUM(fevfismeta) AS fevfismeta,
      SUM(marfismeta) AS marfismeta,
      SUM(abrfismeta) AS abrfismeta,
      SUM(maifismeta) AS maifismeta,
      SUM(junfismeta) AS junfismeta,
      SUM(julfismeta) AS julfismeta,
      SUM(agofismeta) AS agofismeta,
      SUM(setfismeta) AS setfismeta,
      SUM(outfismeta) AS outfismeta,
      SUM(novfismeta) AS novfismeta,
      SUM(dezfismeta) AS dezfismeta,
      SUM(janfisprog) AS janfisprog,
      SUM(fevfisprog) AS fevfisprog,
      SUM(marfisprog) AS marfisprog,
      SUM(abrfisprog) AS abrfisprog,
      SUM(maifisprog) AS maifisprog,
      SUM(junfisprog) AS junfisprog,
      SUM(julfisprog) AS julfisprog,
      SUM(agofisprog) AS agofisprog,
      SUM(setfisprog) AS setfisprog,
      SUM(outfisprog) AS outfisprog,
      SUM(novfisprog) AS novfisprog,
      SUM(dezfisprog) AS dezfisprog,
      SUM(janfisreal) AS janfisreal,
      SUM(fevfisreal) AS fevfisreal,
      SUM(marfisreal) AS marfisreal,
      SUM(abrfisreal) AS abrfisreal,
      SUM(maifisreal) AS maifisreal,
      SUM(junfisreal) AS junfisreal,
      SUM(julfisreal) AS julfisreal,
      SUM(agofisreal) AS agofisreal,
      SUM(setfisreal) AS setfisreal,
      SUM(outfisreal) AS outfisreal,
      SUM(novfisreal) AS novfisreal,
      SUM(dezfisreal) AS dezfisreal,
      SUM(carteira) AS carteira
      FROM ${t('get_view_data_v2')}(${anoPlanIsNull}) AS metas_anuais
      INNER JOIN ${t('tipos')} ON tipos.id = metas_anuais.id_tipo
      INNER JOIN ${t('turmas')} ON turmas.id = metas_anuais.id_turma
      INNER JOIN ${t('regionais')} ON regionais.id = metas_anuais.id_regional
      LEFT JOIN ${t('empreendimento')} ON empreendimento.id = metas_anuais.id_empreendimento
      WHERE anocalc IN (${Prisma.join(ano)})`;

    if (btzero) {
      query = Prisma.sql`${query} AND metas_anuais.id_tipo IN (${Prisma.join(this.btzeroTipos)})`;
    }

    if (rda) {
      query = Prisma.sql`${query} AND metas_anuais.id_tipo IN (${Prisma.join(this.rdaTipos)}) AND empreendimento IS NOT NULL`;
    }

    if (!rda && !btzero) {
      query = Prisma.sql`${query} AND metas_anuais.id_tipo NOT IN (${Prisma.join(this.excludedTipos)})`;
    }

    if (regional && regional.length > 0) {
      query = Prisma.sql`${query} AND metas_anuais.id_regional IN (${Prisma.join(regional)})`;
    }

    if (tipo && tipo.length > 0) {
      query = Prisma.sql`${query} AND metas_anuais.id_tipo IN (${Prisma.join(tipo)})`;
    }

    if (parceira && parceira.length > 0) {
      query = Prisma.sql`${query} AND metas_anuais.id_turma IN (${Prisma.join(parceira)})`;
    }

    if (empreendimento && empreendimento.length > 0) {
      query = Prisma.sql`${query} AND metas_anuais.id_empreendimento IN (${Prisma.join(empreendimento)})`;
    }

    query = Prisma.sql`${query} GROUP BY tipo_obra, turma, regional, empreendimento, anocalc, id_tipo, metas_anuais.id_turma, metas_anuais.id_regional;`;

    const result: GetGoalsResponse[] = await this.prisma.$queryRaw(query);

    return result;
  }
}
