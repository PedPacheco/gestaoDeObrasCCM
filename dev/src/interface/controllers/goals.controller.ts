import { GoalsService } from 'src/application/usecases/goals.service';
import { GoalsDTO } from 'src/interface/dtos/goalsDto';
import { GoalsIntefaceController } from 'src/interface/types/controllers/goals.types';

import {
  Controller,
  Get,
  HttpStatus,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import { applyPartnerScope } from '../helpers/applyPartnerScope.helper';
import { AuthenticatedRequest } from '../types';

@Controller('metas')
export class GoalsController {
  constructor(private goalsService: GoalsService) {}

  @Get()
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1, 9] }))
  async getGoals(
    @Query() goalsFilters: GoalsDTO,
    @Req() req: AuthenticatedRequest,
  ): Promise<GoalsIntefaceController> {
    const filters = applyPartnerScope(goalsFilters, req);

    const response = await this.goalsService.getGoals(filters);

    return {
      statusCode: HttpStatus.OK,
      message: 'Metas trazidas com sucesso',
      data: response,
    };
  }
}
