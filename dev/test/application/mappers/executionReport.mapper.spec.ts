import { describe, expect, it } from 'vitest';

// Ajuste o caminho para a localização real do mapper
import { toExecutionReportListItemOutput } from 'src/application/mappers/executionReportMapper';
import type { ExecutionReportDetail } from 'src/domain/types';

const CREATED_AT = new Date('2025-06-16T01:00:00.000Z');
const START_TIME = new Date('1970-01-01T08:30:00.000Z');
const FINISH_TIME = new Date('1970-01-01T17:45:00.000Z');
const SCHEDULE_DATE = new Date('2025-06-15T00:00:00.000Z');
const SCHEDULE_START = new Date('1970-01-01T07:00:00.000Z');
const SCHEDULE_END = new Date('1970-01-01T16:00:00.000Z');

const work = {
  orderNumber: 'OV-123456',
  dciOrder: 'DCI-789',
  type: 'Extensão de rede',
  status: 'Em execução',
};

const schedule = {
  date: SCHEDULE_DATE,
  planned: 3,
  executed: 2,
  dpNumber: 'DP-555',
  startTime: SCHEDULE_START,
  endTime: SCHEDULE_END,
  provisionalKey: 'CHV-PROG-01',
};

// Cada campo tem um valor diferente, para que uma troca de campos seja detetada
const baseDetail = {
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
  appliedEquipment: 'Transformador',
  appliedEquipmentPower: '75 kVA',
  appliedEquipmentPatrimony: 'PAT-APL-001',
  appliedEquipmentInstallation: 'INST-APL-001',
  hasEquipmentRemoved: false,
  removedEquipment: 'Religador',
  removedEquipmentPower: '45 kVA',
  removedEquipmentPatrimony: 'PAT-RET-002',
  removedEquipmentInstallation: 'INST-RET-002',
  changesExecution: 'Alteração no traçado',
  generalObservation: 'Sem intercorrências',
  provisionalKeyInstalled: true,
  provisionalKeyReference: 'REF-INST-10',
  provisionalKeyWithdrawn: false,
  provisionalKeyReferenceWithdrawn: 'REF-RET-20',
  reason: 'Manutenção preventiva',
  legacyFilePath: '/legacy/relatorio.pdf',
  filePaths: ['/files/foto1.jpg', '/files/foto2.jpg'],
  userName: 'João Silva',
  work,
  schedule,
};

const buildDetail = (
  overrides: Partial<Record<keyof ExecutionReportDetail, unknown>> = {},
): ExecutionReportDetail =>
  ({ ...baseDetail, ...overrides }) as unknown as ExecutionReportDetail;

const WORK_FIELDS = ['ovnota', 'ordem_dci', 'tipo_obra', 'status'] as const;
const SCHEDULE_FIELDS = [
  'data_exec',
  'prog',
  'exec',
  'num_dp',
  'hora_ini',
  'hora_ter',
  'chave_provisoria',
] as const;

