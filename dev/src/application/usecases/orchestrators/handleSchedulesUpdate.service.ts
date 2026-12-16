import { PrismaService } from 'src/infra/prisma/prisma.service';

import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import { WorkAccessContext } from 'src/application/types';
import { TipoUsuario } from 'src/domain/entities/user.entity';
import { ExecutionReportService } from '../executionReport.service';
import { GetWorkDetailsService } from '../works/management/getWorkDetails.service';
import { UpdateSchedulesService } from '../works/schedule/updateSchedules.service';

@Injectable()
export class HandleSchedulesUpdateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly updateSchedulesService: UpdateSchedulesService,
    private readonly executionReportService: ExecutionReportService,
    private readonly getDetailsWorkService: GetWorkDetailsService,
  ) {}

  async newUpdate(data: any, requester: WorkAccessContext) {
    const work = await this.getDetailsWorkService.get(data.workId, requester);

    if (
      [2, 3, 4, 37, 42].includes(work.id_status) &&
      requester.userType !== TipoUsuario.INTERNO
    ) {
      throw new BadRequestException(
        'Usuário não tem permissão para atualizar essa obra',
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      try {
        await this.updateSchedulesService.update(data, tx);
      } catch (error) {
        throw new InternalServerErrorException(error);
      }
    });
  }

  async oldUpdate(
    data: any,
    requester: WorkAccessContext,
    files?: Express.Multer.File[],
  ) {
    const { updateData, executionReportData } = data;

    const work = await this.getDetailsWorkService.get(
      updateData.workId,
      requester,
    );

    if (
      [2, 3, 4, 37, 42].includes(work.id_status) &&
      requester.userType !== TipoUsuario.INTERNO
    ) {
      throw new BadRequestException(
        'Usuário não tem permissão para atualizar essa obra',
      );
    }

    return await this.prisma.$transaction(async (tx) => {
      try {
        const result = await this.updateSchedulesService.update(updateData, tx);

        if (executionReportData) {
          await this.executionReportService.create(
            {
              idSchedule: result.scheduleId,
              workId: result.workId,
              ...executionReportData,
            },
            result.scheduleFinishTime,
            files,
            tx,
          );
        }
      } catch (error) {
        throw new InternalServerErrorException(error);
      }
    });
  }
}
