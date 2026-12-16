import {
  IStatusFlowRepository,
  STATUS_FLOW_REPOSITORY,
} from 'src/domain/contracts/IStatusFlowRepository';
import { UpdateWorkDTO } from 'src/interface/dtos/worksDto';

import {
  BadGatewayException,
  BadRequestException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { GetWorkDetailsService } from '../works/management/getWorkDetails.service';
import { SuspensionWorkService } from '../works/management/suspensionWork.service';
import { UpdateWorkService } from '../works/management/updateWork.service';

import moment from 'moment';
import { WorkAccessContext } from 'src/application/types';
import { TipoUsuario } from 'src/domain/entities/user.entity';

@Injectable()
export class HandleWorkUpdateService {
  constructor(
    @Inject(STATUS_FLOW_REPOSITORY)
    private readonly statusFlowRepository: IStatusFlowRepository,
    private readonly getDetailsWorkService: GetWorkDetailsService,
    private readonly updateWorkService: UpdateWorkService,
    private readonly suspensionWorkService: SuspensionWorkService,
    private readonly prisma: PrismaService,
  ) {}

  async update(data: UpdateWorkDTO, id: number, requester: WorkAccessContext) {
    const work = await this.getDetailsWorkService.get(id, requester);

    if (work.id_status === 42 && requester.userType !== TipoUsuario.INTERNO) {
      throw new BadRequestException(
        'Usuário não tem permissão para atualizar essa obra',
      );
    }

    if (!work.id) {
      throw new BadGatewayException('Obra não foi encontrada');
    }

    if (
      !data.data_empreitamento &&
      !work.data_empreitamento &&
      work.id_status === 42
    ) {
      data.data_empreitamento = moment.utc().startOf('day').toDate();
    }

    return this.prisma.$transaction(async (tx) => {
      if (data.id_status === 4) {
        await this.suspensionWorkService.createSuspension(
          work.id,
          data.reasonSuspension,
        );

        return this.updateWorkService.update(data, work.id, tx);
      }

      if (work.id_status === 42 && data.data_empreitamento) {
        await this.statusFlowRepository.updateStatusWorks(45, work.id, tx);

        return this.updateWorkService.update(data, work.id, tx);
      }

      return this.updateWorkService.update(data, work.id, tx);
    });
  }
}
