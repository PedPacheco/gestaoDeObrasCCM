import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/utils/toNumberToNull', () => ({
  toNumberOrNull: vi.fn((value: unknown) =>
    value == null ? null : Number(value),
  ),
}));

import { toNumberOrNull } from 'src/utils/toNumberToNull';
// Ajuste os caminhos para a localização real dos ficheiros
import type { ExecutionReport } from 'src/domain/entities/executionReport.entity';
import type { EquipmentItem } from 'src/domain/types';
import {
  parseStoredNames,
  storedFilesOf,
  toExecutionReportDetail,
  toExecutionReportFiles,
  toExecutionReportPersistence,
  toScheduleWorkMode,
} from 'src/infra/mappers/executionReport.mapper';
import {
  ExecutionReportDetailRow,
  ExecutionReportFilesRow,
  ScheduleWorkModeRow,
} from 'src/infra/types';

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const START_TIME = new Date('1970-01-01T08:30:00.000Z');
const FINISH_TIME = new Date('1970-01-01T16:45:00.000Z');
const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const SCHEDULE_DATE = new Date('2025-06-20T00:00:00.000Z');

const TRANSFORMADOR: EquipmentItem = {
  equipment: 'Transformador',
  power: '75 kVA',
  patrimony: 'PAT-001',
  installation: 'INST-001',
};
const RELIGADOR: EquipmentItem = {
  equipment: 'Religador',
  power: '45 kVA',
  patrimony: 'PAT-002',
  installation: 'INST-002',
};
const CHAVE: EquipmentItem = {
  equipment: 'Chave fusível',
  power: '15 kV',
  patrimony: 'PAT-003',
  installation: 'INST-003',
};

// Cada campo tem um valor diferente, para que uma troca de campos seja detetada
const baseSnapshot = {
  userId: 99,
  workId: 3336140,
  idSchedule: 555,
  supervisor: 'Carlos Supervisor',
  partialConnectionReleased: true,
  startTime: START_TIME,
  finishTime: FINISH_TIME,
  startContact: 'Contato início',
  endContact: 'Contato término',
  delayed: true,
  delayJustification: 'Chuva forte',
  hasEquipmentInstalled: true,
  appliedEquipment: [TRANSFORMADOR, RELIGADOR],
  hasEquipmentRemoved: true,
  equipmentRemoved: [CHAVE],
  changesExecution: 'Alteração no traçado',
  generalObservation: 'Sem intercorrências',
  provisionalKeyInstalled: true,
  provisionalKeyReference: 'REF-INST-10',
  provisionalKeyWithdrawn: false,
  provisionalKeyReferenceWithdrawn: 'REF-RET-20',
  reason: 'Manutenção preventiva',
  files: ['foto1.jpg', 'foto2.jpg'],
};

const buildReport = (overrides: Record<string, unknown> = {}) => {
  const toSnapshot = vi.fn(() => ({ ...baseSnapshot, ...overrides }));
  return { report: as<ExecutionReport>({ toSnapshot }), toSnapshot };
};

const baseDetailRow = {
  id: 1,
  criado_em: CREATED_AT,
  id_usuario: 99,
  supervisor: 'Carlos Supervisor',
  liberado_ligacao_parcial: true,
  hora_inicio: START_TIME,
  hora_conclusao: FINISH_TIME,
  contato_inicio: 'Contato início',
  contato_termino: 'Contato término',
  atraso: true,
  justificativa_atraso: 'Chuva forte',
  possui_equipamentos_instalados: true,
  equipamentos_aplicados: 'Transformador;Religador',
  potencia_equipamento_aplicado: '75 kVA;45 kVA',
  patrimonio_equipamento_aplicado: 'PAT-001;PAT-002',
  instalacao_equipamento_aplicado: 'INST-001;INST-002',
  possui_equipamentos_retirados: false,
  equipamentos_retirados: 'Chave fusível',
  potencia_equipamento_retirado: '15 kV',
  patrimonio_equipamento_retirado: 'PAT-003',
  instalacao_equipamento_retirado: 'INST-003',
  alteracoes_execucao: 'Alteração no traçado',
  observacoes_gerais: 'Sem intercorrências',
  chave_provisoria_instalada: true,
  referencia_chave_provisoria: 'REF-INST-10',
  chave_provisoria_retirada: false,
  referencia_chave_provisoria_retirada: 'REF-RET-20',
  motivo: 'Manutenção preventiva',
  caminho_arquivo: 'foto1.jpg;foto2.jpg',
  caminhos_arquivos: ['foto1.jpg', 'foto2.jpg'],
  usuario: { nome: 'João Silva' },
  obras: {
    ovnota: 'OV-123456',
    ordem_dci: 'DCI-789',
    tipos: { tipo_obra: 'Extensão de rede' },
    status: { status: 'Em execução' },
  },
  programacoes: {
    data_prog: SCHEDULE_DATE,
    prog: '3',
    exec: '2',
    num_dp: 'DP-555',
    hora_ini: START_TIME,
    hora_ter: FINISH_TIME,
    chave_provisoria: 'CHV-01',
  },
};

