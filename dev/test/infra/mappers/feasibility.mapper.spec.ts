import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/utils/toNumberToNull', () => ({
  toNumberOrNull: vi.fn((value: unknown) =>
    value == null ? null : Number(value),
  ),
}));

import { toNumberOrNull } from 'src/utils/toNumberToNull';
// Ajuste os caminhos para a localização real dos ficheiros
import {
  toFeasibilityExportWork,
  toFeasibilityFiles,
  toFeasibilityRejection,
  toFeasibilityReport,
} from 'src/infra/mappers/feasibility.mapper';
import type {
  FeasibilityExportRow,
  FeasibilityExportServiceRow,
  FeasibilityFilesRow,
  FeasibilityRejectionRow,
  FeasibilityReportRow,
} from 'src/infra/types/repositories/feasibility.types';

/** Cria linhas parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const SENT_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const APPROVED_AT = new Date('2025-06-20T13:30:00.000Z');
const CREATED_AT = new Date('2025-06-18T22:15:00.000Z');

const baseServiceRow = {
  operacao: 'OP-0010',
  ponto: 'PT-07',
  qtde_plan: '4',
  viabilizado: '3',
  descricao_operacao: 'Instalar poste',
  numero_operacao: 10,
  materiais: { codigo: 'MAT-001', descricao: 'Poste DT 11m', preco: '10.5' },
  servicos_contratos: {
    material: 'MAT-CTR',
    texto_breve: 'Poste (contrato)',
    preco: '25',
  },
};

const buildServiceRow = (overrides: Record<string, unknown> = {}) =>
  as<FeasibilityExportServiceRow>({ ...baseServiceRow, ...overrides });

const buildExportRow = (overrides: Record<string, unknown> = {}) =>
  as<FeasibilityExportRow>({
    ovnota: 'OV-123456',
    diagrama: 'DIAG-1',
    ordem_dci: 'DCI-1',
    ordem_dca: 'DCA-1',
    ordem_dcd: 'DCD-1',
    ordem_dcim: 'DCIM-1',
    ordem_dcdm: 'DCDM-1',
    relatorio_viabilidade: { data_envio: SENT_AT },
    servicos: [buildServiceRow()],
    ...overrides,
  });

/** Mapeia uma única linha de serviço através do toFeasibilityExportWork. */
const mapService = (overrides: Record<string, unknown> = {}) =>
  toFeasibilityExportWork(
    buildExportRow({ servicos: [buildServiceRow(overrides)] }),
  ).services[0];

