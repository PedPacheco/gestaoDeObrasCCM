import { GetAllWorksDTO, GetWorksDTO } from 'src/interface/dtos/worksDto';

import {
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { GetAllWorksService } from 'src/application/usecases/works/management/getAllWorks.service';
import { GetCompletedWorksService } from 'src/application/usecases/works/management/getCompletedWorks.service';
import { GetWorkDetailsService } from 'src/application/usecases/works/management/getWorkDetails.service';
import { GetWorksInPortfolioService } from 'src/application/usecases/works/management/getWorksInPortfolio.service';
import { AreaViewGuard } from 'src/core/guards/newPermission.guard';
import {
  applyInsufficientPermission,
  applyPartnerScope,
} from 'src/interface/helpers/applyPartnerScope.helper';
import { AuthenticatedRequest } from 'src/interface/types';

@Controller('obras')
export class WorksController {
  constructor(
    private getWorksInPortfolioService: GetWorksInPortfolioService,
    private getAllWorksService: GetAllWorksService,
    private getCompletedWorksService: GetCompletedWorksService,
    private getWorkDetailsService: GetWorkDetailsService,
  ) {}

  @Get()
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1], blockPartner: true }))
  async getAllWorks(
    @Query() worksFilters: GetAllWorksDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const filters = applyInsufficientPermission(
      applyPartnerScope(worksFilters, req),
      req,
    );
    const response = await this.getAllWorksService.getAllWorks(filters);

    return {
      statusCode: HttpStatus.OK,
      message: 'Todas as obras retornadas com sucesso',
      data: response,
    };
  }

  @Get('obras-carteira')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1] }))
  async getWorksInPortfolio(
    @Query() worksFilters: GetWorksDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const filters = applyInsufficientPermission(
      applyPartnerScope(worksFilters, req),
      req,
    );
    const response =
      await this.getWorksInPortfolioService.getWorksInPortfolio(filters);

    return {
      statusCode: HttpStatus.OK,
      message: 'Obras em carteira retornadas com sucesso',
      data: response,
    };
  }

  @Get('obras-executadas')
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1, 9] }))
  async GetCompletedWorks(
    @Query() worksFilters: GetWorksDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const filters = applyInsufficientPermission(
      applyPartnerScope(worksFilters, req),
      req,
    );
    const response =
      await this.getCompletedWorksService.getCompletedWorks(filters);

    return {
      statusCode: HttpStatus.OK,
      message: 'Obras em executadas retornadas com sucesso',
      data: response,
    };
  }

  @Get(':id')
  @UseGuards(AreaViewGuard())
  async getWorkDetails(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    const { userType, partnerId } = req.user;

    const response = await this.getWorkDetailsService.get(id, {
      userType,
      partnerId,
    });

    return {
      statusCode: HttpStatus.OK,
      message: 'Retornado os detalhes da obra',
      data: response,
    };
  }
}
