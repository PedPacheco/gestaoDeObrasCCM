import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/utils/toNumberToNull', () => ({
  toNumberOrNull: vi.fn((value: unknown) =>
    value == null ? null : Number(value),
  ),
}));

vi.mock('src/infra/shared/workOrderNumbers', () => ({
  toWorkOrderNumbers: vi.fn(),
}));

import { toWorkOrderNumbers } from 'src/infra/shared/workOrderNumbers';
import { toNumberOrNull } from 'src/utils/toNumberToNull';
// Ajuste os caminhos para a localização real dos ficheiros
import type {
  D5NoteFilter,
  DateRange,
  UpdateD5NoteData,
} from 'src/domain/types';
import {
  toD5NoteDetail,
  toD5NoteListItem,
  toD5NoteSummary,
  toD5NoteUpdateInput,
  toD5NoteWhere,
  toDateWhere,
} from 'src/infra/mappers/d5Notes/d5Notes.mapper';
import type {
  D5NoteByIdRow,
  D5NoteListRow,
  D5NoteSummaryRow,
} from 'src/infra/types/repositories/d5Notes/d5Notes.types';

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const COMPLETED_AT = new Date('2025-06-20T14:00:00.000Z');

// Intervalo de um dia em São Paulo, já convertido para UTC
const RANGE: DateRange = as<DateRange>({
  from: new Date('2025-06-15T03:00:00.000Z'),
  toExclusive: new Date('2025-06-16T03:00:00.000Z'),
});

const WORK_ORDERS = {
  ovnota: 'OV-123456',
  diagram: 'DIAG-1',
  dciOrder: 'DCI-1',
};

const obras = { ovnota: 'OV-123456', diagrama: 'DIAG-1', ordem_dci: 'DCI-1' };

// ─── Linhas de exemplo ─────────────────────────────────────────────

const baseSummaryRow = {
  id: 1,
  local_instalacao: 'LI-000123',
  criado_em: CREATED_AT,
  conclusao_nota: COMPLETED_AT,
  status_sap: 'MSPN',
  mo_planejada: '1500.5',
  nota_d5: 'D5-987654',
  obras,
  municipios: {
    mun_minusculo: 'Guarulhos',
    regionais: { regional: 'Metropolitana' },
  },
  tipos: { tipo_obra: 'Manutenção' },
  turmas: { turma: 'Parceira A' },
  status: { status: 'Em execução' },
  novo_tabela_usuarios: { nome: 'João Silva' },
};

const baseListRow = {
  ...baseSummaryRow,
  validacao_anual: true,
  motivo_d5: [1, 3],
};

const baseDetailRow = {
  ...baseListRow,
  id_parceira: 10,
  id_status: 3,
  descricao: 'Troca de poste',
  programacoes_d5: [
    { prog: 3, exec: 2 },
    { prog: 5, exec: null },
  ],
};

const buildSummaryRow = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteSummaryRow>({ ...baseSummaryRow, ...overrides });
const buildListRow = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteListRow>({ ...baseListRow, ...overrides });
const buildDetailRow = (overrides: Record<string, unknown> = {}) =>
  as<D5NoteByIdRow>({ ...baseDetailRow, ...overrides });

const EXPECTED_SUMMARY = {
  id: 1,
  installationSite: 'LI-000123',
  createdAt: CREATED_AT,
  completedAt: COMPLETED_AT,
  sapStatus: 'MSPN',
  plannedLabor: 1500.5,
  noteNumber: 'D5-987654',
  work: WORK_ORDERS,
  municipality: 'Guarulhos',
  region: 'Metropolitana',
  workType: 'Manutenção',
  partner: 'Parceira A',
  status: 'Em execução',
  responsibleName: 'João Silva',
};

const filter = (value: Record<string, unknown>) => as<D5NoteFilter>(value);

