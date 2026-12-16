import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';

import { ExportExecutionCapacityService } from 'src/application/usecases/export/exportExecutionCapacity.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';

@Controller('exportacao')
export class ExportExecutionCapacityController {
  constructor(
    private readonly exportExecutionCapacityService: ExportExecutionCapacityService,
  ) {}

  @Get('capacidade-execucao')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async exportExecutionCapacity(@Res() res: Response) {
    setXlsxHeaders(res, 'Exportação capacidade de execução');
    return this.exportExecutionCapacityService.export(res);
  }
}
