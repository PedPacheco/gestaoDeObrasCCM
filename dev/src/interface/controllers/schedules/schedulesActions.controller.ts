import { HandleAddScheduleService } from 'src/application/usecases/orchestrators/handleAddSchedule.service';
import { HandleSchedulesUpdateService } from 'src/application/usecases/orchestrators/handleSchedulesUpdate.service';
import { DeleteSchedulesService } from 'src/application/usecases/works/schedule/deleteSchedules.service';
import { ValidateConfirmAndRejectSchedulesService } from 'src/application/usecases/works/schedule/validateAndConfirmSchedules.service';
import { AreaEditGuard } from 'src/core/guards/newPermission.guard';
import {
  ConfirmSchedulesDTO,
  CreateScheduleWithServicesDTO,
  NewSchedulesDataDTO,
  RejectScheduleDTO,
  SchedulesDataDTO,
  UpdateSchedulesDataDTO,
  ValidateSchedulesDTO,
} from 'src/interface/dtos/scheduleDTO';

import {
  Body,
  Controller,
  Delete,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { CleanupUploadsOnErrorInterceptor } from 'src/core/interceptors/cleanupUploadsOnError.interceptor';
import { UploadSignaturePipe } from 'src/core/pipes/uploadSignature.pipe';
import { AuthenticatedRequest } from 'src/interface/types';
import { DOCUMENT_UPLOAD_PRESET } from 'src/shared/upload/uploadPresets';

@Controller('programacao')
export class SchedulesActionsController {
  constructor(
    private handleAddScheduleService: HandleAddScheduleService,
    private handleSchedulesUpdateService: HandleSchedulesUpdateService,
    private deleteSchedulesService: DeleteSchedulesService,
    private validateConfirmAndRejectSchedulesService: ValidateConfirmAndRejectSchedulesService,
  ) {}

  @Post()
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  async addSchedules(
    @Body() schedulesData: SchedulesDataDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const userId = req.user.sub;

    const data = { ...schedulesData, userId };

    const id = await this.handleAddScheduleService.add(data);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Programação inserida com sucesso',
      data: id,
    };
  }

  @Post('ponto-a-ponto')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  async newAddSchedules(
    @Body() schedulesData: CreateScheduleWithServicesDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const userId = req.user.sub;

    const data = {
      ...schedulesData,
      schedule: {
        ...schedulesData.schedule,
        userId,
      },
    };

    const id = await this.handleAddScheduleService.newAdd(data);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Programação inserida com sucesso',
      data: id,
    };
  }

  @Delete(':id')
  @UseGuards(AreaEditGuard({ allowedAreas: [8], blockPartner: true }))
  async deleteSchedules(@Param('id', ParseIntPipe) id: number) {
    await this.deleteSchedulesService.delete(id);

    return {
      statusCode: HttpStatus.OK,
      message: 'Programação excluída com sucesso',
    };
  }

  @Patch('validar')
  @UseGuards(AreaEditGuard({ allowedAreas: [8], blockPartner: true }))
  async validateSchedules(@Body() data: ValidateSchedulesDTO[]) {
    await this.validateConfirmAndRejectSchedulesService.validate(data);

    return {
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programações validadas com sucesso',
    };
  }

  @Patch('confirmar')
  @UseGuards(AreaEditGuard({ allowedAreas: [8], blockPartner: true }))
  async confirmSchedules(@Body() id: ConfirmSchedulesDTO[]) {
    await this.validateConfirmAndRejectSchedulesService.confirm(id);

    return {
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programações confirmadas com sucesso',
    };
  }

  @Patch('reprovar')
  @UseGuards(AreaEditGuard({ allowedAreas: [8], blockPartner: true }))
  async rejectSchedules(@Body() data: RejectScheduleDTO[]) {
    await this.validateConfirmAndRejectSchedulesService.reject(data);

    return {
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programação reprovada com sucesso',
    };
  }

  @Patch(':id/ponto-a-ponto')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  async updateSchedules(
    @Param('id', ParseIntPipe) id: number,
    @Body() schedulesData: NewSchedulesDataDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const { userType, partnerId, sub } = req.user;

    const data = { id, userId: sub, ...schedulesData };

    await this.handleSchedulesUpdateService.newUpdate(data, {
      userType,
      partnerId,
    });

    return {
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Atualização da programação feita com sucesso',
    };
  }

  @Patch(':id')
  @UseGuards(AreaEditGuard({ allowedAreas: [8] }))
  @UseInterceptors(
    FilesInterceptor('files', DOCUMENT_UPLOAD_PRESET.maxFiles),
    CleanupUploadsOnErrorInterceptor,
  )
  async oldUpdateSchedules(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFiles(UploadSignaturePipe) files: Express.Multer.File[],
    @Body() schedulesData: UpdateSchedulesDataDTO,
    @Req() req: AuthenticatedRequest,
  ) {
    const { userType, partnerId, sub } = req.user;

    const data = {
      updateData: { id, userId: sub, ...schedulesData.updateData },
      ...(schedulesData.executionReportData && {
        executionReportData: {
          ...schedulesData.executionReportData,
          userId: sub,
        },
      }),
    };

    await this.handleSchedulesUpdateService.oldUpdate(
      data,
      {
        userType,
        partnerId,
      },
      files,
    );

    return {
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Atualização da programação feita com sucesso',
    };
  }
}
