import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';

import { ExportForecastService } from 'src/application/usecases/export/exportForecast.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';

@Controller('exportacao')
export class ExportForecastController {
  constructor(private readonly exportForecastService: ExportForecastService) {}

  @Get('forecast')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async exportForecast(@Res() res: Response) {
    setXlsxHeaders(res, 'Exportação do Forecast');
    return this.exportForecastService.export(res);
  }
}