const buildDetailRow = (overrides: Record<string, unknown> = {}) =>
  as<ExecutionReportDetailRow>({ ...baseDetailRow, ...overrides });

describe('executionReport.mapper (repositório)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('parseStoredNames', () => {
    it.each([null, undefined, '', '   ', ';;', ' ; ; '])(
      'should return an empty list for %j',
      (value) => {
        expect(parseStoredNames(value)).toEqual([]);
      },
    );

    it('should return a single name', () => {
      expect(parseStoredNames('foto1.jpg')).toEqual(['foto1.jpg']);
    });

    it('should split by ";", trim the names and remove blank entries', () => {
      expect(parseStoredNames(' foto1.jpg ; foto2.jpg ;; ')).toEqual([
        'foto1.jpg',
        'foto2.jpg',
      ]);
    });
  });

  describe('storedFilesOf', () => {
    it('should prefer the new column (caminhos_arquivos)', () => {
      expect(
        storedFilesOf({
          caminhos_arquivos: ['novo.jpg'],
          caminho_arquivo: 'antigo.jpg',
        }),
      ).toEqual(['novo.jpg']);
    });

    it.each([
      ['an empty list', []],
      ['null', null],
      ['undefined', undefined],
    ])(
      'should fall back to the legacy column when caminhos_arquivos is %s',
      (_, value) => {
        expect(
          storedFilesOf({
            caminhos_arquivos: value,
            caminho_arquivo: 'a.jpg;b.jpg',
          }),
        ).toEqual(['a.jpg', 'b.jpg']);
      },
    );

    it('should return an empty list when both columns are empty', () => {
      expect(
        storedFilesOf({ caminhos_arquivos: null, caminho_arquivo: null }),
      ).toEqual([]);
      expect(storedFilesOf({})).toEqual([]);
    });
  });

  describe('toExecutionReportPersistence', () => {
    it('should read the entity only through toSnapshot', () => {
      const { report, toSnapshot } = buildReport();

      toExecutionReportPersistence(report);

      expect(toSnapshot).toHaveBeenCalledTimes(1);
    });

    it('should map every field of the snapshot to the Prisma columns', () => {
      expect(toExecutionReportPersistence(buildReport().report)).toStrictEqual({
        id_usuario: 99,
        modificado_por: 99,
        id_obra: 3336140,
        id_programacao: 555,
        supervisor: 'Carlos Supervisor',
        liberado_ligacao_parcial: true,
        hora_inicio: START_TIME,
        hora_conclusao: FINISH_TIME,
        contato_inicio: 'Contato início',
        contato_termino: 'Contato término',
        atraso: true,
        justificativa_atraso: 'Chuva forte',
        possui_equipamentos_instalados: true,
        equipamentos_aplicados: 'Transformador;Religador',
        potencia_equipamento_aplicado: '75 kVA;45 kVA',
        patrimonio_equipamento_aplicado: 'PAT-001;PAT-002',
        instalacao_equipamento_aplicado: 'INST-001;INST-002',
        possui_equipamentos_retirados: true,
        equipamentos_retirados: 'Chave fusível',
        potencia_equipamento_retirado: '15 kV',
        patrimonio_equipamento_retirado: 'PAT-003',
        instalacao_equipamento_retirado: 'INST-003',
        alteracoes_execucao: 'Alteração no traçado',
        observacoes_gerais: 'Sem intercorrências',
        chave_provisoria_instalada: true,
        referencia_chave_provisoria: 'REF-INST-10',
        chave_provisoria_retirada: false,
        referencia_chave_provisoria_retirada: 'REF-RET-20',
        motivo: 'Manutenção preventiva',
        caminhos_arquivos: ['foto1.jpg', 'foto2.jpg'],
        caminho_arquivo: 'foto1.jpg;foto2.jpg',
      });
    });

    it('should use the delayed value calculated by the entity in atraso', () => {
      const result = toExecutionReportPersistence(
        buildReport({ delayed: false }).report,
      );

      expect(result.atraso).toBe(false);
    });

    describe('equipamentos', () => {
      it('should keep the same position of each item in the four columns', () => {
        const result = toExecutionReportPersistence(
          buildReport({ appliedEquipment: [RELIGADOR, TRANSFORMADOR] }).report,
        );

        expect(result.equipamentos_aplicados).toBe('Religador;Transformador');
        expect(result.potencia_equipamento_aplicado).toBe('45 kVA;75 kVA');
        expect(result.patrimonio_equipamento_aplicado).toBe('PAT-002;PAT-001');
        expect(result.instalacao_equipamento_aplicado).toBe(
          'INST-002;INST-001',
        );
      });

      it('should keep empty values so that the positions still match', () => {
        const result = toExecutionReportPersistence(
          buildReport({
            appliedEquipment: [{ ...TRANSFORMADOR, power: '' }, RELIGADOR],
          }).report,
        );

        expect(result.potencia_equipamento_aplicado).toBe(';45 kVA');
      });

      it('should write empty strings when there is no equipment (comportamento atual: ver nota 3)', () => {
        const result = toExecutionReportPersistence(
          buildReport({ appliedEquipment: [], equipmentRemoved: [] }).report,
        );

        expect(result).toMatchObject({
          equipamentos_aplicados: '',
          potencia_equipamento_aplicado: '',
          patrimonio_equipamento_aplicado: '',
          instalacao_equipamento_aplicado: '',
          equipamentos_retirados: '',
          potencia_equipamento_retirado: '',
          patrimonio_equipamento_retirado: '',
          instalacao_equipamento_retirado: '',
        });
      });
    });

    describe('arquivos', () => {
      it('should write null in the legacy column when there are no files', () => {
        const result = toExecutionReportPersistence(
          buildReport({ files: [] }).report,
        );

        expect(result.caminhos_arquivos).toEqual([]);
        expect(result.caminho_arquivo).toBeNull();
      });

      it('should write a single file without separator', () => {
        const result = toExecutionReportPersistence(
          buildReport({ files: ['foto1.jpg'] }).report,
        );

        expect(result.caminho_arquivo).toBe('foto1.jpg');
      });

      it('should be read back by storedFilesOf with the same files (ida e volta)', () => {
        const files = ['foto1.jpg', 'foto2.jpg', 'relatorio.pdf'];
        const columns = toExecutionReportPersistence(
          buildReport({ files }).report,
        );

        expect(storedFilesOf(columns)).toEqual(files);
        expect(storedFilesOf({ ...columns, caminhos_arquivos: null })).toEqual(
          files,
        );
      });
    });
  });

  describe('toExecutionReportFiles', () => {
    it('should map the ids and the files', () => {
      const row = as<ExecutionReportFilesRow>({
        id: 1,
        id_obra: 3336140,
        id_programacao: 555,
        caminhos_arquivos: ['foto1.jpg'],
        caminho_arquivo: 'antigo.jpg',
      });

      expect(toExecutionReportFiles(row)).toStrictEqual({
        id: 1,
        workId: 3336140,
        scheduleId: 555,
        filePaths: ['foto1.jpg'],
      });
    });

    it('should read the legacy column for old reports', () => {
      const row = as<ExecutionReportFilesRow>({
        id: 1,
        id_obra: 3336140,
        id_programacao: 555,
        caminhos_arquivos: [],
        caminho_arquivo: 'a.jpg;b.jpg',
      });

      expect(toExecutionReportFiles(row).filePaths).toEqual(['a.jpg', 'b.jpg']);
    });
  });

  describe('toScheduleWorkMode', () => {
    it.each([true, false])(
      'should map programacao_ponto_a_ponto=%s',
      (value) => {
        const row = as<ScheduleWorkModeRow>({
          id_obra: 3336140,
          obras: { programacao_ponto_a_ponto: value },
        });

        expect(toScheduleWorkMode(row)).toStrictEqual({
          workId: 3336140,
          pointToPoint: value,
        });
      },
    );

    it.each([
      ['the work relation is null', null],
      ['the work relation is undefined', undefined],
      ['the column is null', { programacao_ponto_a_ponto: null }],
    ])('should return pointToPoint=null when %s', (_, obras) => {
      const row = as<ScheduleWorkModeRow>({ id_obra: 3336140, obras });

      expect(toScheduleWorkMode(row).pointToPoint).toBeNull();
    });
  });

  describe('toExecutionReportDetail', () => {
    it('should map every column to the domain', () => {
      expect(toExecutionReportDetail(buildDetailRow())).toStrictEqual({
        id: 1,
        createdAt: CREATED_AT,
        userId: 99,
        supervisor: 'Carlos Supervisor',
        partialConnectionReleased: true,
        startTime: START_TIME,
        finishTime: FINISH_TIME,
        startContact: 'Contato início',
        endContact: 'Contato término',
        delay: true,
        delayJustification: 'Chuva forte',
        hasEquipmentInstalled: true,
        appliedEquipment: 'Transformador;Religador',
        appliedEquipmentPower: '75 kVA;45 kVA',
        appliedEquipmentPatrimony: 'PAT-001;PAT-002',
        appliedEquipmentInstallation: 'INST-001;INST-002',
        hasEquipmentRemoved: false,
        removedEquipment: 'Chave fusível',
        removedEquipmentPower: '15 kV',
        removedEquipmentPatrimony: 'PAT-003',
        removedEquipmentInstallation: 'INST-003',
        changesExecution: 'Alteração no traçado',
        generalObservation: 'Sem intercorrências',
        provisionalKeyInstalled: true,
        provisionalKeyReference: 'REF-INST-10',
        provisionalKeyWithdrawn: false,
        provisionalKeyReferenceWithdrawn: 'REF-RET-20',
        reason: 'Manutenção preventiva',
        legacyFilePath: 'foto1.jpg;foto2.jpg',
        filePaths: ['foto1.jpg', 'foto2.jpg'],
        userName: 'João Silva',
        work: {
          orderNumber: 'OV-123456',
          dciOrder: 'DCI-789',
          type: 'Extensão de rede',
          status: 'Em execução',
        },
        schedule: {
          date: SCHEDULE_DATE,
          planned: 3,
          executed: 2,
          dpNumber: 'DP-555',
          startTime: START_TIME,
          endTime: FINISH_TIME,
          provisionalKey: 'CHV-01',
        },
      });
    });

    it.each([
      ['the user relation is null', null],
      ['the user relation is undefined', undefined],
      ['the user name is null', { nome: null }],
    ])('should return a null userName when %s', (_, usuario) => {
      expect(
        toExecutionReportDetail(buildDetailRow({ usuario })).userName,
      ).toBeNull();
    });

    it('should return the file columns as stored (comportamento atual: ver nota 2)', () => {
      const result = toExecutionReportDetail(
        buildDetailRow({
          caminhos_arquivos: [],
          caminho_arquivo: 'antigo.jpg',
        }),
      );

      expect(result.filePaths).toEqual([]);
      expect(result.legacyFilePath).toBe('antigo.jpg');
    });

    describe('work', () => {
      it('should return null when the work relation is null', () => {
        expect(
          toExecutionReportDetail(buildDetailRow({ obras: null })).work,
        ).toBeNull();
      });

      it('should return undefined when the work relation is undefined (comportamento atual: ver nota 1)', () => {
        expect(
          toExecutionReportDetail(buildDetailRow({ obras: undefined })).work,
        ).toBeUndefined();
      });

      it('should return null type and status when the nested relations are missing', () => {
        const result = toExecutionReportDetail(
          buildDetailRow({
            obras: { ...baseDetailRow.obras, tipos: null, status: undefined },
          }),
        );

        expect(result.work).toMatchObject({ type: null, status: null });
      });
    });

    describe('schedule', () => {
      it('should convert prog and exec with toNumberOrNull', () => {
        toExecutionReportDetail(buildDetailRow());

        expect(toNumberOrNull).toHaveBeenCalledWith('3');
        expect(toNumberOrNull).toHaveBeenCalledWith('2');
        expect(toNumberOrNull).toHaveBeenCalledTimes(2);
      });

      it('should keep null and 0 quantities', () => {
        const result = toExecutionReportDetail(
          buildDetailRow({
            programacoes: {
              ...baseDetailRow.programacoes,
              prog: 0,
              exec: null,
            },
          }),
        );

        expect(result.schedule).toMatchObject({ planned: 0, executed: null });
      });

      it('should return null and not convert anything when the schedule relation is null', () => {
        const result = toExecutionReportDetail(
          buildDetailRow({ programacoes: null }),
        );

        expect(result.schedule).toBeNull();
        expect(toNumberOrNull).not.toHaveBeenCalled();
      });

      it('should return undefined when the schedule relation is undefined (comportamento atual: ver nota 1)', () => {
        expect(
          toExecutionReportDetail(buildDetailRow({ programacoes: undefined }))
            .schedule,
        ).toBeUndefined();
      });
    });
  });
});
