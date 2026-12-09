import {
  HttpStatus,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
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

import { RestrictionsService } from 'src/application/usecases/restrictions.service';
import { RestrictionController } from 'src/interface/controllers/restrictions.controller';
import type {
  GetRestrictionsDTO,
  InsertPublicationRestrictionsDTO,
  UpdatePublicationRestrictionsDTO,
} from 'src/interface/dtos/restrictionsDTO';
import { makePartnerReq, makeReq } from '../helpers/export.utils';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
type ServiceResult<K extends keyof RestrictionsService> =
  RestrictionsService[K] extends (...args: never[]) => Promise<infer R>
    ? R
    : never;

const PARTNER_ID = 7;
const WORK_ID = 123;

// Ajuste os campos aos DTOs reais
const makeFilters = (
  overrides: Partial<GetRestrictionsDTO> = {},
): GetRestrictionsDTO =>
  ({
    dataInicial: '01/05/2024',
    dataFinal: '31/05/2024',
    idRegional: [1],
    ...overrides,
  }) as GetRestrictionsDTO;

const makeScheduleRestrictions = () =>
  [
    { id: 1, restricao: 'CHI' },
  ] as unknown as ServiceResult<'getScheduleRestricion'>;

const makePublicationRestrictions = () =>
  [
    { id: 2, restricao: 'LICENÇA' },
  ] as unknown as ServiceResult<'getPublicationRestriction'>;

const makeWorkRestrictions = () =>
  [
    { id: 3, idObra: WORK_ID },
  ] as unknown as ServiceResult<'getPublicationRestrictionsByWorkId'>;

describe('RestrictionController', () => {
  let controller: RestrictionController;
  let restrictionsService: Mocked<RestrictionsService>;

  beforeEach(async () => {
    restrictionsService = {
      getScheduleRestricion: vi.fn(),
      getPublicationRestriction: vi.fn(),
      insertPublicationRestriction: vi.fn(),
      updatePublicationRestriction: vi.fn(),
      getPublicationRestrictionsByWorkId: vi.fn(),
      deletePublicationRestriction: vi.fn(),
    } as unknown as Mocked<RestrictionsService>;

    const module = await Test.createTestingModule({
      controllers: [RestrictionController],
      providers: [
        { provide: RestrictionsService, useValue: restrictionsService },
      ],
    }).compile();

    controller = module.get(RestrictionController);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // GET /restricao/programacao
  // -------------------------------------------------------------------------
  describe('getScheduleRestrictions', () => {
    it('should forward the filters unchanged and return the schedule restrictions', async () => {
      const filters = makeFilters({ idParceira: [99] });
      const data = makeScheduleRestrictions();
      restrictionsService.getScheduleRestricion.mockResolvedValue(data);

      const result = await controller.getScheduleRestrictions(filters);

      expect(restrictionsService.getScheduleRestricion).toHaveBeenCalledWith(
        filters,
      );
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Restrições das programações retornadas com sucesso',
        data,
      });
    });

    it('should propagate service errors', async () => {
      const error = new Error('Database unavailable');
      restrictionsService.getScheduleRestricion.mockRejectedValue(error);

      await expect(
        controller.getScheduleRestrictions(makeFilters()),
      ).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // GET /restricao/publicacoes (partner scope)
  // -------------------------------------------------------------------------
  describe('getPublicationsRestrictions', () => {
    let data: ReturnType<typeof makePublicationRestrictions>;

    beforeEach(() => {
      data = makePublicationRestrictions();
      restrictionsService.getPublicationRestriction.mockResolvedValue(data);
    });

    it('should restrict partner users to their own partner and return the data', async () => {
      const filters = makeFilters();

      const result = await controller.getPublicationsRestrictions(
        filters,
        makePartnerReq(PARTNER_ID),
      );

      expect(
        restrictionsService.getPublicationRestriction,
      ).toHaveBeenCalledWith({ ...filters, idParceira: [PARTNER_ID] });
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Restrições das programações retornadas com sucesso',
        data,
      });
    });

    it('should override the partner filter sent in the query for partner users', async () => {
      await controller.getPublicationsRestrictions(
        makeFilters({ idParceira: [99] }),
        makePartnerReq(PARTNER_ID),
      );

      expect(
        restrictionsService.getPublicationRestriction,
      ).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [PARTNER_ID] }),
      );
    });

    it('should not change the filters for internal users', async () => {
      const filters = makeFilters({ idParceira: [99] });

      await controller.getPublicationsRestrictions(filters, makeReq());

      expect(
        restrictionsService.getPublicationRestriction,
      ).toHaveBeenCalledWith(filters);
    });

    it('should not mutate the received filters', async () => {
      const filters = makeFilters();
      const snapshot = structuredClone(filters);

      await controller.getPublicationsRestrictions(
        filters,
        makePartnerReq(PARTNER_ID),
      );

      expect(filters).toEqual(snapshot);
    });

    it('should throw InternalServerErrorException when the guard did not resolve the partner scope', async () => {
      await expect(
        controller.getPublicationsRestrictions(
          makeFilters(),
          makeReq({ partnerScope: undefined }),
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);

      expect(
        restrictionsService.getPublicationRestriction,
      ).not.toHaveBeenCalled();
    });

    it('should propagate service errors', async () => {
      const error = new Error('Database unavailable');
      restrictionsService.getPublicationRestriction.mockRejectedValue(error);

      await expect(
        controller.getPublicationsRestrictions(makeFilters(), makeReq()),
      ).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // POST /restricao/publicacoes
  // -------------------------------------------------------------------------
  describe('insertPublicationRestriction', () => {
    const body = [
      { idObra: WORK_ID, idRestricao: 1 },
      { idObra: WORK_ID, idRestricao: 2 },
    ] as unknown as InsertPublicationRestrictionsDTO[];

    it('should delegate the restrictions to the service and return a success message', async () => {
      restrictionsService.insertPublicationRestriction.mockResolvedValue(
        undefined as never,
      );

      const result = await controller.insertPublicationRestriction(body);

      expect(
        restrictionsService.insertPublicationRestriction,
      ).toHaveBeenCalledWith(body);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Restrição de publicação criada com sucesso',
      });
    });

    it('should forward an empty list as-is', async () => {
      await controller.insertPublicationRestriction([]);

      expect(
        restrictionsService.insertPublicationRestriction,
      ).toHaveBeenCalledWith([]);
    });

    it('should propagate service errors', async () => {
      const error = new Error('Insert failed');
      restrictionsService.insertPublicationRestriction.mockRejectedValue(error);

      await expect(controller.insertPublicationRestriction(body)).rejects.toBe(
        error,
      );
    });
  });

  // -------------------------------------------------------------------------
  // PATCH /restricao/publicacoes
  // -------------------------------------------------------------------------
  describe('updatePublicationRestrictions', () => {
    const body = {
      id: 1,
      statusRestricao: 'RESOLVIDA',
    } as unknown as UpdatePublicationRestrictionsDTO;

    it('should delegate the update to the service and return a success message', async () => {
      restrictionsService.updatePublicationRestriction.mockResolvedValue(
        undefined as never,
      );

      const result = await controller.updatePublicationRestrictions(body);

      expect(
        restrictionsService.updatePublicationRestriction,
      ).toHaveBeenCalledWith(body);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Restrição de publicação atualizadas com sucesso',
      });
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Restrição não encontrada');
      restrictionsService.updatePublicationRestriction.mockRejectedValue(error);

      await expect(controller.updatePublicationRestrictions(body)).rejects.toBe(
        error,
      );
    });
  });

  // -------------------------------------------------------------------------
  // GET /restricao/publicacoes/:id
  // -------------------------------------------------------------------------
  describe('getPublicationsRestrictionsByWorkID', () => {
    it('should fetch the restrictions of the given work and return them', async () => {
      const data = makeWorkRestrictions();
      restrictionsService.getPublicationRestrictionsByWorkId.mockResolvedValue(
        data,
      );

      const result =
        await controller.getPublicationsRestrictionsByWorkID(WORK_ID);

      expect(
        restrictionsService.getPublicationRestrictionsByWorkId,
      ).toHaveBeenCalledWith(WORK_ID);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Restrições de publicação da obra retornadas com sucesso',
        data,
      });
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Obra não encontrada');
      restrictionsService.getPublicationRestrictionsByWorkId.mockRejectedValue(
        error,
      );

      await expect(
        controller.getPublicationsRestrictionsByWorkID(WORK_ID),
      ).rejects.toBe(error);
    });
  });

  // -------------------------------------------------------------------------
  // DELETE /restricao/publicacoes/:id
  // -------------------------------------------------------------------------
  describe('deletePublicationRestrictions', () => {
    it('should delete the given restriction and return a success message', async () => {
      restrictionsService.deletePublicationRestriction.mockResolvedValue(
        undefined as never,
      );

      const result = await controller.deletePublicationRestrictions(1);

      expect(
        restrictionsService.deletePublicationRestriction,
      ).toHaveBeenCalledWith(1);
      expect(result).toStrictEqual({
        statusCode: HttpStatus.OK,
        message: 'Restrição de publicação excluída com sucesso',
      });
    });

    it('should propagate service errors', async () => {
      const error = new NotFoundException('Restrição não encontrada');
      restrictionsService.deletePublicationRestriction.mockRejectedValue(error);

      await expect(controller.deletePublicationRestrictions(1)).rejects.toBe(
        error,
      );
    });
  });
});