describe('feasibility.mapper (repositório)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('toFeasibilityReport', () => {
    it('should map every column to the domain', () => {
      const row = as<FeasibilityReportRow>({
        id: 1,
        id_obra: 3336140,
        id_usuario: 99,
        caminhos_arquivos: ['/files/tecnico.pdf'],
        arquivos_complementares: ['/files/extra.pdf'],
        data_envio: SENT_AT,
        prazo_viabilidade: 'No prazo',
        aprovada: true,
        data_aprovacao: APPROVED_AT,
        id_usuario_aprovador: 7,
      });

      expect(toFeasibilityReport(row)).toStrictEqual({
        id: 1,
        workId: 3336140,
        userId: 99,
        technicalFiles: ['/files/tecnico.pdf'],
        complementaryFiles: ['/files/extra.pdf'],
        sentAt: SENT_AT,
        timeframeStatus: 'No prazo',
        approved: true,
        approvedAt: APPROVED_AT,
        approverId: 7,
      });
    });

    it('should keep null approval columns when the report is pending', () => {
      const result = toFeasibilityReport(
        as<FeasibilityReportRow>({
          id: 1,
          aprovada: null,
          data_aprovacao: null,
          id_usuario_aprovador: null,
        }),
      );

      expect(result.approved).toBeNull();
      expect(result.approvedAt).toBeNull();
      expect(result.approverId).toBeNull();
    });

    it('should keep the dates as the original UTC instants', () => {
      const result = toFeasibilityReport(
        as<FeasibilityReportRow>({ data_envio: SENT_AT }),
      );

      expect(result.sentAt).toBe(SENT_AT);
    });
  });

  describe('toFeasibilityFiles', () => {
    it('should map the id and both file lists', () => {
      const row = as<FeasibilityFilesRow>({
        id: 1,
        caminhos_arquivos: ['/files/tecnico.pdf'],
        arquivos_complementares: ['/files/extra.pdf'],
      });

      expect(toFeasibilityFiles(row)).toStrictEqual({
        id: 1,
        technicalFiles: ['/files/tecnico.pdf'],
        complementaryFiles: ['/files/extra.pdf'],
      });
    });

    it('should keep empty lists as empty lists', () => {
      const result = toFeasibilityFiles(
        as<FeasibilityFilesRow>({
          id: 1,
          caminhos_arquivos: [],
          arquivos_complementares: [],
        }),
      );

      expect(result.technicalFiles).toEqual([]);
      expect(result.complementaryFiles).toEqual([]);
    });
  });

  describe('toFeasibilityRejection', () => {
    const baseRejection = {
      descricao: 'Projeto incompleto',
      motivo: 'Falta planta',
      criado_em: CREATED_AT,
    };

    it('should map the rejection with the user name', () => {
      const row = as<FeasibilityRejectionRow>({
        ...baseRejection,
        novo_tabela_usuarios: { nome: 'João Silva' },
      });

      expect(toFeasibilityRejection(row)).toStrictEqual({
        description: 'Projeto incompleto',
        reason: 'Falta planta',
        createdAt: CREATED_AT,
        userName: 'João Silva',
      });
    });

    it.each([
      ['the user relation is null', null],
      ['the user relation is undefined', undefined],
      ['the user name is null', { nome: null }],
    ])('should return a null userName when %s', (_, user) => {
      const result = toFeasibilityRejection(
        as<FeasibilityRejectionRow>({
          ...baseRejection,
          novo_tabela_usuarios: user,
        }),
      );

      expect(result.userName).toBeNull();
    });
  });

  describe('toFeasibilityExportWork', () => {
    it('should map the work, the sent date and the services', () => {
      expect(toFeasibilityExportWork(buildExportRow())).toStrictEqual({
        work: {
          ovnota: 'OV-123456',
          diagram: 'DIAG-1',
          dciOrder: 'DCI-1',
          dcaOrder: 'DCA-1',
          dcdOrder: 'DCD-1',
          dcimOrder: 'DCIM-1',
          dcdmOrder: 'DCDM-1',
        },
        sentAt: SENT_AT,
        services: [
          {
            operation: 'OP-0010',
            point: 'PT-07',
            plannedQuantity: 4,
            feasibleQuantity: 3,
            operationDescription: 'Instalar poste',
            operationNumber: 10,
            material: {
              code: 'MAT-001',
              description: 'Poste DT 11m',
              price: 10.5,
            },
            contractItem: {
              material: 'MAT-CTR',
              shortText: 'Poste (contrato)',
              price: 25,
            },
          },
        ],
      });
    });

    it('should keep null order columns as null', () => {
      const result = toFeasibilityExportWork(
        buildExportRow({ diagrama: null, ordem_dci: null, ordem_dcdm: null }),
      );

      expect(result.work).toMatchObject({
        diagram: null,
        dciOrder: null,
        dcdmOrder: null,
      });
    });

    describe('sentAt', () => {
      it.each([
        ['the report relation is null', { relatorio_viabilidade: null }],
        [
          'the report relation is undefined',
          { relatorio_viabilidade: undefined },
        ],
        ['data_envio is null', { relatorio_viabilidade: { data_envio: null } }],
      ])('should be null when %s', (_, overrides) => {
        expect(
          toFeasibilityExportWork(buildExportRow(overrides)).sentAt,
        ).toBeNull();
      });
    });

    describe('services', () => {
      it('should return an empty list when the work has no services', () => {
        expect(
          toFeasibilityExportWork(buildExportRow({ servicos: [] })).services,
        ).toEqual([]);
      });

      it('should map one service per row, keeping the order', () => {
        const result = toFeasibilityExportWork(
          buildExportRow({
            servicos: [
              buildServiceRow({ operacao: 'OP-0010' }),
              buildServiceRow({ operacao: 'OP-0020' }),
              buildServiceRow({ operacao: 'OP-0030' }),
            ],
          }),
        );

        expect(result.services.map((s) => s.operation)).toEqual([
          'OP-0010',
          'OP-0020',
          'OP-0030',
        ]);
      });

      it('should convert quantities and prices with toNumberOrNull', () => {
        mapService();

        expect(toNumberOrNull).toHaveBeenCalledWith('4'); // qtde_plan
        expect(toNumberOrNull).toHaveBeenCalledWith('3'); // viabilizado
        expect(toNumberOrNull).toHaveBeenCalledWith('10.5'); // materiais.preco
        expect(toNumberOrNull).toHaveBeenCalledWith('25'); // servicos_contratos.preco
        expect(toNumberOrNull).toHaveBeenCalledTimes(4);
      });

      it('should keep null quantities as null', () => {
        const service = mapService({ qtde_plan: null, viabilizado: null });

        expect(service.plannedQuantity).toBeNull();
        expect(service.feasibleQuantity).toBeNull();
      });

      it('should keep 0 quantities as 0', () => {
        const service = mapService({ qtde_plan: 0, viabilizado: 0 });

        expect(service.plannedQuantity).toBe(0);
        expect(service.feasibleQuantity).toBe(0);
      });

      it('should keep null prices as null', () => {
        const service = mapService({
          materiais: { ...baseServiceRow.materiais, preco: null },
          servicos_contratos: {
            ...baseServiceRow.servicos_contratos,
            preco: null,
          },
        });

        expect(service.material?.price).toBeNull();
        expect(service.contractItem?.price).toBeNull();
      });

      describe('material e item de contrato', () => {
        it('should return null when the relations are null', () => {
          const service = mapService({
            materiais: null,
            servicos_contratos: null,
          });

          expect(service.material).toBeNull();
          expect(service.contractItem).toBeNull();
        });

        it('should not convert prices of missing relations', () => {
          mapService({ materiais: null, servicos_contratos: null });

          expect(toNumberOrNull).toHaveBeenCalledTimes(2); // só as quantidades
        });

        it('should return undefined when the relations are undefined (comportamento atual: ver nota 1)', () => {
          const service = mapService({
            materiais: undefined,
            servicos_contratos: undefined,
          });

          expect(service.material).toBeUndefined();
          expect(service.contractItem).toBeUndefined();
        });

        it('should map only the contract item when there is no material', () => {
          const service = mapService({ materiais: null });

          expect(service.material).toBeNull();
          expect(service.contractItem).toEqual({
            material: 'MAT-CTR',
            shortText: 'Poste (contrato)',
            price: 25,
          });
        });
      });
    });
  });
});
