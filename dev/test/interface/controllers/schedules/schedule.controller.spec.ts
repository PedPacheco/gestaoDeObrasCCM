import { HttpStatus, InternalServerErrorException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mocked,
} from 'vitest';

import { UsersService } from 'src/application/usecases/users.service';
import { ExecMonitoringService } from 'src/application/usecases/works/schedule/execMonitoring.service';
import { MonthlySummaryService } from 'src/application/usecases/works/schedule/getMonthlySummary.service';
import { GetMonthlySummaryForecastService } from 'src/application/usecases/works/schedule/getMonthlySummaryForecast.service';
import { GetScheduleValuesService } from 'src/application/usecases/works/schedule/getScheduleValues.service';
import { GetTotalValuesScheduleService } from 'src/application/usecases/works/schedule/getTotalValuesSchedule.service';
import { RejectionsOfSchedulesService } from 'src/application/usecases/works/schedule/rejectionOfSchedules.service';
import { ScheduleController } from 'src/interface/controllers/schedules/schedule.controller';
import type {
  GetExecMonitoringDTO,
  GetMonthlySummaryDTO,
  GetScheduleValuesDTO,
  GetTotalValuesScheduleDTO,
} from 'src/interface/dtos/scheduleDTO'; // ajuste se algum DTO estiver noutro ficheiro
import type { AuthenticatedRequest } from 'src/interface/types';
import {
  makeExecMonitoringItem,
  makeMonthlySummary,
  makeMonthlySummaryForecast,
  makeRejection,
  makeScheduleValuesResponse,
  makeSecondMonthlySummary,
  makeSecondMonthlySummaryForecast,
  makeTotalValuesRow,
} from '../../../factories/schedule.factory';
import { makePartnerReq, makeReq } from '../../helpers/export.utils';

const PARTNER_ID = 7;

