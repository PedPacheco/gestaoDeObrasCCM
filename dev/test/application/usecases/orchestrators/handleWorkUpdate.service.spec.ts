import { HandleWorkUpdateService } from 'src/application/usecases/orchestrators/handleWorkUpdate.service';

import { STATUS_FLOW_REPOSITORY } from 'src/domain/contracts/IStatusFlowRepository';
import { PrismaService } from 'src/infra/prisma/prisma.service';
import { UpdateWorkDTO } from 'src/interface/dtos/worksDto';

import { BadGatewayException, BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import moment from 'moment';
import { GetWorkDetailsService } from 'src/application/usecases/works/management/getWorkDetails.service';
import { SuspensionWorkService } from 'src/application/usecases/works/management/suspensionWork.service';
import { UpdateWorkService } from 'src/application/usecases/works/management/updateWork.service';
import { TipoUsuario } from 'src/domain/entities/user.entity';

describe('HandleWorkUpdateService', () => {
  let service: HandleWorkUpdateService;

  const mockPrisma = {
    $transaction: vi.fn(),
  };

  const mockUpdateWorkService = {
    update: vi.fn(),
  };

  const mockStatusFlowRepository = {
    updateStatusWorks: vi.fn(),
    updateScheduleStatus: vi.fn(),
  };

  const mockSuspensionWorkService = {
    createSuspension: vi.fn(),
  };

  const mockGetDetailsService = {
    get: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HandleWorkUpdateService,
        { provide: PrismaService, useValue: mockPrisma },
        {
          provide: UpdateWorkService,
          useValue: mockUpdateWorkService,
        },
        {
          provide: STATUS_FLOW_REPOSITORY,
          useValue: mockStatusFlowRepository,
        },
        { provide: SuspensionWorkService, useValue: mockSuspensionWorkService },
        { provide: GetWorkDetailsService, useValue: mockGetDetailsService },
      ],
    }).compile();

    service = module.get<HandleWorkUpdateService>(HandleWorkUpdateService);

    vi.useFakeTimers().setSystemTime(new Date('2026-09-16T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  describe('update', () => {
    it('should add schedule and update work status within a transaction', async () => {
      const data: UpdateWorkDTO = {
        id_status: 2,
        id_turma: 4,
        data_empreitamento: new Date('2025-06-09T00:00:00.000Z'),
      };

      mockGetDetailsService.get.mockResolvedValue({ id_status: 42, id: 1 });

      mockPrisma.$transaction.mockImplementation(async (cb) => cb({}));

      await service.update(data, 1, {
        partnerId: 5,
        userType: TipoUsuario.INTERNO,
      });

      expect(mockUpdateWorkService.update).toHaveBeenCalledWith(
        data,
        1,
        expect.any(Object),
      );
      expect(mockStatusFlowRepository.updateStatusWorks).toHaveBeenCalledWith(
        45,
        1,
        expect.any(Object),
      );
    });

    it('should set data_empreitamento with current UTC date when not provided and status is 42', async () => {
      const data: UpdateWorkDTO = {
        id_status: 45,
        id_turma: 4,
      };

      mockGetDetailsService.get.mockResolvedValue({
        id_status: 42,
        id: 1,
        data_empreitamento: null,
      });

      mockPrisma.$transaction.mockImplementation(async (cb) => cb({}));

      const expectedDate = moment.utc().startOf('day').toDate();

      await service.update(data, 1, {
        partnerId: 5,
        userType: TipoUsuario.INTERNO,
      });

      expect(data.data_empreitamento).toEqual(expectedDate);

      expect(mockUpdateWorkService.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data_empreitamento: expectedDate,
        }),
        1,
        expect.any(Object),
      );

      expect(mockStatusFlowRepository.updateStatusWorks).toHaveBeenCalledWith(
        45,
        1,
        expect.any(Object),
      );
    });

    it('should throw BadRequestException when work status is restricted and user has permission flag set', async () => {
      const data: UpdateWorkDTO = {
        id_status: 42,
        id_turma: 4,
        data_empreitamento: null,
      };

      mockGetDetailsService.get.mockResolvedValue({ id_status: 42, id: 1 });

      mockUpdateWorkService.update.mockResolvedValue({});

      await expect(
        service.update(data, 1, {
          partnerId: 5,
          userType: TipoUsuario.PARCEIRA,
        }),
      ).rejects.toThrow(
        new BadRequestException(
          'Usuário não tem permissão para atualizar essa obra',
        ),
      );

      expect(mockUpdateWorkService.update).not.toHaveBeenCalled();
    });

    it('should throw BadGatwayException when work not found', async () => {
      const data: UpdateWorkDTO = {
        id_status: 42,
        id_turma: 4,
        data_empreitamento: new Date('2025-06-09T00:00:00.000Z'),
      };

      mockGetDetailsService.get.mockResolvedValue({});

      mockUpdateWorkService.update.mockResolvedValue({});

      await expect(
        service.update(data, 1, {
          partnerId: 5,
          userType: TipoUsuario.INTERNO,
        }),
      ).rejects.toThrow(new BadGatewayException('Obra não foi encontrada'));

      expect(mockUpdateWorkService.update).not.toHaveBeenCalled();
    });

    it('not should StatusFlowRepository if id_status not 42', async () => {
      const data: UpdateWorkDTO = {
        id_status: 2,
        id_turma: 4,
        data_empreitamento: new Date('2025-06-09T00:00:00.000Z'),
      };

      mockGetDetailsService.get.mockResolvedValue({ id_status: 40, id: 1 });

      mockPrisma.$transaction.mockImplementation(async (cb) => cb({}));

      await service.update(data, 1, {
        partnerId: 5,
        userType: TipoUsuario.INTERNO,
      });

      expect(mockStatusFlowRepository.updateStatusWorks).not.toHaveBeenCalled();
    });

    it('should call suspensionWorkService if id_status equal 4', async () => {
      const data: UpdateWorkDTO = {
        id_status: 4,
        id_turma: 4,
        data_empreitamento: new Date('2025-06-09T00:00:00.000Z'),
        reasonSuspension: 'Obra suspensa',
      };

      mockGetDetailsService.get.mockResolvedValue({ id_status: 40, id: 1 });

      mockPrisma.$transaction.mockImplementation(async (cb) => cb({}));

      await service.update(data, 1, {
        partnerId: 5,
        userType: TipoUsuario.INTERNO,
      });

      expect(mockSuspensionWorkService.createSuspension).toHaveBeenCalledWith(
        1,
        'Obra suspensa',
      );
    });
  });
});
