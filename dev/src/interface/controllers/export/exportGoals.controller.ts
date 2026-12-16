import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';

import { ExportGoalsService } from 'src/application/usecases/export/exportGoals.service';
import { GoalsService } from 'src/application/usecases/goals.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import { GoalsDTO } from 'src/interface/dtos/goalsDto';
import { applyPartnerScope } from 'src/interface/helpers/applyPartnerScope.helper';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';
import { AuthenticatedRequest } from 'src/interface/types';

@Controller('exportacao')
export class ExportGoalsController {
  constructor(
    private readonly goalsService: GoalsService,
    private readonly exportGoalsService: ExportGoalsService,
  ) {}

  @Get('metas')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async exportGoals(
    @Query() filters: GoalsDTO,
    @Res() res: Response,
    @Req() req: AuthenticatedRequest,
  ) {
    const appliedFilters = applyPartnerScope(filters, req);
    const goalsData = await this.goalsService.getGoals(appliedFilters);

    setXlsxHeaders(res, 'Exportação Metas');
    return this.exportGoalsService.export(goalsData, res);
  }
}
