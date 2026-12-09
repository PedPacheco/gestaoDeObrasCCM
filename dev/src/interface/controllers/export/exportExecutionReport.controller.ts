import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';

import { ExportExecutionReportService } from 'src/application/usecases/export/exportExecutionReport.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';

@Controller('exportacao')
export class ExportExecutionReportController {
  constructor(
    private readonly exportExecutionReportService: ExportExecutionReportService,
  ) {}

  @Get('relatorio-execucao')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1, 7], blockPartner: true }))
  async exportExecutionReport(@Res() res: Response) {
    setXlsxHeaders(res, 'Exportação Relatório de Execução');
    return this.exportExecutionReportService.export(res);
  }
}
