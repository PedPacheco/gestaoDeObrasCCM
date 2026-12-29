import { HttpStatus } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { FindD5NotesService } from 'src/application/usecases/d5Notes/notes/findD5Notes.service';
import { ManageD5NoteService } from 'src/application/usecases/d5Notes/notes/manageD5Note.service';
import { FindD5SchedulesService } from 'src/application/usecases/d5Notes/schedules/findD5Schedules.service';
import { ManageD5NoteScheduleService } from 'src/application/usecases/d5Notes/schedules/manageD5NoteSchedule.service';
import { D5NotesController } from 'src/interface/controllers/d5Notes.controller';
import {
  CreateProgramacaoD5Dto,
  D5NotesFiltersDTO,
  D5NotesSchedulesFiltersDTO,
  RejectD5ScheduleDTO,
  UpdateScheduleD5Dto,
} from 'src/interface/dtos/d5NotesDTO';
import { makeReq } from '../helpers/export.utils';

// ---------------------------------------------------------------------------
// Mocks dos guards (evita dependências de autenticação/permissões nos testes)
// ---------------------------------------------------------------------------
vi.mock('src/core/guards/newPermission.guard', () => ({
  AreaViewGuard: vi.fn(
    () =>
      class {
        canActivate = () => true;
      },
  ),
  AreaEditGuard: vi.fn(
    () =>
      class {
        canActivate = () => true;
      },
  ),
}));