describe('ScheduleController', () => {
  let controller: ScheduleController;
  let totalValuesService: Mocked<GetTotalValuesScheduleService>;
  let scheduleValuesService: Mocked<GetScheduleValuesService>;
  let monthlySummaryService: Mocked<MonthlySummaryService>;
  let monthlySummaryForecastService: Mocked<GetMonthlySummaryForecastService>;
  let rejectionsService: Mocked<RejectionsOfSchedulesService>;
  let execMonitoringService: Mocked<ExecMonitoringService>;

  beforeEach(async () => {
    totalValuesService = {
      getTotalValues: vi.fn(),
    } as unknown as Mocked<GetTotalValuesScheduleService>;
    scheduleValuesService = {
      getValues: vi.fn(),
    } as unknown as Mocked<GetScheduleValuesService>;
    monthlySummaryService = {
      getSummary: vi.fn(),
      getSecondSummary: vi.fn(),
    } as unknown as Mocked<MonthlySummaryService>;
    monthlySummaryForecastService = {
      getSummary: vi.fn(),
      getSecondSummary: vi.fn(),
    } as unknown as Mocked<GetMonthlySummaryForecastService>;
    rejectionsService = {
      get: vi.fn(),
    } as unknown as Mocked<RejectionsOfSchedulesService>;
    execMonitoringService = {
      getData: vi.fn(),
    } as unknown as Mocked<ExecMonitoringService>;

    const module = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        {
          provide: GetTotalValuesScheduleService,
          useValue: totalValuesService,
        },
        { provide: GetScheduleValuesService, useValue: scheduleValuesService },
        { provide: MonthlySummaryService, useValue: monthlySummaryService },
        {
          provide: GetMonthlySummaryForecastService,
          useValue: monthlySummaryForecastService,
        },
        { provide: RejectionsOfSchedulesService, useValue: rejectionsService },
        { provide: ExecMonitoringService, useValue: execMonitoringService },
        { provide: UsersService, useValue: { findUser: vi.fn() } },
      ],
    }).compile();

    controller = module.get(ScheduleController);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // Endpoints restricted by partner scope
  // -------------------------------------------------------------------------
  describe.each([
    {
      method: 'getScheduleValues',
      message: 'Valores das programações retornadas com sucesso',
      makeFilters: () =>
        ({
          dataInicial: '17/05/2024',
          dataFinal: '18/05/2024',
          idRegional: [1],
          page: 0,
        }) as GetScheduleValuesDTO,
      call: (f: unknown, req: AuthenticatedRequest) =>
        controller.getScheduleValues(f as GetScheduleValuesDTO, req),
      fetchers: () => [scheduleValuesService.getValues],
      arrange: () => {
        const data = makeScheduleValuesResponse();
        scheduleValuesService.getValues.mockResolvedValue(data);
        return data;
      },
    },
    {
      method: 'getMonthlySummary',
      message: 'Resumo mensal retornado com sucesso',
      makeFilters: () =>
        ({ date: '11/2024', idRegional: [1] }) as GetMonthlySummaryDTO,
      call: (f: unknown, req: AuthenticatedRequest) =>
        controller.getMonthlySummary(f as GetMonthlySummaryDTO, req),
      fetchers: () => [
        monthlySummaryService.getSummary,
        monthlySummaryService.getSecondSummary,
      ],
      arrange: () => {
        const firstSummary = makeMonthlySummary();
        const secondSummary = makeSecondMonthlySummary();
        monthlySummaryService.getSummary.mockResolvedValue(firstSummary);
        monthlySummaryService.getSecondSummary.mockResolvedValue(secondSummary);
        return { firstSummary, secondSummary };
      },
    },
    {
      method: 'getMonthlySummaryForecast',
      message: 'Resumo mensal do Forecast retornado com sucesso',
      makeFilters: () =>
        ({ date: '11/2024', idRegional: [1] }) as GetMonthlySummaryDTO,
      call: (f: unknown, req: AuthenticatedRequest) =>
        controller.getMonthlySummaryForecast(f as GetMonthlySummaryDTO, req),
      fetchers: () => [
        monthlySummaryForecastService.getSummary,
        monthlySummaryForecastService.getSecondSummary,
      ],
      arrange: () => {
        const firstSummary = makeMonthlySummaryForecast();
        const secondSummary = makeSecondMonthlySummaryForecast();
        monthlySummaryForecastService.getSummary.mockResolvedValue(
          firstSummary,
        );
        monthlySummaryForecastService.getSecondSummary.mockResolvedValue(
          secondSummary,
        );
        return { firstSummary, secondSummary };
      },
    },
    {
      method: 'getExecMonitoring',
      message: 'Acompanhamento mensal retornado com sucesso',
      makeFilters: () =>
        ({
          dataInicial: '01/04/2026',
          dataFinal: '30/04/2026',
        }) as GetExecMonitoringDTO,
      call: (f: unknown, req: AuthenticatedRequest) =>
        controller.getExecMonitoring(f as GetExecMonitoringDTO, req),
      fetchers: () => [execMonitoringService.getData],
      arrange: () => {
        const data = [makeExecMonitoringItem()];
        execMonitoringService.getData.mockResolvedValue(data);
        return data;
      },
    },
  ])('$method', ({ message, makeFilters, call, fetchers, arrange }) => {
    let expectedData: unknown;

    beforeEach(() => {
      expectedData = arrange();
    });

    it('should restrict partner users to their own partner and return the data', async () => {
      const filters = makeFilters();

      const result = await call(filters, makePartnerReq(PARTNER_ID));

      for (const fetch of fetchers()) {
        expect(fetch).toHaveBeenCalledWith({
          ...filters,
          idParceira: [PARTNER_ID],
        });
      }
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message,
        data: expectedData,
      });
    });

    it('should override the partner filter sent in the query for partner users', async () => {
      await call(
        { ...makeFilters(), idParceira: [99] },
        makePartnerReq(PARTNER_ID),
      );

      for (const fetch of fetchers()) {
        expect(fetch).toHaveBeenCalledWith(
          expect.objectContaining({ idParceira: [PARTNER_ID] }),
        );
      }
    });

    it('should not change the filters for internal users', async () => {
      const filters = { ...makeFilters(), idParceira: [99] };

      const result = await call(filters, makeReq());

      for (const fetch of fetchers()) {
        expect(fetch).toHaveBeenCalledWith(filters);
      }
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message,
        data: expectedData,
      });
    });

    it('should not mutate the received filters', async () => {
      const filters = makeFilters();
      const snapshot = structuredClone(filters);

      await call(filters, makePartnerReq(PARTNER_ID));

      expect(filters).toEqual(snapshot);
    });

    it('should throw InternalServerErrorException when the guard did not resolve the partner scope', async () => {
      await expect(
        call(makeFilters(), makeReq({ partnerScope: undefined })),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      for (const fetch of fetchers()) {
        expect(fetch).not.toHaveBeenCalled();
      }
    });

    it('should propagate service errors', async () => {
      const error = new Error('Database unavailable');
      fetchers()[0].mockRejectedValue(error as never);

      await expect(call(makeFilters(), makeReq())).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // getTotalValues (blockPartner: no partner scope applied)
  // -------------------------------------------------------------------------
  describe('getTotalValues', () => {
    it('should forward the filters unchanged and return the totals', async () => {
      const filters = {
        idRegional: [1],
        idParceira: [1],
        ano: 2024,
      } as GetTotalValuesScheduleDTO;
      const data = [makeTotalValuesRow()];
      totalValuesService.getTotalValues.mockResolvedValue(data);

      const result = await controller.getTotalValues(filters);

      expect(totalValuesService.getTotalValues).toHaveBeenCalledWith(filters);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Todas as obras retornadas com sucesso',
        data,
      });
    });
  });

  // -------------------------------------------------------------------------
  // GetRejectionsOfSchedules
  // -------------------------------------------------------------------------
  describe('GetRejectionsOfSchedules', () => {
    it('should fetch the rejections of the given schedule and return them', async () => {
      const data = [makeRejection()];
      rejectionsService.get.mockResolvedValue(data);

      const result = await controller.GetRejectionsOfSchedules(1);

      expect(rejectionsService.get).toHaveBeenCalledWith(1);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Retornados as reprovações das programções',
        data,
      });
    });
  });
});
