import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';

import { ExportMonthlyForecastSummaryService } from 'src/application/usecases/export/exportMonthlyForecastSummary.service';
import { ExportMonthlyMOSummaryService } from 'src/application/usecases/export/exportMonthlySummary.service';
import { ExportScheduleService } from 'src/application/usecases/export/exportSchedule.service';
import { MonthlySummaryService } from 'src/application/usecases/works/schedule/getMonthlySummary.service';
import { GetMonthlySummaryForecastService } from 'src/application/usecases/works/schedule/getMonthlySummaryForecast.service';
import { GetScheduleValuesService } from 'src/application/usecases/works/schedule/getScheduleValues.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import {
  GetMonthlySummaryDTO,
  GetScheduleValuesDTO,
} from 'src/interface/dtos/scheduleDTO';
import { applyPartnerScope } from 'src/interface/helpers/applyPartnerScope.helper';
import { setXlsxHeaders } from 'src/interface/helpers/export.helpers';
import { AuthenticatedRequest } from 'src/interface/types';

@Controller('exportacao')
export class ExportScheduleController {
  constructor(
    private readonly getScheduleValuesService: GetScheduleValuesService,
    private readonly monthlyMOSummary: MonthlySummaryService,
    private readonly monthlyForecastSummary: GetMonthlySummaryForecastService,
    private readonly exportScheduleService: ExportScheduleService,
    private readonly exportMonthlyMOSummaryService: ExportMonthlyMOSummaryService,
    private readonly exportMonthlyForecastSummaryService: ExportMonthlyForecastSummaryService,
  ) {}

  @Get('programacao')
  @UseGuards(AreaViewGuard())
  async exportSchedule(
    @Query() filters: GetScheduleValuesDTO,
    @Res() res: Response,
    @Req() req: AuthenticatedRequest,
  ) {
    const appliedFilters = applyPartnerScope(filters, req);
    const { works } =
      await this.getScheduleValuesService.getValues(appliedFilters);

    setXlsxHeaders(res, 'Exportação Programação');
    return this.exportScheduleService.export(works, res);
  }

  @Get('resumo-mensal')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async exportMonthlyMOSummary(
    @Query() summaryFilters: GetMonthlySummaryDTO,
    @Res() res: Response,
    @Req() req: AuthenticatedRequest,
  ) {
    const filters = applyPartnerScope(summaryFilters, req);
    const [firstSummary, secondSummary] = await Promise.all([
      this.monthlyMOSummary.getSummary(filters),
      this.monthlyMOSummary.getSecondSummary(filters),
    ]);

    setXlsxHeaders(res, 'Exportação Resumo Mensal - Mão de Obra');
    return this.exportMonthlyMOSummaryService.export(
      firstSummary.summary,
      secondSummary.summary,
      res,
    );
  }

  @Get('resumo-mensal-forecast')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async exportMonthlyForecastSummary(
    @Query() summaryFilters: GetMonthlySummaryDTO,
    @Res() res: Response,
    @Req() req: AuthenticatedRequest,
  ) {
    const filters = applyPartnerScope(summaryFilters, req);
    const [firstSummary, secondSummary] = await Promise.all([
      this.monthlyForecastSummary.getSummary(filters),
      this.monthlyForecastSummary.getSecondSummary(filters),
    ]);

    setXlsxHeaders(res, 'Exportação Resumo Mensal - Forecast');
    return this.exportMonthlyForecastSummaryService.export(
      firstSummary.summary,
      secondSummary.summary,
      res,
    );
  }
}