describe('D5NotesController', () => {
  let controller: D5NotesController;

  const findD5NotesService = {
    get: vi.fn(),
    getDashboard: vi.fn(),
    getById: vi.fn(),
  };

  const findD5SchedulesService = {
    findD5NotesSchedules: vi.fn(),
    findByD5NoteId: vi.fn(),
    findRejectionsByD5Note: vi.fn(),
  };

  const manageD5NoteScheduleService = {
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    reject: vi.fn(),
  };

  const mockManageD5NoteScheduleService = {
    update: vi.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [D5NotesController],
      providers: [
        { provide: FindD5NotesService, useValue: findD5NotesService },
        { provide: FindD5SchedulesService, useValue: findD5SchedulesService },
        {
          provide: ManageD5NoteScheduleService,
          useValue: manageD5NoteScheduleService,
        },
        {
          provide: ManageD5NoteService,
          useValue: mockManageD5NoteScheduleService,
        },
      ],
    }).compile();

    controller = module.get<D5NotesController>(D5NotesController);
  });

  afterEach(() => vi.clearAllMocks());
  afterAll(() => vi.restoreAllMocks());

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  // -------------------------------------------------------------------------
  // GET /notas-d5
  // -------------------------------------------------------------------------
  describe('getAll', () => {
    const filters = { page: 1 } as unknown as D5NotesFiltersDTO;

    it('deve retornar as notas D5 com o envelope de resposta correto', async () => {
      const data = [{ id: 1 }, { id: 2 }];
      findD5NotesService.get.mockResolvedValue(data);

      const result = await controller.getAll(filters, makeReq());

      expect(findD5NotesService.get).toHaveBeenCalledTimes(1);
      expect(findD5NotesService.get).toHaveBeenCalledWith(filters);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Notas D5 retornadas com sucesso',
        data,
      });
    });

    it('deve manter o idParceira da query para usuários internos', async () => {
      const internalFilters = {
        ...filters,
        idParceira: [5, 7],
      } as unknown as D5NotesFiltersDTO;
      findD5NotesService.get.mockResolvedValue([]);

      await controller.getAll(internalFilters, makeReq());

      expect(findD5NotesService.get).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [5, 7] }),
      );
    });

    it('deve sobrescrever o idParceira da query pela parceira do usuário parceiro', async () => {
      const maliciousFilters = {
        ...filters,
        idParceira: [99],
      } as unknown as D5NotesFiltersDTO;
      findD5NotesService.get.mockResolvedValue([]);

      await controller.getAll(
        maliciousFilters,
        makeReq({
          partnerScope: { idParceira: [10] },
          user: { partnerId: 10 },
        }),
      );

      const [calledFilters] = findD5NotesService.get.mock.calls[0];
      expect(calledFilters.idParceira).toEqual([10]);
      expect(calledFilters.idParceira).not.toEqual([99]);
    });

    it('deve aplicar a parceira do usuário mesmo sem idParceira na query', async () => {
      findD5NotesService.get.mockResolvedValue([]);

      await controller.getAll(
        filters,
        makeReq({
          partnerScope: { idParceira: [10] },
          user: { partnerId: 10 },
        }),
      );

      expect(findD5NotesService.get).toHaveBeenCalledWith({
        ...filters,
        idParceira: [10],
      });
    });

    it('não deve mutar o DTO original', async () => {
      const original = {
        ...filters,
        idParceira: [99],
      } as unknown as D5NotesFiltersDTO;

      findD5NotesService.get.mockResolvedValue([]);

      await controller.getAll(original, makeReq());

      expect(original.idParceira).toEqual([99]);
    });

    it('deve propagar erros do serviço', async () => {
      const error = new Error('falha ao buscar notas');
      findD5NotesService.get.mockRejectedValue(error);

      await expect(controller.getAll(filters, makeReq())).rejects.toThrow(
        error,
      );
    });
  });

  // -------------------------------------------------------------------------
  // GET /notas-d5/dashboard
  // -------------------------------------------------------------------------
  describe('getDashboard', () => {
    it('deve retornar o dashboard com os filtros e o envelope de resposta corretos', async () => {
      const filters = {
        idRegional: [3],
        statusD5Sap: 'Pendente',
      } as unknown as D5NotesFiltersDTO;
      const data = { total: 4, trend: [] };
      findD5NotesService.getDashboard.mockResolvedValue(data);

      const result = await controller.getDashboard(filters, makeReq());

      expect(findD5NotesService.getDashboard).toHaveBeenCalledWith(filters);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Dashboard de Notas D5 retornado com sucesso',
        data,
      });
    });

    it('deve aplicar o escopo da parceira antes de consultar o dashboard', async () => {
      const filters = {
        idParceira: [99],
      } as unknown as D5NotesFiltersDTO;
      findD5NotesService.getDashboard.mockResolvedValue({});

      await controller.getDashboard(
        filters,
        makeReq({
          partnerScope: { idParceira: [10] },
          user: { partnerId: 10 },
        }),
      );

      expect(findD5NotesService.getDashboard).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [10] }),
      );
    });
  });

  // -------------------------------------------------------------------------
  // GET /notas-d5/:id
  // -------------------------------------------------------------------------
  describe('getById', () => {
    it('deve retornar os detalhes da nota D5', async () => {
      const data = { id: 5, descricao: 'Nota teste' };
      findD5NotesService.getById.mockResolvedValue(data);

      const result = await controller.getById(5);

      expect(findD5NotesService.getById).toHaveBeenCalledWith(5);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Detalhes da nota D5 retornado com sucesso',
        data,
      });
    });

    it('deve propagar erros do serviço (ex.: NotFound)', async () => {
      const error = new Error('Nota não encontrada');
      findD5NotesService.getById.mockRejectedValue(error);

      await expect(controller.getById(404)).rejects.toThrow(error);
    });
  });

  // -------------------------------------------------------------------------
  // GET /programacoes
  // -------------------------------------------------------------------------
  describe('getSchedules', () => {
    const filters = { page: 1 } as unknown as D5NotesSchedulesFiltersDTO;

    it('deve retornar as notas D5 com o envelope de resposta correto', async () => {
      const data = [{ id: 1 }, { id: 2 }];
      findD5SchedulesService.findD5NotesSchedules.mockResolvedValue(data);

      const result = await controller.getSchedules(filters, makeReq());

      expect(findD5SchedulesService.findD5NotesSchedules).toHaveBeenCalledTimes(
        1,
      );
      expect(findD5SchedulesService.findD5NotesSchedules).toHaveBeenCalledWith(
        filters,
      );
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Programações da Nota D5 retornado com sucesso',
        data,
      });
    });

    it('deve manter o idParceira da query para usuários internos', async () => {
      const internalFilters = {
        ...filters,
        idParceira: [5, 7],
      } as unknown as D5NotesSchedulesFiltersDTO;
      findD5SchedulesService.findD5NotesSchedules.mockResolvedValue([]);

      await controller.getSchedules(internalFilters, makeReq());

      expect(findD5SchedulesService.findD5NotesSchedules).toHaveBeenCalledWith(
        expect.objectContaining({ idParceira: [5, 7] }),
      );
    });

    it('deve sobrescrever o idParceira da query pela parceira do usuário parceiro', async () => {
      const maliciousFilters = {
        ...filters,
        idParceira: [99],
      } as unknown as D5NotesSchedulesFiltersDTO;

      findD5SchedulesService.findD5NotesSchedules.mockResolvedValue([]);

      await controller.getSchedules(
        maliciousFilters,
        makeReq({
          partnerScope: { idParceira: [10] },
          user: { partnerId: 10 },
        }),
      );

      const [calledFilters] =
        findD5SchedulesService.findD5NotesSchedules.mock.calls[0];
      expect(calledFilters.idParceira).toEqual([10]);
      expect(calledFilters.idParceira).not.toEqual([99]);
    });

    it('deve aplicar a parceira do usuário mesmo sem idParceira na query', async () => {
      findD5SchedulesService.findD5NotesSchedules.mockResolvedValue([]);

      await controller.getSchedules(
        filters,
        makeReq({
          partnerScope: { idParceira: [10] },
          user: { partnerId: 10 },
        }),
      );

      expect(findD5SchedulesService.findD5NotesSchedules).toHaveBeenCalledWith({
        ...filters,
        idParceira: [10],
      });
    });

    it('não deve mutar o DTO original', async () => {
      const original = {
        ...filters,
        idParceira: [99],
      } as unknown as D5NotesSchedulesFiltersDTO;

      findD5SchedulesService.findD5NotesSchedules.mockResolvedValue([]);

      await controller.getSchedules(original, makeReq());

      expect(original.idParceira).toEqual([99]);
    });

    it('deve propagar erros do serviço', async () => {
      const error = new Error('falha ao buscar notas');
      findD5SchedulesService.findD5NotesSchedules.mockRejectedValue(error);

      await expect(controller.getSchedules(filters, makeReq())).rejects.toThrow(
        error,
      );
    });
  });

  // -------------------------------------------------------------------------
  // GET /notas-d5/programacoes/:id
  // -------------------------------------------------------------------------
  describe('getSchedulesByD5NoteId', () => {
    it('deve retornar as programações da nota informada', async () => {
      const data = [{ id: 1, notaId: 7 }];
      findD5SchedulesService.findByD5NoteId.mockResolvedValue(data);

      const result = await controller.getSchedulesByD5NoteId(7);

      expect(findD5SchedulesService.findByD5NoteId).toHaveBeenCalledWith(7);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Programações da Nota D5 retornado com sucesso',
        data,
      });
    });

    it('deve propagar erros do serviço', async () => {
      const error = new Error('erro inesperado');
      findD5SchedulesService.findByD5NoteId.mockRejectedValue(error);

      await expect(controller.getSchedulesByD5NoteId(7)).rejects.toThrow(error);
    });
  });

  // -------------------------------------------------------------------------
  // GET /notas-d5/reprovacoes/:id
  // -------------------------------------------------------------------------
  describe('getRejections', () => {
    it('deve retornar as reprovações da nota informada', async () => {
      const data = [{ id: 1, notaId: 7 }];
      findD5SchedulesService.findRejectionsByD5Note.mockResolvedValue(data);

      const result = await controller.getRejections(7);

      expect(
        findD5SchedulesService.findRejectionsByD5Note,
      ).toHaveBeenCalledWith(7);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Reprovações da nota D5 retornadas com sucesso',
        data,
      });
    });

    it('deve propagar erros do serviço', async () => {
      const error = new Error('erro inesperado');
      findD5SchedulesService.findByD5NoteId.mockRejectedValue(error);

      await expect(controller.getSchedulesByD5NoteId(7)).rejects.toThrow(error);
    });
  });

  // -------------------------------------------------------------------------
  // POST /notas-d5/programacoes
  // -------------------------------------------------------------------------
  describe('createD5NoteSchedule', () => {
    const dto = {
      notaId: 1,
      dataInicio: '2026-01-01',
    } as unknown as CreateProgramacaoD5Dto;

    it('deve criar a programação e retornar sucesso', async () => {
      manageD5NoteScheduleService.create.mockResolvedValue(undefined);

      const result = await controller.createD5NoteSchedule(dto);

      expect(manageD5NoteScheduleService.create).toHaveBeenCalledWith(dto);
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Programação para Nota D5 criada com sucesso',
      });
    });

    it('deve propagar erros de criação', async () => {
      const error = new Error('dados inválidos');
      manageD5NoteScheduleService.create.mockRejectedValue(error);

      await expect(controller.createD5NoteSchedule(dto)).rejects.toThrow(error);
    });
  });

  // -------------------------------------------------------------------------
  // PUT /notas-d5/programacoes/:id
  // -------------------------------------------------------------------------
  describe('updateD5NotesSchedule', () => {
    const dto = { status: 'CONCLUIDA' } as unknown as UpdateScheduleD5Dto;
    const files = [
      { originalname: 'anexo.pdf' },
    ] as unknown as Express.Multer.File[];

    it('deve atualizar a programação com ficheiros e utilizador autenticado', async () => {
      manageD5NoteScheduleService.update.mockResolvedValue(undefined);

      const result = await controller.updateD5NotesSchedule(
        15,
        files,
        dto,
        makeReq(),
      );

      expect(manageD5NoteScheduleService.update).toHaveBeenCalledWith(
        15,
        dto,
        files,
        1,
      );
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Programação atualizada com sucesso',
      });
    });

    it('deve atualizar mesmo sem ficheiros enviados', async () => {
      manageD5NoteScheduleService.update.mockResolvedValue(undefined);

      await controller.updateD5NotesSchedule(15, [], dto, makeReq());

      expect(manageD5NoteScheduleService.update).toHaveBeenCalledWith(
        15,
        dto,
        [],
        1,
      );
    });

    it('deve propagar erros de atualização', async () => {
      const error = new Error('programação inexistente');
      manageD5NoteScheduleService.update.mockRejectedValue(error);

      await expect(
        controller.updateD5NotesSchedule(15, files, dto, makeReq()),
      ).rejects.toThrow(error);
    });

    it('deve falhar se o utilizador não estiver presente no request', async () => {
      await expect(
        controller.updateD5NotesSchedule(15, files, dto, {} as any),
      ).rejects.toThrow(TypeError);
    });
  });

  // -------------------------------------------------------------------------
  // DELETE /notas-d5/programacoes/:id
  // -------------------------------------------------------------------------
  describe('deleteSchedule', () => {
    it('deve eliminar a programação e retornar NO_CONTENT', async () => {
      manageD5NoteScheduleService.delete.mockResolvedValue(undefined);

      const result = await controller.deleteSchedule(3);

      expect(manageD5NoteScheduleService.delete).toHaveBeenCalledWith(3);
      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Relatório excluído com sucesso',
      });
    });

    it('deve propagar erros de eliminação', async () => {
      const error = new Error('não foi possível excluir');
      manageD5NoteScheduleService.delete.mockRejectedValue(error);

      await expect(controller.deleteSchedule(3)).rejects.toThrow(error);
    });
  });

  // -------------------------------------------------------------------------
  // PATHC /:id
  // -------------------------------------------------------------------------
  describe('updateD5Note', () => {
    it('deve eliminar a programação e retornar NO_CONTENT', async () => {
      mockManageD5NoteScheduleService.update.mockResolvedValue(undefined);

      const result = await controller.updateD5Notes(
        1,
        { partnerId: 1 },
        makeReq(),
      );

      expect(mockManageD5NoteScheduleService.update).toHaveBeenCalledWith(
        1,
        { partnerId: 1 },
        1,
      );
      expect(result).toEqual({
        statusCode: HttpStatus.OK,
        message: 'Nota D5 atualizada com sucesso',
      });
    });
  });

  // -------------------------------------------------------------------------
  // PATCH /reprovar/:id
  // -------------------------------------------------------------------------
  describe('rejectD5Schedules', () => {
    const dto = [
      { reason: 'horário' },
      { reason: 'data' },
    ] as unknown as RejectD5ScheduleDTO[];

    it('deve eliminar a programação e retornar NO_CONTENT', async () => {
      manageD5NoteScheduleService.reject.mockResolvedValue(undefined);

      const result = await controller.rejectD5Schedules(3, dto, makeReq());

      expect(manageD5NoteScheduleService.reject).toHaveBeenCalledWith(
        3,
        dto,
        1,
      );
      expect(result).toEqual({
        statusCode: HttpStatus.NO_CONTENT,
        message: 'Programação reprovada com sucesso',
      });
    });

    it('deve propagar erros de eliminação', async () => {
      const error = new Error('não foi possível excluir');
      manageD5NoteScheduleService.reject.mockRejectedValue(error);

      await expect(
        controller.rejectD5Schedules(3, dto, makeReq()),
      ).rejects.toThrow(error);
    });
  });
});
