import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/domain/services/workOrder.rules', () => ({
  resolveOrdemDiagrama: vi.fn(),
}));

vi.mock('src/domain/constants/d5Notes/reasonsD5', () => ({
  mapMotivosD5: vi.fn(),
}));

import { mapMotivosD5 } from 'src/domain/constants/d5Notes/reasonsD5';
import { resolveOrdemDiagrama } from 'src/domain/services/workOrder.rules';
// Ajuste o caminho para a localização real do mapper
import {
  toD5NoteDetailOutput,
  toD5NoteInScheduleOutput,
  toD5NoteListItemOutput,
  type D5NoteScheduleTotals,
  type D5NoteTimeInfo,
} from 'src/application/mappers/d5Notes/d5NotesMapper';
import type {
  D5NoteDetail,
  D5NoteListItem,
  D5NoteSummary,
} from 'src/domain/types';

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const COMPLETED_AT = new Date('2025-06-20T14:00:00.000Z');

const ORDEM_DIAGRAMA = 'ORD-DIAG-RESOLVIDO';
const MOTIVOS = [{ id: 1, descricao: 'Motivo A' }];

const work = { ovnota: 'OV-123456', ordem: 'ORD-1', diagrama: 'DIAG-1' };

const time = as<D5NoteTimeInfo>({
  tmAberto: 12,
  tmExecucao: 5,
  statusPrazo: 'No prazo',
});

const totals: D5NoteScheduleTotals = { totalProgramado: 8, totalExecutado: 6 };

// Campos comuns aos três tipos de nota, cada um com um valor diferente
const baseNote = {
  id: 1,
  installationSite: 'LI-000123',
  createdAt: CREATED_AT,
  completedAt: COMPLETED_AT,
  sapStatus: 'MSPN',
  annualValidation: true,
  plannedLabor: 1500,
  noteNumber: 'D5-987654',
  municipality: 'Guarulhos',
  region: 'Metropolitana',
  partner: 'Parceira A',
  workType: 'Manutenção',
  status: 'Em execução',
  responsibleName: 'João Silva',
  work,
  reasonIds: [1, 3],
};

const buildListItem = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteListItem>({ ...baseNote, ...overrides });

const buildDetail = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteDetail>({
    ...baseNote,
    partnerId: 10,
    statusId: 3,
    description: 'Troca de poste',
    ...overrides,
  });

const buildSummary = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteSummary>({ ...baseNote, ...overrides });

