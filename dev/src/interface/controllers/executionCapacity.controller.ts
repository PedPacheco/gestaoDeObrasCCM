import { ExecutionCapacityService } from 'src/application/usecases/executionCapacity.service';

import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Patch,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  AreaEditGuard,
  AreaViewGuard,
} from 'src/core/guards/newPermission.guard';
import {
  ExecutionCapacityDTO,
  UpdateExecutionCapacityDTO,
} from '../dtos/executionCapacityDTO';
import { applyPartnerScope } from '../helpers/applyPartnerScope.helper';
import { AuthenticatedRequest } from '../types';

@Controller('capacidade-execucao')
export class ExecutionCapacityController {
  constructor(
    private readonly executionCapacityService: ExecutionCapacityService,
  ) {}

  @Get()
  @UseGuards(AreaViewGuard({ allowedAreas: [8, 1] }))
  async getExecutionCapacity(
    @Query()
    filters: ExecutionCapacityDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const filtersWithPermission = applyPartnerScope(filters, req);

    const [executionCapacityValues, financialValues] = await Promise.all([
      this.executionCapacityService.get(filtersWithPermission),
      this.executionCapacityService.getFinancialValue(filtersWithPermission),
    ]);

    const response = {
      financialValues,
      executionCapacityValues,
    };

    return {
      statusCode: HttpStatus.OK,
      message: 'Capacidade de execução retornada',
      data: response,
    };
  }

  @Patch()
  @UseGuards(AreaEditGuard({ allowedAreas: [8], blockPartner: true }))
  async updateExecutionCapacity(@Body() data: UpdateExecutionCapacityDTO[]) {
    await this.executionCapacityService.update(data);

    return {
      statusCode: HttpStatus.OK,
      message: 'Atualizado valores da capacidade de execução',
    };
  }
}
