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

import { GoalGroupedResponse } from 'src/application/types';
import { GoalsService } from 'src/application/usecases/goals.service';
import { UsersService } from 'src/application/usecases/users.service';
import { GoalsController } from 'src/interface/controllers/goals.controller';
import type { GoalsDTO } from 'src/interface/dtos/goalsDto';
import { makeGoal } from '../../factories/goals.factory';
import { makePartnerReq, makeReq } from '../helpers/export.utils';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const PARTNER_ID = 7;

const makeFilters = (overrides: Partial<GoalsDTO> = {}): GoalsDTO =>
  ({
    idRegional: [1, 2, 3],
    idTipo: [15],
    ano: [2024],
    rda: false,
    btzero: false,
    ...overrides,
  }) as GoalsDTO;

describe('GoalsController', () => {
  let controller: GoalsController;
  let goalsService: Mocked<GoalsService>;

  beforeEach(async () => {
    goalsService = {
      getGoals: vi.fn(),
    } as unknown as Mocked<GoalsService>;

    const module = await Test.createTestingModule({
      controllers: [GoalsController],
      providers: [
        { provide: GoalsService, useValue: goalsService },
        { provide: UsersService, useValue: { findUser: vi.fn() } },
      ],
    }).compile();

    controller = module.get(GoalsController);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getGoals', () => {
    let data: GoalGroupedResponse[];

    beforeEach(() => {
      data = [makeGoal()];
      goalsService.getGoals.mockResolvedValue(data);
    });

    it('should restrict partner users to their own partner and return the goals', async () => {
      const filters = makeFilters();

      const result = await controller.getGoals(
        filters,
        makePartnerReq(PARTNER_ID),
      );

      expect(goalsService.getGoals).toHaveBeenCalledWith({
        ...filters,
        idParceira: [PARTNER_ID],
      });
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Metas trazidas com sucesso',
        data,
      });
    });

    it('should override the partner filter sent in the query for partner users', async () => {
      await controller.getGoals(
        makeFilters({ idParceira: [99] }),
        makePartnerReq(PARTNER_ID),
      );

      expect(goalsService.getGoals).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [PARTNER_ID] }),
      );
    });

    it('should not change the filters for internal users', async () => {
      const filters = makeFilters({ idParceira: [99] });

      const result = await controller.getGoals(filters, makeReq());

      expect(goalsService.getGoals).toHaveBeenCalledWith(filters);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Metas trazidas com sucesso',
        data,
      });
    });

    it('should not mutate the received filters', async () => {
      const filters = makeFilters();
      const snapshot = structuredClone(filters);

      await controller.getGoals(filters, makePartnerReq(PARTNER_ID));

      expect(filters).toEqual(snapshot);
    });

    it('should throw InternalServerErrorException when the guard did not resolve the partner scope', async () => {
      await expect(
        controller.getGoals(
          makeFilters(),
          makeReq({ partnerScope: undefined }),
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(goalsService.getGoals).not.toHaveBeenCalled();
    });

    it('should propagate service errors', async () => {
      const error = new Error('Database unavailable');
      goalsService.getGoals.mockRejectedValue(error);

      await expect(controller.getGoals(makeFilters(), makeReq())).rejects.toBe(
        error,
      );
    });
  });
});