describe('toExecutionReportListItemOutput', () => {
  it('should map every field of the domain to the output', () => {
    expect(toExecutionReportListItemOutput(buildDetail())).toStrictEqual({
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
      equipamentos_aplicados: 'Transformador',
      potencia_equipamento_aplicado: '75 kVA',
      patrimonio_equipamento_aplicado: 'PAT-APL-001',
      instalacao_equipamento_aplicado: 'INST-APL-001',
      possui_equipamentos_retirados: false,
      equipamentos_retirados: 'Religador',
      potencia_equipamento_retirado: '45 kVA',
      patrimonio_equipamento_retirado: 'PAT-RET-002',
      instalacao_equipamento_retirado: 'INST-RET-002',
      alteracoes_execucao: 'Alteração no traçado',
      observacoes_gerais: 'Sem intercorrências',
      chave_provisoria_instalada: true,
      referencia_chave_provisoria: 'REF-INST-10',
      chave_provisoria_retirada: false,
      referencia_chave_provisoria_retirada: 'REF-RET-20',
      motivo: 'Manutenção preventiva',
      caminho_arquivo: '/legacy/relatorio.pdf',
      caminhos_arquivos: ['/files/foto1.jpg', '/files/foto2.jpg'],
      nome_usuario: 'João Silva',
      ovnota: 'OV-123456',
      ordem_dci: 'DCI-789',
      tipo_obra: 'Extensão de rede',
      status: 'Em execução',
      data_exec: SCHEDULE_DATE,
      prog: 3,
      exec: 2,
      num_dp: 'DP-555',
      hora_ini: SCHEDULE_START,
      hora_ter: SCHEDULE_END,
      chave_provisoria: 'CHV-PROG-01',
    });
  });

  it('should keep the dates as the original UTC instants (no timezone conversion)', () => {
    const result = toExecutionReportListItemOutput(buildDetail());

    expect(result.criado_em).toBe(CREATED_AT);
    expect(result.hora_inicio).toBe(START_TIME);
    expect(result.data_exec).toBe(SCHEDULE_DATE);
    expect((result.criado_em as Date).toISOString()).toBe(
      '2025-06-16T01:00:00.000Z',
    );
  });

  describe('work', () => {
    it.each([null, undefined])(
      'should return null work fields when work is %s',
      (value) => {
        const result = toExecutionReportListItemOutput(
          buildDetail({ work: value }),
        );

        WORK_FIELDS.forEach((field) => expect(result[field]).toBeNull());
      },
    );

    it('should return null for each missing property of work', () => {
      const result = toExecutionReportListItemOutput(buildDetail({ work: {} }));

      WORK_FIELDS.forEach((field) => expect(result[field]).toBeNull());
    });

    it('should not affect the schedule fields when work is missing', () => {
      const result = toExecutionReportListItemOutput(
        buildDetail({ work: null }),
      );

      expect(result.num_dp).toBe('DP-555');
      expect(result.prog).toBe(3);
    });
  });

  describe('schedule', () => {
    it.each([null, undefined])(
      'should return null schedule fields when schedule is %s',
      (value) => {
        const result = toExecutionReportListItemOutput(
          buildDetail({ schedule: value }),
        );

        SCHEDULE_FIELDS.forEach((field) => expect(result[field]).toBeNull());
      },
    );

    it('should return null for each missing property of schedule', () => {
      const result = toExecutionReportListItemOutput(
        buildDetail({ schedule: {} }),
      );

      SCHEDULE_FIELDS.forEach((field) => expect(result[field]).toBeNull());
    });

    it('should not affect the work fields when schedule is missing', () => {
      const result = toExecutionReportListItemOutput(
        buildDetail({ schedule: null }),
      );

      expect(result.ovnota).toBe('OV-123456');
      expect(result.status).toBe('Em execução');
    });
  });

  it('should keep falsy values (0, false, empty string) instead of replacing them with null', () => {
    const result = toExecutionReportListItemOutput(
      buildDetail({
        work: { ...work, status: '' },
        schedule: {
          ...schedule,
          planned: 0,
          executed: 0,
          provisionalKey: false,
        },
      }),
    );

    expect(result.status).toBe('');
    expect(result.prog).toBe(0);
    expect(result.exec).toBe(0);
    expect(result.chave_provisoria).toBe(false);
  });

  it('should keep null values of the direct fields as null', () => {
    const result = toExecutionReportListItemOutput(
      buildDetail({
        supervisor: null,
        reason: null,
        legacyFilePath: null,
        delayJustification: null,
      }),
    );

    expect(result.supervisor).toBeNull();
    expect(result.motivo).toBeNull();
    expect(result.caminho_arquivo).toBeNull();
    expect(result.justificativa_atraso).toBeNull();
  });

  it('should not mutate the input', () => {
    const detail = buildDetail();
    const snapshot = structuredClone(detail);

    toExecutionReportListItemOutput(detail);

    expect(detail).toEqual(snapshot);
  });
});
