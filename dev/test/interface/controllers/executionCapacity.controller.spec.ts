import { ExecutionCapacityService } from 'src/application/usecases/executionCapacity.service';
import { ExecutionCapacityController } from 'src/interface/controllers/executionCapacity.controller';

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionCapacityFinancialValueOutput } from 'src/application/types';
import { UsersService } from 'src/application/usecases/users.service';
import { makeReq } from '../helpers/export.utils';

describe('ExecutionReportController', () => {
  let controller: ExecutionCapacityController;
  let service: ExecutionCapacityService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExecutionCapacityController],
      providers: [
        { provide: UsersService, useValue: { findUser: vi.fn() } },
        {
          provide: ExecutionCapacityService,
          useValue: {
            get: vi.fn(),
            getFinancialValue: vi.fn(),
            update: vi.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<ExecutionCapacityController>(
      ExecutionCapacityController,
    );
    service = module.get<ExecutionCapacityService>(ExecutionCapacityService);
  });

  describe('getExecutionCapacity', () => {
    it('Should call getExecutionCapacity service method and return a successful response with the expected structure', async () => {
      const mockFinancialValues: ExecutionCapacityFinancialValueOutput[] = [
        {
          ano: 2025,
          regional: 'Sjc',
          parceira: 'Engelmig',
          total_rfp: 5,
          jan: 0,
          fev: 0,
          mar: 0,
          abr: 0,
          mai: 0,
          jun: 0,
          jul: 0,
          ago: 0,
          set: 0,
          out: 0,
          nov: 0,
          dez: 0,
        },
      ];

      vi.spyOn(service, 'get').mockResolvedValue([]);
      vi.spyOn(service, 'getFinancialValue').mockResolvedValue(
        mockFinancialValues,
      );

      const result = await controller.getExecutionCapacity(
        {
          ano: '2025',
          idParceira: [1],
          idRegional: [1],
        },
        makeReq(),
      );

      expect(service.get).toHaveBeenCalledWith({
        ano: '2025',
        idParceira: [1],
        idRegional: [1],
      });
      expect(result).toEqual({
        data: {
          financialValues: mockFinancialValues,
          executionCapacityValues: [],
        },
        message: 'Capacidade de execução retornada',
        statusCode: 200,
      });
    });

    it('Should call getExecutionCapacity service method and return a successful response with the expected structure', async () => {
      const mockFinancialValues: ExecutionCapacityFinancialValueOutput[] = [
        {
          ano: 2025,
          regional: 'Sjc',
          parceira: 'Engelmig',
          total_rfp: 10,
          jan: 0,
          fev: 0,
          mar: 0,
          abr: 0,
          mai: 0,
          jun: 0,
          jul: 0,
          ago: 0,
          set: 0,
          out: 0,
          nov: 0,
          dez: 0,
        },
      ];

      vi.spyOn(service, 'get').mockResolvedValue([]);
      vi.spyOn(service, 'getFinancialValue').mockResolvedValue(
        mockFinancialValues,
      );

      const result = await controller.getExecutionCapacity(
        {
          ano: '2025',
          idParceira: [1],
          idRegional: [1],
        },
        makeReq(),
      );

      expect(service.get).toHaveBeenCalledWith({
        ano: '2025',
        idParceira: [1],
        idRegional: [1],
      });
      expect(result).toEqual({
        data: {
          financialValues: mockFinancialValues,
          executionCapacityValues: [],
        },
        message: 'Capacidade de execução retornada',
        statusCode: 200,
      });
    });
  });

  describe('updateExecutionCapacity', () => {
    it('Should call updateExecutionCapacity service method and return a successful response with the expected structure', async () => {
      vi.spyOn(service, 'update').mockResolvedValue(undefined);

      const result = await controller.updateExecutionCapacity([
        { id: 1, jan: 3 },
      ]);

      expect(service.update).toHaveBeenCalledWith([{ id: 1, jan: 3 }]);
      expect(result).toEqual({
        message: 'Atualizado valores da capacidade de execução',
        statusCode: 200,
      });
    });
  });
});
