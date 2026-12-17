import { describe, expect, it } from 'vitest';

// Ajuste os caminhos para a localização real dos ficheiros
import { ExecutionReport } from 'src/domain/entities/executionReport.entity';
import { ValidationError } from 'src/domain/errors/domain.error';
import type { EquipmentItem, ExecutionReportProps } from 'src/domain/types';

const SCHEDULED_FINISH = new Date('1970-01-01T17:00:00.000Z');

const MESSAGES = {
  applied: 'Deve conter ao menos 1 equipamento aplicado.',
  removed: 'Deve conter ao menos 1 equipamento removido.',
  keyInstalled: 'Referência da chave provisória é obrigatória.',
  keyWithdrawn: 'Referência da chave provisória retirada é obrigatória.',
  files:
    'Arquivos só podem ser enviados quando o relatório de execução estiver completo',
};

const buildEquipment = (
  overrides: Partial<EquipmentItem> = {},
): EquipmentItem => ({
  equipment: 'Transformador',
  power: '75 kVA',
  patrimony: 'PAT-APL-001',
  installation: 'INST-APL-001',
  ...overrides,
});

const APPLIED = buildEquipment();
const REMOVED = buildEquipment({
  equipment: 'Religador',
  power: '45 kVA',
  patrimony: 'PAT-RET-002',
  installation: 'INST-RET-002',
});

/** Relatório completo e válido; cada teste altera só o que precisa. */
const buildProps = (overrides: Record<string, unknown> = {}) =>
  ({
    startTime: '08:30',
    finishTime: '16:45',
    startContact: 'Contato início',
    endContact: 'Contato término',
    supervisor: 'Carlos Supervisor',
    hasEquipmentInstalled: false,
    appliedEquipment: [APPLIED],
    hasEquipmentRemoved: false,
    equipmentRemoved: [REMOVED],
    provisionalKeyInstalled: false,
    provisionalKeyReference: null,
    provisionalKeyWithdrawn: false,
    provisionalKeyReferenceWithdrawn: null,
    files: [],
    ...overrides,
  }) as unknown as ExecutionReportProps;

const create = (
  overrides: Record<string, unknown> = {},
  scheduled = SCHEDULED_FINISH,
) => ExecutionReport.create(buildProps(overrides), scheduled);