describe('d5Note.mapper', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(resolveOrdemDiagrama).mockReturnValue(ORDEM_DIAGRAMA as never);
    vi.mocked(mapMotivosD5).mockReturnValue(MOTIVOS as never);
  });

  describe('toD5NoteListItemOutput', () => {
    it('should map the note and the time info to the list item', () => {
      expect(toD5NoteListItemOutput(buildListItem(), time)).toStrictEqual({
        id: 1,
        local_instalacao: 'LI-000123',
        criado_em: CREATED_AT,
        conclusao_nota: COMPLETED_AT,
        status_sap: 'MSPN',
        validacao_anual: true,
        mo_planejada: 1500,
        nota_d5: 'D5-987654',
        moRetida: 1500,
        ordemDiagrama: ORDEM_DIAGRAMA,
        obra: 'OV-123456',
        municipio: 'Guarulhos',
        regional: 'Metropolitana',
        parceira: 'Parceira A',
        tipoObra: 'Manutenção',
        status: 'Em execução',
        tmAberto: 12,
        tmExecucao: 5,
        statusPrazo: 'No prazo',
        usuarioModificador: 'João Silva',
        motivos: MOTIVOS,
      });
    });

    it('should map the reasons using mapMotivosD5', () => {
      toD5NoteListItemOutput(buildListItem(), time);

      expect(mapMotivosD5).toHaveBeenCalledTimes(1);
      expect(mapMotivosD5).toHaveBeenCalledWith([1, 3]);
    });
  });

  describe('toD5NoteDetailOutput', () => {
    it('should map the note and the totals to the detail', () => {
      expect(toD5NoteDetailOutput(buildDetail(), totals)).toStrictEqual({
        id: 1,
        id_parceira: 10,
        id_status: 3,
        local_instalacao: 'LI-000123',
        criado_em: CREATED_AT,
        conclusao_nota: COMPLETED_AT,
        status_sap: 'MSPN',
        validacao_anual: true,
        mo_planejada: 1500,
        nota_d5: 'D5-987654',
        descricao: 'Troca de poste',
        obra: 'OV-123456',
        ordemDiagrama: ORDEM_DIAGRAMA,
        municipio: 'Guarulhos',
        regional: 'Metropolitana',
        parceira: 'Parceira A',
        tipoObra: 'Manutenção',
        status: 'Em execução',
        moRetida: 1500,
        usuarioModificador: 'João Silva',
        totalProgramado: 8,
        totalExecutado: 6,
        observacao: 'Troca de poste',
        prazo: new Date('2025-06-23T01:00:00.000Z'),
        motivos: MOTIVOS,
      });
    });

    it('should map the reasons using mapMotivosD5', () => {
      toD5NoteDetailOutput(buildDetail(), totals);

      expect(mapMotivosD5).toHaveBeenCalledWith([1, 3]);
    });

    describe('prazo', () => {
      it.each([
        ['2025-06-16T01:00:00.000Z', '2025-06-23T01:00:00.000Z'], // 22:00 em SP (dia anterior)
        ['2025-06-15T12:00:00.000Z', '2025-06-22T12:00:00.000Z'],
        ['2025-12-29T10:00:00.000Z', '2026-01-05T10:00:00.000Z'], // mudança de ano
        ['2024-02-25T10:00:00.000Z', '2024-03-03T10:00:00.000Z'], // ano bissexto
      ])(
        'should be 7 days after createdAt (%s → %s)',
        (createdAt, expected) => {
          const result = toD5NoteDetailOutput(
            buildDetail({ createdAt: new Date(createdAt) }),
            totals,
          );

          expect(result.prazo.toISOString()).toBe(expected);
        },
      );

      it('should not mutate createdAt', () => {
        const createdAt = new Date('2025-06-16T01:00:00.000Z');

        const result = toD5NoteDetailOutput(buildDetail({ createdAt }), totals);

        expect(createdAt.toISOString()).toBe('2025-06-16T01:00:00.000Z');
        expect(result.criado_em).toBe(createdAt);
        expect(result.prazo).not.toBe(createdAt);
      });
    });
  });

  describe('toD5NoteInScheduleOutput', () => {
    it('should map the note and the time info to the schedule item', () => {
      expect(toD5NoteInScheduleOutput(buildSummary(), time)).toStrictEqual({
        id: 1,
        nota_d5: 'D5-987654',
        local_instalacao: 'LI-000123',
        criado_em: CREATED_AT,
        conclusao_nota: COMPLETED_AT,
        status_sap: 'MSPN',
        tmExecucao: 5,
        tmAberto: 12,
        statusPrazo: 'No prazo',
        moRetida: 1500,
        municipio: 'Guarulhos',
        regional: 'Metropolitana',
        tipo_obra: 'Manutenção',
        turma: 'Parceira A',
        status: 'Em execução',
        responsavel: 'João Silva',
        ovnota: 'OV-123456',
        ordemDiagrama: ORDEM_DIAGRAMA,
      });
    });

    it('should not map the reasons', () => {
      toD5NoteInScheduleOutput(buildSummary(), time);

      expect(mapMotivosD5).not.toHaveBeenCalled();
    });
  });

  // Regras comuns às três funções
  describe.each([
    [
      'toD5NoteListItemOutput',
      (o: Record<string, unknown>) =>
        toD5NoteListItemOutput(buildListItem(o), time),
      'obra',
    ],
    [
      'toD5NoteDetailOutput',
      (o: Record<string, unknown>) =>
        toD5NoteDetailOutput(buildDetail(o), totals),
      'obra',
    ],
    [
      'toD5NoteInScheduleOutput',
      (o: Record<string, unknown>) =>
        toD5NoteInScheduleOutput(buildSummary(o), time),
      'ovnota',
    ],
  ] as const)('%s – regras partilhadas', (_, map, workField) => {
    it('should resolve ordemDiagrama from n.work using the domain rule', () => {
      const result = map({});

      expect(resolveOrdemDiagrama).toHaveBeenCalledTimes(1);
      expect(resolveOrdemDiagrama).toHaveBeenCalledWith(work);
      expect(result.ordemDiagrama).toBe(ORDEM_DIAGRAMA);
    });

    it.each([null, undefined])(
      'should return null obra when work is %s',
      (value) => {
        const result = map({ work: value });

        expect(result[workField]).toBeNull();
        expect(resolveOrdemDiagrama).toHaveBeenCalledWith(value);
      },
    );

    it('should return null obra when work has no ovnota', () => {
      const result = map({ work: { ordem: 'ORD-1' } });

      expect(result[workField]).toBeNull();
    });

    it('should use plannedLabor as moRetida', () => {
      const result = map({ plannedLabor: 0 });

      expect(result.moRetida).toBe(0);
    });
  });
});
