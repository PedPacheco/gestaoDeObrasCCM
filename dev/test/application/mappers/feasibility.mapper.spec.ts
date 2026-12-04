import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/domain/services/workOrder.rules', () => ({
  resolveOrdemDiagrama: vi.fn(),
}));

import { resolveOrdemDiagrama } from 'src/domain/services/workOrder.rules';
// Ajuste o caminho para a localização real do mapper

import {
  toFeasibilityApprovalExport,
  toFeasibilityPendingExport,
  toFeasibilityRejectionOutput,
  toFeasibilityReportOutput,
} from 'src/application/mappers/feasibilityMapper';
import type {
  FeasibilityExportService,
  FeasibilityExportWork,
  FeasibilityRejection,
  FeasibilityReport,
} from 'src/domain/types';

const SENT_AT = new Date('2025-06-16T01:00:00.000Z');
const APPROVED_AT = new Date('2025-06-20T13:30:00.000Z');
const CREATED_AT = new Date('2025-06-18T22:15:00.000Z');

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const workData = { ovnota: 'OV-123456', ordem: 'ORD-1', diagrama: 'DIAG-1' };

const buildWork = (overrides: Record<string, unknown> = {}) =>
  as<FeasibilityExportWork>({ work: workData, sentAt: SENT_AT, ...overrides });

const baseService = {
  operation: 'OP-0010',
  point: 'PT-07',
  operationNumber: 10,
  operationDescription: 'Instalar poste',
  plannedQuantity: 4,
  feasibleQuantity: 3,
  contractItem: {
    price: 25,
    material: 'MAT-CTR',
    shortText: 'Poste (contrato)',
  },
  material: { code: 'MAT-001', description: 'Poste DT 11m', price: 10 },
};

const buildService = (overrides: Record<string, unknown> = {}) =>
  as<FeasibilityExportService>({ ...baseService, ...overrides });

