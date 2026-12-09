import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ExecutionReportService } from 'src/application/usecases/executionReport.service';
import { HandleAddScheduleService } from 'src/application/usecases/orchestrators/handleAddSchedule.service';
import { HandleSchedulesUpdateService } from 'src/application/usecases/orchestrators/handleSchedulesUpdate.service';
import { UsersService } from 'src/application/usecases/users.service';
import { DeleteSchedulesService } from 'src/application/usecases/works/schedule/deleteSchedules.service';
import { UpdateSchedulesService } from 'src/application/usecases/works/schedule/updateSchedules.service';
import { ValidateConfirmAndRejectSchedulesService } from 'src/application/usecases/works/schedule/validateAndConfirmSchedules.service';
import { SchedulesActionsController } from 'src/interface/controllers/schedules/schedulesActions.controller';
import { SchedulesDataDTO } from 'src/interface/dtos/scheduleDTO';

import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { ForecastSnapshotService } from 'src/application/usecases/forecastSnapshot.service';
import {
  mockNewUpdateSchedulesService,
  mockUpdateSchedulesController,
} from '../../../mocks/schedules/mockUpdateSchedules';
import { makeReq } from '../../helpers/export.utils';

describe('ScheduleActionsController', () => {
  let scheduleActionsController: SchedulesActionsController;
  let handleSchedulesUpdateService: HandleSchedulesUpdateService;
  let deleteSchedulesService: DeleteSchedulesService;
  let handleAddScheduleService: HandleAddScheduleService;
  let validateConfirmAndRejectSchedulesService: ValidateConfirmAndRejectSchedulesService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      controllers: [SchedulesActionsController],
      providers: [
        { provide: HandleAddScheduleService, useValue: { add: vi.fn() } },
        { provide: UpdateSchedulesService, useValue: { update: vi.fn() } },
        { provide: DeleteSchedulesService, useValue: { delete: vi.fn() } },
        { provide: UsersService, useValue: { findUser: vi.fn() } },
        { provide: ExecutionReportService, useValue: { create: vi.fn() } },
        {
          provide: HandleAddScheduleService,
          useValue: { add: vi.fn(), newAdd: vi.fn() },
        },
        {
          provide: ValidateConfirmAndRejectSchedulesService,
          useValue: {
            validate: vi.fn(),
            confirm: vi.fn(),
            reject: vi.fn(),
          },
        },
        {
          provide: HandleSchedulesUpdateService,
          useValue: { newUpdate: vi.fn(), oldUpdate: vi.fn() },
        },
        {
          provide: ForecastSnapshotService,
          useValue: { execute: vi.fn() },
        },
      ],
    }).compile();

    scheduleActionsController = module.get<SchedulesActionsController>(
      SchedulesActionsController,
    );
    handleAddScheduleService = module.get<HandleAddScheduleService>(
      HandleAddScheduleService,
    );
    handleSchedulesUpdateService = module.get<HandleSchedulesUpdateService>(
      HandleSchedulesUpdateService,
    );
    deleteSchedulesService = module.get<DeleteSchedulesService>(
      DeleteSchedulesService,
    );
    validateConfirmAndRejectSchedulesService =
      module.get<ValidateConfirmAndRejectSchedulesService>(
        ValidateConfirmAndRejectSchedulesService,
      );
  });

  it('Should be defined', () => {
    expect(SchedulesActionsController).toBeDefined();
  });

  it('Should call newAddSchedules and return message', async () => {
    vi.spyOn(handleAddScheduleService, 'newAdd').mockResolvedValue(1);

    const date = new Date('2025-06-10T00:00:00.000Z');

    const result = await scheduleActionsController.newAddSchedules(
      {
        schedule: {
          workId: 3146044,
          dataProg: date,
          startTime: '08:00',
          finishTime: '07:00',
          serviceType: 'Inspeção Elétrica',
          prog: 100,
          idProgRestriction1: 1,
          idProgRestriction2: 1,
        },
        services: [
          {
            id: 1,
            idTeam: 1,
            operation: 'instalação',
            point: 'P1',
            prog: 1,
            type: 'M',
          },
        ],
      },
      makeReq(),
    );

    expect(result).toEqual({
      data: 1,
      statusCode: HttpStatus.CREATED,
      message: 'Programação inserida com sucesso',
    });
    expect(handleAddScheduleService.newAdd).toHaveBeenCalledWith({
      schedule: {
        workId: 3146044,
        dataProg: date,
        startTime: '08:00',
        finishTime: '07:00',
        serviceType: 'Inspeção Elétrica',
        prog: 100,
        idProgRestriction1: 1,
        idProgRestriction2: 1,
        userId: 1,
      },
      services: [
        {
          id: 1,
          idTeam: 1,
          operation: 'instalação',
          point: 'P1',
          prog: 1,
          type: 'M',
        },
      ],
    });
  });

  it('Should call addSchedules and return message', async () => {
    vi.spyOn(handleAddScheduleService, 'add').mockResolvedValue();

    const date = new Date('2025-06-10T00:00:00.000Z');

    const result = await scheduleActionsController.addSchedules(
      {
        workId: 3146044,
        dataProg: date,
        startTime: '08:00',
        finishTime: '07:00',
        serviceType: 'Inspeção Elétrica',
        prog: 100,
        idProgRestriction1: 1,
        idProgRestriction2: 1,
      },
      makeReq(),
    );

    expect(result).toEqual({
      statusCode: HttpStatus.CREATED,
      message: 'Programação inserida com sucesso',
    });
    expect(handleAddScheduleService.add).toHaveBeenCalledWith({
      workId: 3146044,
      dataProg: date,
      startTime: '08:00',
      finishTime: '07:00',
      serviceType: 'Inspeção Elétrica',
      prog: 100,
      idProgRestriction1: 1,
      idProgRestriction2: 1,
      userId: 1,
    });
  });

  describe('oldUpdateSchedules', () => {
    it('Should call updateSchedules and return message', async () => {
      vi.spyOn(handleSchedulesUpdateService, 'oldUpdate').mockResolvedValue();

      const result = await scheduleActionsController.oldUpdateSchedules(
        1,
        [],
        mockUpdateSchedulesController,
        makeReq(),
      );

      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Atualização da programação feita com sucesso',
      });
      expect(handleSchedulesUpdateService.oldUpdate).toHaveBeenCalledWith(
        {
          updateData: {
            id: 1,
            userId: 1,
            ...mockUpdateSchedulesController.updateData,
          },
          executionReportData: {
            userId: 1,
            ...mockUpdateSchedulesController.executionReportData,
          },
        },
        { partnerId: undefined, userType: 'INTERNO' },
        [],
      );
    });

    it('Should call update method and return correct data', async () => {
      vi.spyOn(handleSchedulesUpdateService, 'oldUpdate').mockResolvedValue();

      const result = await scheduleActionsController.oldUpdateSchedules(
        1,
        [],
        mockUpdateSchedulesController,
        makeReq(),
      );

      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Atualização da programação feita com sucesso',
      });
      expect(handleSchedulesUpdateService.oldUpdate).toHaveBeenCalledWith(
        {
          updateData: {
            id: 1,
            userId: 1,
            ...mockUpdateSchedulesController.updateData,
          },
          executionReportData: {
            userId: 1,
            ...mockUpdateSchedulesController.executionReportData,
          },
        },
        { partnerId: undefined, userType: 'INTERNO' },
        [],
      );
    });
  });

  describe('newUpdateSchedules', () => {
    it('Should call updateSchedules and return message', async () => {
      vi.spyOn(handleSchedulesUpdateService, 'newUpdate').mockResolvedValue();

      const result = await scheduleActionsController.updateSchedules(
        1,
        mockNewUpdateSchedulesService,
        makeReq(),
      );

      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Atualização da programação feita com sucesso',
      });
      expect(handleSchedulesUpdateService.newUpdate).toHaveBeenCalledWith(
        {
          id: 1,
          userId: 1,
          ...mockNewUpdateSchedulesService,
        },
        { partnerId: undefined, userType: 'INTERNO' },
      );
    });

    it('Should call update method and return correct data', async () => {
      vi.spyOn(handleSchedulesUpdateService, 'newUpdate').mockResolvedValue();

      const result = await scheduleActionsController.updateSchedules(
        1,
        mockNewUpdateSchedulesService,
        makeReq(),
      );

      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Atualização da programação feita com sucesso',
      });
      expect(handleSchedulesUpdateService.newUpdate).toHaveBeenCalledWith(
        {
          id: 1,
          userId: 1,
          ...mockNewUpdateSchedulesService,
        },
        { partnerId: undefined, userType: 'INTERNO' },
      );
    });
  });

  it('Should call deleteSchedules and return message', async () => {
    vi.spyOn(deleteSchedulesService, 'delete').mockResolvedValue();

    const result = await scheduleActionsController.deleteSchedules(1);

    expect(result).toEqual({
      statusCode: HttpStatus.OK,
      message: 'Programação excluída com sucesso',
    });
    expect(deleteSchedulesService.delete).toHaveBeenCalledWith(1);
  });

  it('should call validate and return message', async () => {
    vi.spyOn(
      validateConfirmAndRejectSchedulesService,
      'validate',
    ).mockResolvedValue();

    const result = await scheduleActionsController.validateSchedules([
      { id: 2, validate: true },
    ]);

    expect(result).toEqual({
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programações validadas com sucesso',
    });
    expect(
      validateConfirmAndRejectSchedulesService.validate,
    ).toHaveBeenCalledTimes(1);
  });

  it('should call confirm and return message', async () => {
    vi.spyOn(
      validateConfirmAndRejectSchedulesService,
      'confirm',
    ).mockResolvedValue();

    const result = await scheduleActionsController.confirmSchedules([
      { id: 2, confirm: true },
    ]);

    expect(result).toEqual({
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programações confirmadas com sucesso',
    });
    expect(
      validateConfirmAndRejectSchedulesService.confirm,
    ).toHaveBeenCalledTimes(1);
  });

  it('should call reject and return message', async () => {
    vi.spyOn(
      validateConfirmAndRejectSchedulesService,
      'reject',
    ).mockResolvedValue();

    const result = await scheduleActionsController.rejectSchedules([
      {
        id: 2,
        reject: true,
        reason: '',
        description: '',
      },
    ]);

    expect(result).toEqual({
      statusCode: HttpStatus.NO_CONTENT,
      message: 'Programação reprovada com sucesso',
    });
    expect(
      validateConfirmAndRejectSchedulesService.reject,
    ).toHaveBeenCalledTimes(1);
  });

  describe('DTO Validation', () => {
    it('should pass validation with correct values', async () => {
      const payload = {
        workId: 1,
        dataProg: new Date(),
        startTime: '08:00',
        finishTime: '10:00',
        prog: 50,
        idProgRestriction1: 1,
        idProgRestriction2: 1,
        userId: 1,
      };

      const dto = plainToInstance(SchedulesDataDTO, payload);
      const errors = await validate(dto);

      expect(errors.length).toBe(0);
    });

    it('Should convert string to Date using class-transformer in SchedulesDataDTO', () => {
      const input = {
        workId: 1,
        dataProg: '2025-06-10',
        startTime: '08:00',
        finishTime: '09:00',
        serviceType: 'Inspeção',
        prog: 1,
        idProgRestriction1: 1,
        idProgRestriction2: 1,
        userId: 1,
      };

      const dtoAdd = plainToInstance(SchedulesDataDTO, input);

      expect(dtoAdd.dataProg).toBeInstanceOf(Date);
      expect(dtoAdd.dataProg.toISOString().startsWith('2025-06-10')).toBe(true);
    });
  });
});