const expectValidationError = (fn: () => unknown, message: string) => {
  let error: unknown;
  try {
    fn();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(ValidationError);
  expect((error as Error).message).toBe(message);
};

describe('ExecutionReport', () => {
  describe('create', () => {
    it('should convert start and finish times to Date (1970-01-01 UTC)', () => {
      const snapshot = create().toSnapshot();

      expect(snapshot.startTime.toISOString()).toBe('1970-01-01T08:30:00.000Z');
      expect(snapshot.finishTime.toISOString()).toBe(
        '1970-01-01T16:45:00.000Z',
      );
    });

    it('should keep the other props unchanged', () => {
      const snapshot = create({
        appliedEquipment: [APPLIED],
        hasEquipmentInstalled: true,
      }).toSnapshot();

      expect(snapshot).toMatchObject({
        startContact: 'Contato início',
        endContact: 'Contato término',
        supervisor: 'Carlos Supervisor',
        hasEquipmentInstalled: true,
        appliedEquipment: [APPLIED],
      });
    });

    it('should propagate the error of an invalid time (comportamento atual: ver nota 1)', () => {
      expect(() => create({ startTime: 'invalid' })).toThrow(/Hora inválida/);
      expect(() => create({ startTime: 'invalid' })).not.toThrow(
        ValidationError,
      );
    });
  });

  describe('normalizeFiles', () => {
    it.each([null, undefined])(
      'should return an empty list when files is %s',
      (files) => {
        expect(create({ files }).toSnapshot().files).toEqual([]);
      },
    );

    it('should trim the names and remove blank entries', () => {
      const snapshot = create({
        files: ['  foto1.jpg ', '', '   ', 'foto2.jpg'],
      }).toSnapshot();

      expect(snapshot.files).toEqual(['foto1.jpg', 'foto2.jpg']);
    });
  });

  describe('validate', () => {
    describe('equipamentos aplicados', () => {
      it('should throw when equipment was installed but none is listed', () => {
        expectValidationError(
          () => create({ hasEquipmentInstalled: true, appliedEquipment: [] }),
          MESSAGES.applied,
        );
      });

      it.each([
        [
          'installed with equipment',
          { hasEquipmentInstalled: true, appliedEquipment: [APPLIED] },
        ],
        [
          'not installed and empty',
          { hasEquipmentInstalled: false, appliedEquipment: [] },
        ],
      ])('should accept %s', (_, overrides) => {
        expect(() => create(overrides)).not.toThrow();
      });
    });

    describe('equipamentos removidos', () => {
      it('should throw when equipment was removed but none is listed', () => {
        expectValidationError(
          () => create({ hasEquipmentRemoved: true, equipmentRemoved: [] }),
          MESSAGES.removed,
        );
      });

      it('should accept removed equipment when it is listed', () => {
        expect(() =>
          create({
            hasEquipmentRemoved: true,
            equipmentRemoved: [REMOVED],
          }),
        ).not.toThrow();
      });
    });

    describe('chave provisória instalada', () => {
      it.each([null, undefined, ''])(
        'should throw when the reference is %s',
        (reference) => {
          expectValidationError(
            () =>
              create({
                provisionalKeyInstalled: true,
                provisionalKeyReference: reference,
              }),
            MESSAGES.keyInstalled,
          );
        },
      );

      it('should accept an installed key with reference', () => {
        expect(() =>
          create({
            provisionalKeyInstalled: true,
            provisionalKeyReference: 'REF-10',
          }),
        ).not.toThrow();
      });
    });

    describe('chave provisória retirada', () => {
      it.each([null, undefined, ''])(
        'should throw when the reference is %s',
        (reference) => {
          expectValidationError(
            () =>
              create({
                provisionalKeyWithdrawn: true,
                provisionalKeyReferenceWithdrawn: reference,
              }),
            MESSAGES.keyWithdrawn,
          );
        },
      );

      it('should accept a withdrawn key with reference', () => {
        expect(() =>
          create({
            provisionalKeyWithdrawn: true,
            provisionalKeyReferenceWithdrawn: 'REF-20',
          }),
        ).not.toThrow();
      });
    });

    describe('arquivos em relatório incompleto', () => {
      it.each([
        ['startContact', ''],
        ['endContact', null],
        ['supervisor', undefined],
      ])('should throw when %s is %s and there are files', (field, value) => {
        expectValidationError(
          () => create({ [field]: value, files: ['foto1.jpg'] }),
          MESSAGES.files,
        );
      });

      it('should accept an incomplete report without files', () => {
        expect(() => create({ supervisor: null, files: [] })).not.toThrow();
      });

      it('should accept an incomplete report when all file names are blank', () => {
        expect(() =>
          create({ supervisor: null, files: ['  ', ''] }),
        ).not.toThrow();
      });

      it('should accept files when the report is complete', () => {
        expect(() => create({ files: ['foto1.jpg'] })).not.toThrow();
      });
    });

    it('should report the first rule that fails', () => {
      expectValidationError(
        () =>
          create({
            hasEquipmentInstalled: true,
            appliedEquipment: [],
            hasEquipmentRemoved: true,
            equipmentRemoved: [],
          }),
        MESSAGES.applied,
      );
    });
  });

  describe('delayed', () => {
    it.each([
      ['17:01', true],
      ['17:00', false], // igual ao previsto: não está atrasado
      ['16:59', false],
    ])('finishTime %s should give delayed=%s', (finishTime, delayed) => {
      expect(create({ finishTime }).toSnapshot().delayed).toBe(delayed);
    });
  });

  describe('toSnapshot', () => {
    it('should return copies of the arrays', () => {
      const report = create({
        hasEquipmentInstalled: true,
        appliedEquipment: [APPLIED],
        hasEquipmentRemoved: true,
        equipmentRemoved: [REMOVED],
        files: ['foto1.jpg'],
      });

      const first = report.toSnapshot();
      first.appliedEquipment.push(buildEquipment({ equipment: 'Outro' }));
      first.equipmentRemoved.push(buildEquipment({ equipment: 'Outro' }));
      first.files.push('outro.jpg');

      const second = report.toSnapshot();
      expect(second.appliedEquipment).toEqual([APPLIED]);
      expect(second.equipmentRemoved).toEqual([REMOVED]);
      expect(second.files).toEqual(['foto1.jpg']);
    });
  });
});
