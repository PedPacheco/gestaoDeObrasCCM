import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UsersService } from 'src/application/usecases/users.service';
import { GetAllWorksService } from 'src/application/usecases/works/management/getAllWorks.service';
import { GetCompletedWorksService } from 'src/application/usecases/works/management/getCompletedWorks.service';
import { GetWorkDetailsService } from 'src/application/usecases/works/management/getWorkDetails.service';
import { GetWorksInPortfolioService } from 'src/application/usecases/works/management/getWorksInPortfolio.service';
import { WorksController } from 'src/interface/controllers/works/works.controller';
import {
  GetAllWorksDTO,
  GetWorksDTO,
  UpdateWorkDTO,
} from 'src/interface/dtos/worksDto';

import {
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { TipoUsuario } from 'src/domain/entities/user.entity';
import {
  AuthenticatedRequest,
  JwtPayload,
  PartnerScope,
} from 'src/interface/types';
import { Mocked } from 'vitest';
import {
  mockAllWorks,
  mockResponseDetails,
  mockWorksInPortfolio,
} from '../../../mocks/mockWorksController';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const buildRequest = (
  user: Partial<JwtPayload>,
  partnerScope?: PartnerScope,
): AuthenticatedRequest =>
  ({ user, partnerScope }) as unknown as AuthenticatedRequest;

const partnerReq = buildRequest(
  { userType: TipoUsuario.PARCEIRA, partnerId: 10 },
  { idParceira: [10] },
);

// partnerId = 1 ("NÃO DEFINIDO"): internos não devem ser restringidos
const internalReq = buildRequest(
  { userType: TipoUsuario.INTERNO, partnerId: 1 },
  {},
);

// Pedido que não passou pelo AreaViewGuard
const unguardedReq = buildRequest({ userType: TipoUsuario.INTERNO });

const makeFilters = (overrides: Partial<GetWorksDTO> = {}): GetWorksDTO => ({
  idCircuito: undefined,
  idConjunto: undefined,
  idEmpreendimento: undefined,
  ovnota: undefined,
  idGrupo: undefined,
  idMunicipio: undefined,
  idParceira: undefined,
  idRegional: [1],
  idStatus: undefined,
  idTipo: undefined,
  page: 1,
  dataInicial: '01/10/2024',
  dataFinal: '02/10/2024',
  ...overrides,
});

describe('WorksController', () => {
  let worksController: WorksController;
  let getAllWorksService: Mocked<GetAllWorksService>;
  let getCompletedWorksService: Mocked<GetCompletedWorksService>;
  let getWorksInPortfolio: Mocked<GetWorksInPortfolioService>;
  let getWorkDetailsService: Mocked<GetWorkDetailsService>;

  beforeEach(async () => {
    getAllWorksService = {
      getAllWorks: vi.fn().mockResolvedValue(mockAllWorks),
    } as unknown as Mocked<GetAllWorksService>;

    getCompletedWorksService = {
      getCompletedWorks: vi.fn().mockResolvedValue(mockWorksInPortfolio),
    } as unknown as Mocked<GetCompletedWorksService>;

    getWorksInPortfolio = {
      getWorksInPortfolio: vi.fn().mockResolvedValue(mockWorksInPortfolio),
    } as unknown as Mocked<GetWorksInPortfolioService>;

    getWorkDetailsService = {
      get: vi.fn().mockResolvedValue(mockResponseDetails),
    } as unknown as Mocked<GetWorkDetailsService>;

    const module = await Test.createTestingModule({
      controllers: [WorksController],
      providers: [
        { provide: GetAllWorksService, useValue: getAllWorksService },
        {
          provide: GetCompletedWorksService,
          useValue: getCompletedWorksService,
        },
        { provide: GetWorksInPortfolioService, useValue: getWorksInPortfolio },
        { provide: GetWorkDetailsService, useValue: getWorkDetailsService },
        { provide: UsersService, useValue: { findUser: vi.fn() } },
      ],
    }).compile();

    worksController = module.get(WorksController);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });
  it('Should be defined', () => {
    expect(worksController).toBeDefined();
  });

  describe.each([
    {
      method: 'getAllWorks',
      call: (dto: GetWorksDTO, req: AuthenticatedRequest) =>
        worksController.getAllWorks(dto as never, req),
      service: () => getAllWorksService.getAllWorks,
      message: 'Todas as obras retornadas com sucesso',
      data: () => mockAllWorks,
    },
    {
      method: 'GetCompletedWorks',
      call: (dto: GetWorksDTO, req: AuthenticatedRequest) =>
        worksController.GetCompletedWorks(dto, req),
      service: () => getCompletedWorksService.getCompletedWorks,
      message: 'Obras em executadas retornadas com sucesso',
      data: () => mockWorksInPortfolio,
    },
    {
      method: 'getWorksInPortfolio',
      call: (dto: GetWorksDTO, req: AuthenticatedRequest) =>
        worksController.getWorksInPortfolio(dto, req),
      service: () => getWorksInPortfolio.getWorksInPortfolio,
      message: 'Obras em carteira retornadas com sucesso',
      data: () => mockWorksInPortfolio,
    },
  ])('$method', ({ call, service, message, data }) => {
    it('should restrict partner users to their partner and flag insufficient permission', async () => {
      const filters = makeFilters();

      const result = await call(filters, partnerReq);

      expect(service()).toHaveBeenCalledWith({
        ...filters,
        idParceira: [10],
        insufficientPermission: true,
      });
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message,
        data: data(),
      });
    });

    it('should override the partner filter sent in the query for partner users', async () => {
      const filters = makeFilters({ idParceira: [99] });

      await call(filters, partnerReq);

      expect(service()).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [10] }),
      );
    });

    it('should not change the filters for internal users', async () => {
      const filters = makeFilters({ idParceira: [99] });

      const result = await call(filters, internalReq);

      expect(service()).toHaveBeenCalledWith(filters);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message,
        data: data(),
      });
    });

    it('should not mutate the received filters', async () => {
      const filters = makeFilters();
      const snapshot = structuredClone(filters);

      await call(filters, partnerReq);

      expect(filters).toEqual(snapshot);
    });

    it('should throw InternalServerErrorException when the partner scope was not resolved by the guard', async () => {
      await expect(call(makeFilters(), unguardedReq)).rejects.toBeInstanceOf(
        InternalServerErrorException,
      );
      expect(service()).not.toHaveBeenCalled();
    });
  });

  describe('getWorkDetails', () => {
    const workId = 1;

    it('should pass the requester access context for partner users', async () => {
      await worksController.getWorkDetails(workId, partnerReq);

      expect(getWorkDetailsService.get).toHaveBeenCalledWith(workId, {
        userType: TipoUsuario.PARCEIRA,
        partnerId: 10,
      });
    });

    it('should pass the requester access context for internal users', async () => {
      await worksController.getWorkDetails(workId, internalReq);

      expect(getWorkDetailsService.get).toHaveBeenCalledWith(workId, {
        userType: TipoUsuario.INTERNO,
        partnerId: 1,
      });
    });

    it('should return the work details with the correct format', async () => {
      const result = await worksController.getWorkDetails(workId, internalReq);

      expect(result).toMatchObject({
        statusCode: HttpStatus.OK,
        data: mockResponseDetails,
      });
    });

    it('should propagate NotFoundException from the service', async () => {
      getWorkDetailsService.get.mockRejectedValue(
        new NotFoundException('Obra não encontrada'),
      );

      await expect(
        worksController.getWorkDetails(workId, internalReq),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('Convert DTOs', () => {
    it('Should GetAllWorksDTO transform data of dto filters', () => {
      const filters = {
        idGrupo: '1',
        idRegional: '4',
        idMunicipio: '5',
        idTipo: '7',
        idParceira: '2',
        idStatus: '4',
        page: '0',
      };
      const instance = plainToInstance(GetAllWorksDTO, filters);

      expect(instance.idGrupo).toStrictEqual([1]);
      expect(instance.idMunicipio).toStrictEqual([5]);
      expect(instance.idParceira).toStrictEqual([2]);
      expect(instance.idRegional).toStrictEqual([4]);
      expect(instance.idStatus).toStrictEqual([4]);
      expect(instance.idTipo).toStrictEqual([7]);
      expect(instance.page).toStrictEqual(0);
    });

    it('Should GetWorksDTO transform data of dto filters', () => {
      const filters = {
        idGrupo: '1',
        idRegional: '4',
        idMunicipio: '5',
        idTipo: '7',
        idParceira: '2',
        idStatus: '4',
        idConjunto: '4',
        idCircuito: '9',
        idEmpreendimento: '23',
        idOvnota: '3',
        page: '0',
      };
      const instance = plainToInstance(GetWorksDTO, filters);

      expect(instance.idGrupo).toStrictEqual([1]);
      expect(instance.idMunicipio).toStrictEqual([5]);
      expect(instance.idParceira).toStrictEqual([2]);
      expect(instance.idRegional).toStrictEqual([4]);
      expect(instance.idStatus).toStrictEqual([4]);
      expect(instance.idTipo).toStrictEqual([7]);
      expect(instance.idConjunto).toStrictEqual([4]);
      expect(instance.idEmpreendimento).toStrictEqual([23]);
      expect(instance.idCircuito).toStrictEqual([9]);
      expect(instance.page).toStrictEqual(0);
    });

    it('should convert field data_empreitamento of UpdateWorkDTO to the correct date format', async () => {
      const dto = plainToInstance(UpdateWorkDTO, {
        id_turma: 1,
        id_status: 2,
        data_empreitamento: new Date('2024-01-01'),
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });
  });
});