describe('d5Notes.mapper (repositório)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(toWorkOrderNumbers).mockReturnValue(WORK_ORDERS as never);
  });

  // ═══ Filtro → where ═════════════════════════════════════════════

  describe('toDateWhere', () => {
    it('should return undefined when there is no range', () => {
      expect(toDateWhere(undefined)).toBeUndefined();
    });

    it('should map from to gte and toExclusive to lt', () => {
      expect(toDateWhere(RANGE)).toStrictEqual({
        gte: new Date('2025-06-15T03:00:00.000Z'),
        lt: new Date('2025-06-16T03:00:00.000Z'),
      });
    });

    it('should keep the same Date instances (no timezone conversion)', () => {
      const result = toDateWhere(RANGE)!;

      expect(result.gte).toBe(RANGE.from);
      expect(result.lt).toBe(RANGE.toExclusive);
    });
  });

  describe('toD5NoteWhere', () => {
    it('should return an empty where when no filter is given', () => {
      expect(toD5NoteWhere(filter({}))).toStrictEqual({});
    });

    const listFilters = [
      ['regionIds', [1, 2], { municipios: { id_regional: { in: [1, 2] } } }],
      ['statusIds', [3], { id_status: { in: [3] } }],
      ['municipalityIds', [10, 11], { id_municipio: { in: [10, 11] } }],
      ['groupIds', [4], { tipos: { id_grupo: { in: [4] } } }],
      ['typeIds', [5], { id_tipo: { in: [5] } }],
      ['partnerIds', [6], { id_parceira: { in: [6] } }],
      ['workIds', [3336140], { id_obra: { in: [3336140] } }],
      ['noteIds', [7, 8], { id: { in: [7, 8] } }],
    ] as const;

    it.each(listFilters)(
      'should map %s to the where clause',
      (field, value, expected) => {
        expect(toD5NoteWhere(filter({ [field]: value }))).toStrictEqual(
          expected,
        );
      },
    );

    it.each(listFilters.map(([field]) => field))(
      'should ignore %s when the list is empty or missing',
      (field) => {
        expect(toD5NoteWhere(filter({ [field]: [] }))).toStrictEqual({});
        expect(toD5NoteWhere(filter({ [field]: undefined }))).toStrictEqual({});
      },
    );

    describe('sapStatus', () => {
      it('should filter by the exact SAP status', () => {
        expect(toD5NoteWhere(filter({ sapStatus: 'MSPN' }))).toStrictEqual({
          status_sap: 'MSPN',
        });
      });

      it.each([undefined, null, ''])(
        'should ignore sapStatus=%j',
        (sapStatus) => {
          expect(toD5NoteWhere(filter({ sapStatus }))).toStrictEqual({});
        },
      );
    });

    describe('datas', () => {
      it('should filter criado_em by createdAt', () => {
        expect(toD5NoteWhere(filter({ createdAt: RANGE }))).toStrictEqual({
          criado_em: { gte: RANGE.from, lt: RANGE.toExclusive },
        });
      });

      it('should filter conclusao_nota by completedAt', () => {
        expect(toD5NoteWhere(filter({ completedAt: RANGE }))).toStrictEqual({
          conclusao_nota: { gte: RANGE.from, lt: RANGE.toExclusive },
        });
      });

      it('should not add date keys when the ranges are missing', () => {
        const where = toD5NoteWhere(
          filter({ createdAt: undefined, completedAt: undefined }),
        );

        expect(where).not.toHaveProperty('criado_em');
        expect(where).not.toHaveProperty('conclusao_nota');
      });
    });

    it('should combine every filter in the same where (AND)', () => {
      const where = toD5NoteWhere(
        filter({
          regionIds: [1],
          statusIds: [3],
          municipalityIds: [10],
          groupIds: [4],
          typeIds: [5],
          partnerIds: [6],
          workIds: [3336140],
          noteIds: [7],
          sapStatus: 'MSPN',
          createdAt: RANGE,
          completedAt: RANGE,
        }),
      );

      expect(where).toStrictEqual({
        municipios: { id_regional: { in: [1] } },
        id_status: { in: [3] },
        id_municipio: { in: [10] },
        tipos: { id_grupo: { in: [4] } },
        id_tipo: { in: [5] },
        id_parceira: { in: [6] },
        id_obra: { in: [3336140] },
        id: { in: [7] },
        status_sap: 'MSPN',
        criado_em: { gte: RANGE.from, lt: RANGE.toExclusive },
        conclusao_nota: { gte: RANGE.from, lt: RANGE.toExclusive },
      });
    });
  });

  // ═══ Linhas → domínio ═══════════════════════════════════════════

  describe('toD5NoteSummary', () => {
    it('should map every column to the domain', () => {
      expect(toD5NoteSummary(buildSummaryRow())).toStrictEqual(
        EXPECTED_SUMMARY,
      );
    });

    it('should convert the work order numbers from r.obras', () => {
      toD5NoteSummary(buildSummaryRow());

      expect(toWorkOrderNumbers).toHaveBeenCalledTimes(1);
      expect(toWorkOrderNumbers).toHaveBeenCalledWith(obras);
    });

    describe('plannedLabor', () => {
      it('should convert mo_planejada with toNumberOrNull', () => {
        toD5NoteSummary(buildSummaryRow());

        expect(toNumberOrNull).toHaveBeenCalledWith('1500.5');
      });

      it.each([
        ['null', null, 0],
        ['undefined', undefined, 0],
        ['0', '0', 0],
        ['an integer', '200', 200],
      ])('should give %s → %s', (_, mo_planejada, expected) => {
        expect(
          toD5NoteSummary(buildSummaryRow({ mo_planejada })).plannedLabor,
        ).toBe(expected);
      });
    });

    describe('work', () => {
      it('should return null and not convert anything when the work relation is null', () => {
        const result = toD5NoteSummary(buildSummaryRow({ obras: null }));

        expect(result.work).toBeNull();
        expect(toWorkOrderNumbers).not.toHaveBeenCalled();
      });

      it('should return undefined when the work relation is undefined (comportamento atual: ver nota 3)', () => {
        expect(
          toD5NoteSummary(buildSummaryRow({ obras: undefined })).work,
        ).toBeUndefined();
      });
    });

    describe('relações em falta', () => {
      it.each([
        ['municipios', null, { municipality: null, region: null }],
        [
          'municipios',
          { mun_minusculo: 'Guarulhos', regionais: null },
          { municipality: 'Guarulhos', region: null },
        ],
        ['tipos', null, { workType: null }],
        ['turmas', undefined, { partner: null }],
        ['status', null, { status: null }],
        ['novo_tabela_usuarios', null, { responsibleName: null }],
      ])(
        'should return null names when %s is %j',
        (relation, value, expected) => {
          const result = toD5NoteSummary(
            buildSummaryRow({ [relation]: value }),
          );

          expect(result).toMatchObject(expected);
        },
      );
    });
  });

  describe('toD5NoteListItem', () => {
    it('should add the annual validation and the reason ids to the summary', () => {
      expect(toD5NoteListItem(buildListRow())).toStrictEqual({
        ...EXPECTED_SUMMARY,
        annualValidation: true,
        reasonIds: [1, 3],
      });
    });

    it.each([false, null])(
      'should keep annualValidation=%s',
      (validacao_anual) => {
        expect(
          toD5NoteListItem(buildListRow({ validacao_anual })).annualValidation,
        ).toBe(validacao_anual);
      },
    );

    it('should keep an empty reason list', () => {
      expect(
        toD5NoteListItem(buildListRow({ motivo_d5: [] })).reasonIds,
      ).toEqual([]);
    });
  });

  describe('toD5NoteDetail', () => {
    it('should add the ids, the description and the schedules to the list item', () => {
      expect(toD5NoteDetail(buildDetailRow())).toStrictEqual({
        ...EXPECTED_SUMMARY,
        annualValidation: true,
        reasonIds: [1, 3],
        partnerId: 10,
        statusId: 3,
        description: 'Troca de poste',
        schedules: [
          { planned: 3, executed: 2 },
          { planned: 5, executed: null },
        ],
      });
    });

    it('should return an empty schedule list when the note has no schedules', () => {
      expect(
        toD5NoteDetail(buildDetailRow({ programacoes_d5: [] })).schedules,
      ).toEqual([]);
    });

    it('should pass prog and exec without conversion (comportamento atual: ver nota 2)', () => {
      const result = toD5NoteDetail(
        buildDetailRow({ programacoes_d5: [{ prog: '3', exec: '2' }] }),
      );

      expect(result.schedules).toEqual([{ planned: '3', executed: '2' }]);
      expect(toNumberOrNull).toHaveBeenCalledTimes(1); // só o mo_planejada
    });
  });

  // ═══ Domínio → Prisma ═══════════════════════════════════════════

  describe('toD5NoteUpdateInput', () => {
    const data = (value: Record<string, unknown>) =>
      as<UpdateD5NoteData>(value);

    it('should map every field sent and the modifying user', () => {
      expect(
        toD5NoteUpdateInput(
          data({ partnerId: 10, statusId: 3, description: 'Troca de poste' }),
          99,
        ),
      ).toStrictEqual({
        id_parceira: 10,
        id_status: 3,
        descricao: 'Troca de poste',
        id_usuario_modificador: 99,
      });
    });

    it('should only set the modifying user when nothing else is sent', () => {
      expect(toD5NoteUpdateInput(data({}), 99)).toStrictEqual({
        id_usuario_modificador: 99,
      });
    });

    it.each([
      ['partnerId', 'id_parceira'],
      ['statusId', 'id_status'],
      ['description', 'descricao'],
    ])('should not include %s when it is undefined', (field, column) => {
      const result = toD5NoteUpdateInput(
        data({
          partnerId: 10,
          statusId: 3,
          description: 'Troca de poste',
          [field]: undefined,
        }),
        99,
      );

      expect(result).not.toHaveProperty(column);
    });

    it.each([
      ['partnerId', 'id_parceira', null],
      ['statusId', 'id_status', 0],
      ['description', 'descricao', ''],
      ['description', 'descricao', null],
    ])(
      'should include %s when it is %j (só undefined é ignorado)',
      (field, column, value) => {
        const result = toD5NoteUpdateInput(data({ [field]: value }), 99);

        expect(result).toHaveProperty(column, value);
      },
    );

    it('should ignore fields that are not part of the update', () => {
      const result = toD5NoteUpdateInput(
        data({ statusId: 3, noteNumber: 'D5-1', id: 5 }),
        99,
      );

      expect(result).toStrictEqual({
        id_status: 3,
        id_usuario_modificador: 99,
      });
    });
  });
});
