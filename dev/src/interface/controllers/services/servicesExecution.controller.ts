import {
  Body,
  Controller,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';

import { FilesInterceptor } from '@nestjs/platform-express';
import { FinalizeServicesService } from 'src/application/usecases/services/finalizeServices.service';
import { AreaEditGuard } from 'src/core/guards/newPermission.guard';
import { CleanupUploadsOnErrorInterceptor } from 'src/core/interceptors/cleanupUploadsOnError.interceptor';
import { UploadSignaturePipe } from 'src/core/pipes/uploadSignature.pipe';

import {
  FinalizeServicesDTO,
  PerformServicesDTO,
} from 'src/interface/dtos/workServicesDTO';
import { AuthenticatedRequest } from 'src/interface/types';
import { DOCUMENT_UPLOAD_PRESET } from 'src/shared/upload/uploadPresets';

@Controller('servicos')
export class ServicesExecutionController {
  constructor(
    private readonly finalizeServicesService: FinalizeServicesService,
  ) {}

  @Patch('reprogramar/:id/:scheduleId')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  async reascheduleServices(
    @Param('id', ParseIntPipe) id: number,
    @Param('scheduleId', ParseIntPipe) scheduleId: number,
  ) {
    await this.finalizeServicesService.reascheduleServices(id, scheduleId);

    return {
      statusCode: HttpStatus.OK,
      message: 'Serviços reprogramados com sucesso',
    };
  }

  @Patch('finalizar/:id')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  @UseInterceptors(
    FilesInterceptor('files', DOCUMENT_UPLOAD_PRESET.maxFiles),
    CleanupUploadsOnErrorInterceptor,
  )
  async finalizeServices(
    @Param('id', ParseIntPipe) id: number,
    @Body() executionData: FinalizeServicesDTO,
    @UploadedFiles(UploadSignaturePipe) files: Express.Multer.File[],
    @Req() req: AuthenticatedRequest,
  ) {
    const userId = req.user.sub;

    const data = {
      ...executionData.data,
      userId,
      executionReportData: executionData.data.executionReport
        ? {
            ...executionData.data.executionReport,
            userId,
          }
        : undefined,
    };

    await this.finalizeServicesService.finalizeServices(id, data, files);

    return {
      statusCode: HttpStatus.OK,
      message: 'Programação Finalizada',
    };
  }

  @Patch('realizar')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  async performServices(@Body() data: PerformServicesDTO[]) {
    await this.finalizeServicesService.performServices(data);

    return {
      statusCode: HttpStatus.OK,
      message: 'Serviços realizados com sucesso',
    };
  }
}