describe('feasibility.mapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveOrdemDiagrama).mockReturnValue('DIAG-RESOLVIDO' as never);
  });

  describe('toFeasibilityReportOutput', () => {
    it('should map every field of the report', () => {
      const report = as<FeasibilityReport>({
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

      expect(toFeasibilityReportOutput(report)).toStrictEqual({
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
    });

    it('should keep null approval fields when the report is pending', () => {
      const result = toFeasibilityReportOutput(
        as<FeasibilityReport>({
          id: 1,
          approved: null,
          approvedAt: null,
          approverId: null,
        }),
      );

      expect(result.aprovada).toBeNull();
      expect(result.data_aprovacao).toBeNull();
      expect(result.id_usuario_aprovador).toBeNull();
    });
  });

  describe('toFeasibilityRejectionOutput', () => {
    it('should map every field of the rejection', () => {
      const rejection = as<FeasibilityRejection>({
        description: 'Projeto incompleto',
        reason: 'Falta planta',
        userName: 'João Silva',
        createdAt: CREATED_AT,
      });

      expect(toFeasibilityRejectionOutput(rejection)).toStrictEqual({
        descricao: 'Projeto incompleto',
        motivo: 'Falta planta',
        usuario: 'João Silva',
        criado_em: CREATED_AT,
      });
    });
  });

  describe('toFeasibilityPendingExport', () => {
    it('should map the work and the service to the pending export row', () => {
      expect(
        toFeasibilityPendingExport(buildWork(), buildService()),
      ).toStrictEqual({
        ovnota: 'OV-123456',
        ordemDiagrama: 'DIAG-RESOLVIDO',
        operacao: 'OP-0010',
        ponto: 'PT-07',
        numeroOperacao: 10,
        descricaoOperacao: 'Instalar poste',
        material: 'MAT-CTR',
        textoBreve: 'Poste (contrato)',
        qtdePlanejada: 4,
        tipo: 'M',
        valorUnit: 25,
        valorTotal: 100,
      });
    });
  });

  describe('toFeasibilityApprovalExport', () => {
    it('should map the work and the service to the approval export row', () => {
      expect(
        toFeasibilityApprovalExport(buildWork(), buildService()),
      ).toStrictEqual({
        ovnota: 'OV-123456',
        ordemDiagrama: 'DIAG-RESOLVIDO',
        data_envio: SENT_AT,
        operacao: 'OP-0010',
        ponto: 'PT-07',
        numeroOperacao: 10,
        descricaoOperacao: 'Instalar poste',
        material: 'MAT-CTR',
        textoBreve: 'Poste (contrato)',
        qtdePlanejada: 4,
        viabilizado: 3,
        tipo: 'M',
        valorUnit: 25,
        valorTotal: 100,
        diferenca: 1,
        alterado: 'Sim',
      });
    });

    it.each([
      // planejado, viabilizado, diferença, alterado
      [4, 4, 0, 'Não'],
      [4, 3, 1, 'Sim'],
      [3, 5, -2, 'Sim'],
      [4, null, 4, 'Sim'],
      [null, 2, -2, 'Sim'],
      [null, null, 0, 'Não'],
      [0, null, 0, 'Sim'], // comportamento atual: ver nota abaixo
    ])(
      'planned=%s and feasible=%s should give diferenca=%s and alterado=%s',
      (plannedQuantity, feasibleQuantity, diferenca, alterado) => {
        const result = toFeasibilityApprovalExport(
          buildWork(),
          buildService({ plannedQuantity, feasibleQuantity }),
        );

        expect(result.diferenca).toBe(diferenca);
        expect(result.alterado).toBe(alterado);
      },
    );
  });

  describe.each([
    ['toFeasibilityPendingExport', toFeasibilityPendingExport],
    ['toFeasibilityApprovalExport', toFeasibilityApprovalExport],
  ] as const)('%s – regras partilhadas', (_, mapExport) => {
    describe('ordemDiagrama', () => {
      it('should resolve it from w.work using the domain rule', () => {
        const work = buildWork();

        const result = mapExport(work, buildService());

        expect(resolveOrdemDiagrama).toHaveBeenCalledWith(work.work);
        expect(result.ordemDiagrama).toBe('DIAG-RESOLVIDO');
      });
    });

    describe('preços', () => {
      it('should prefer the contract item price', () => {
        const result = mapExport(buildWork(), buildService());

        expect(result.valorUnit).toBe(25);
        expect(result.valorTotal).toBe(100);
      });

      it.each([
        ['contractItem is null', { contractItem: null }],
        [
          'contractItem.price is null',
          { contractItem: { ...baseService.contractItem, price: null } },
        ],
      ])('should fall back to the material price when %s', (_, overrides) => {
        const result = mapExport(buildWork(), buildService(overrides));

        expect(result.valorUnit).toBe(10);
        expect(result.valorTotal).toBe(40);
      });

      it('should keep a contract price of 0 instead of falling back to the material', () => {
        const result = mapExport(
          buildWork(),
          buildService({
            contractItem: { ...baseService.contractItem, price: 0 },
          }),
        );

        expect(result.valorUnit).toBe(0);
        expect(result.valorTotal).toBe(0);
      });

      it('should use 0 when there is no price at all', () => {
        const result = mapExport(
          buildWork(),
          buildService({ contractItem: null, material: null }),
        );

        expect(result.valorUnit).toBe(0);
        expect(result.valorTotal).toBe(0);
      });

      it('should use 0 as total when the planned quantity is null, keeping qtdePlanejada as null', () => {
        const result = mapExport(
          buildWork(),
          buildService({ plannedQuantity: null }),
        );

        expect(result.valorUnit).toBe(25);
        expect(result.valorTotal).toBe(0);
        expect(result.qtdePlanejada).toBeNull();
      });

      it('should multiply decimal prices', () => {
        const result = mapExport(
          buildWork(),
          buildService({
            contractItem: { ...baseService.contractItem, price: 0.1 },
            plannedQuantity: 3,
          }),
        );

        expect(result.valorTotal).toBeCloseTo(0.3);
      });
    });

    describe('material e texto breve', () => {
      it('should prefer the contract item data', () => {
        const result = mapExport(buildWork(), buildService());

        expect(result.material).toBe('MAT-CTR');
        expect(result.textoBreve).toBe('Poste (contrato)');
      });

      it('should fall back to the material data when there is no contract item', () => {
        const result = mapExport(
          buildWork(),
          buildService({ contractItem: null }),
        );

        expect(result.material).toBe('MAT-001');
        expect(result.textoBreve).toBe('Poste DT 11m');
      });

      it('should return null when there is no contract item nor material', () => {
        const result = mapExport(
          buildWork(),
          buildService({ contractItem: null, material: null }),
        );

        expect(result.material).toBeNull();
        expect(result.textoBreve).toBeNull();
      });
    });

    describe('tipo', () => {
      it.each([
        ['M', 'the service has a material code', {}],
        ['S', 'there is no material', { material: null }],
        [
          'S',
          'the material code is empty',
          { material: { ...baseService.material, code: '' } },
        ],
        [
          'S',
          'the material code is null',
          { material: { ...baseService.material, code: null } },
        ],
        // comportamento atual: ver nota abaixo
        ['S', 'only the contract item has a material', { material: null }],
      ])('should be %s when %s', (tipo, _, overrides) => {
        const result = mapExport(buildWork(), buildService(overrides));

        expect(result.tipo).toBe(tipo);
      });
    });
  });
});
