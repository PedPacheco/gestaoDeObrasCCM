import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('src/domain/entities/schedules/d5NotesSchedule.entity', () => ({
  D5NoteSchedule: { create: vi.fn() },
}));

// Mesmo ficheiro que o mapper importa como './d5Notes.mapper'
vi.mock('src/infra/mappers/d5Notes/d5Notes.mapper', () => ({
  toD5NoteSummary: vi.fn(),
  toD5NoteWhere: vi.fn(),
  toDateWhere: vi.fn(),
}));

import { D5NoteSchedule } from 'src/domain/entities/schedules/d5NotesSchedule.entity';
import {
  toD5NoteSummary,
  toD5NoteWhere,
  toDateWhere,
} from 'src/infra/mappers/d5Notes/d5Notes.mapper';
// Ajuste o caminho para a localização real do mapper
import type {
  CreateD5ScheduleRejectionData,
  D5ScheduleFilter,
} from 'src/domain/types';

import {
  toD5NoteSchedule,
  toD5ScheduleCreateInput,
  toD5ScheduleDetail,
  toD5ScheduleRejection,
  toD5ScheduleRejectionCreateInput,
  toD5ScheduleUpdateInput,
  toD5ScheduleWhere,
  toD5ScheduleWithNote,
  toNoteScheduledWork,
} from 'src/infra/mappers/d5Notes/d5NotesSchedules.mapper';
import type {
  D5ScheduleByNoteRow,
  D5ScheduleRejectionRow,
  D5ScheduleRow,
  D5ScheduleWithNoteRow,
  NoteScheduledWorkRow,
} from 'src/infra/types';

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

const SCHEDULE_DATE = new Date('2025-06-20T00:00:00.000Z'); // coluna DATE
const START_TIME = new Date('1970-01-01T08:30:00.000Z'); // coluna TIME
const END_TIME = new Date('1970-01-01T17:00:00.000Z');
const CREATED_AT = new Date('2025-06-16T01:00:00.000Z'); // 22:00 de 15/06 em São Paulo
const REJECTED_AT = new Date('2025-06-18T13:00:00.000Z');
const TODAY = new Date('2025-06-16T03:00:00.000Z'); // 00:00 de 16/06 em São Paulo

const RANGE = {
  from: new Date('2025-06-15T03:00:00.000Z'),
  toExclusive: new Date('2025-06-16T03:00:00.000Z'),
};
const DATE_WHERE = { gte: RANGE.from, lt: RANGE.toExclusive };

const ENTITY = { entity: 'D5NoteSchedule' };
const NOTE_SUMMARY = { id: 20, noteNumber: 'D5-987654' };

// ─── Programação: colunas ↔ entidade ───────────────────────────────

const COMMON_COLUMNS = {
  data_prog: SCHEDULE_DATE,
  prog: 3,
  exec: 2,
  hora_ini: START_TIME,
  hora_ter: END_TIME,
  observacao_programacao: 'Levar escada',
  observacao_execucao: 'Executado sem problemas',
  num_dp: '12345678',
  tipo_servico: 'dp',
  chi: 12.5,
  equipe_lv: 4,
  equipe_lm: 1,
  equipe_reg: 5,
  chave_provisoria: true,
  id_tecnico: 7,
  id_restricao: 8,
  responsavel_restricao: 'EDP',
  caminhos_arquivos: ['foto1.jpg'],
  fiscalizacao: true,
};

const SCHEDULE_ROW = {
  id: 1,
  id_nota_d5: 20,
  id_usuario_criador: 99,
  id_usuario_modificador: 98,
  reprovada: false,
  ...COMMON_COLUMNS,
};

const ENTITY_PROPS = {
  id: 1,
  d5NoteId: 20,
  creatorUserId: 99,
  modifyingUserId: 98,
  filePaths: ['foto1.jpg'],
  dataProg: SCHEDULE_DATE,
  prog: 3,
  exec: 2,
  startTime: START_TIME,
  finishTime: END_TIME,
  observation: 'Levar escada',
  executionObservation: 'Executado sem problemas',
  numDp: '12345678',
  serviceType: 'dp',
  chi: 12.5,
  lvTeam: 4,
  lmTeam: 1,
  regulTeam: 5,
  temporaryKey: true,
  idTechnical: 7,
  idExecutionRestriction: 8,
  responsibility: 'EDP',
  rejected: false,
  fiscalization: true,
};

const buildEntity = (overrides: Record<string, unknown> = {}) =>
  as<Parameters<typeof toD5ScheduleCreateInput>[0]>({
    ...ENTITY_PROPS,
    ...overrides,
  });

// ─── Campos partilhados pelas leituras ─────────────────────────────

const FIELDS_ROW = {
  data_prog: SCHEDULE_DATE,
  hora_ini: START_TIME,
  hora_ter: END_TIME,
  prog: 3,
  exec: 2,
  equipe_lm: 1,
  equipe_lv: 4,
  equipe_reg: 5,
  chave_provisoria: true,
  chi: 12.5,
  num_dp: '12345678',
  tipo_servico: 'dp',
  observacao_programacao: 'Levar escada',
};

const EXPECTED_FIELDS = {
  scheduledDate: SCHEDULE_DATE,
  startTime: START_TIME,
  endTime: END_TIME,
  planned: 3,
  executed: 2,
  lmTeams: 1,
  lvTeams: 4,
  regTeams: 5,
  provisionalKey: true,
  chi: 12.5,
  dpNumber: '12345678',
  serviceType: 'dp',
  scheduleNote: 'Levar escada',
};

const filter = (value: Record<string, unknown>) => as<D5ScheduleFilter>(value);

describe('d5Schedules.mapper (repositório)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(D5NoteSchedule.create).mockReturnValue(ENTITY as never);
    vi.mocked(toDateWhere).mockImplementation(((range?: unknown) =>
      range ? DATE_WHERE : undefined) as never);
    vi.mocked(toD5NoteWhere).mockReturnValue({});
    vi.mocked(toD5NoteSummary).mockReturnValue(NOTE_SUMMARY as never);
  });

  // ═══ Filtro → where ═════════════════════════════════════════════

  describe('toD5ScheduleWhere', () => {
    it('should return an empty AND when no filter is given', () => {
      expect(toD5ScheduleWhere(filter({}))).toStrictEqual({ AND: [] });
      expect(toD5NoteWhere).not.toHaveBeenCalled();
    });

    it('should filter data_prog using toDateWhere', () => {
      const where = toD5ScheduleWhere(filter({ scheduledDate: RANGE }));

      expect(toDateWhere).toHaveBeenCalledWith(RANGE);
      expect(where).toStrictEqual({ AND: [{ data_prog: DATE_WHERE }] });
    });

    describe('note', () => {
      it('should filter the related note with toD5NoteWhere', () => {
        const note = { statusIds: [3] };
        vi.mocked(toD5NoteWhere).mockReturnValue({ id_status: { in: [3] } });

        const where = toD5ScheduleWhere(filter({ note }));

        expect(toD5NoteWhere).toHaveBeenCalledWith(note);
        expect(where).toStrictEqual({
          AND: [{ notas_d5: { is: { id_status: { in: [3] } } } }],
        });
      });

      it('should not add the relation when the note where is empty', () => {
        expect(toD5ScheduleWhere(filter({ note: {} }))).toStrictEqual({
          AND: [],
        });
      });
    });

    it.each([
      ['noteIds', [20, 21], { id_nota_d5: { in: [20, 21] } }],
      ['scheduleIds', [1, 2], { id: { in: [1, 2] } }],
    ])('should map %s', (field, value, expected) => {
      expect(toD5ScheduleWhere(filter({ [field]: value }))).toStrictEqual({
        AND: [expected],
      });
    });

    it.each(['noteIds', 'scheduleIds'])(
      'should ignore an empty %s',
      (field) => {
        expect(toD5ScheduleWhere(filter({ [field]: [] }))).toStrictEqual({
          AND: [],
        });
      },
    );

    describe('state', () => {
      it.each([
        ['upcoming', [{ exec: null }, { reprovada: false }]],
        ['rejected', [{ reprovada: true }]],
        ['executed', [{ exec: { not: null } }]],
        ['pending', [{ exec: null }, { data_prog: { lt: TODAY } }]],
      ])('should map the state "%s"', (state, conditions) => {
        const where = toD5ScheduleWhere(
          filter({ state: { states: [state], today: TODAY } }),
        );

        expect(where).toStrictEqual({ AND: conditions });
      });

      it('should not add conditions when the state list is empty', () => {
        const where = toD5ScheduleWhere(
          filter({ state: { states: [], today: TODAY } }),
        );

        expect(where).toStrictEqual({ AND: [] });
      });

      it('should combine several states with AND (comportamento atual: ver nota 1)', () => {
        const where = toD5ScheduleWhere(
          filter({ state: { states: ['upcoming', 'rejected'], today: TODAY } }),
        );

        // reprovada: false E reprovada: true → nenhuma programação corresponde
        expect(where).toStrictEqual({
          AND: [{ exec: null }, { reprovada: false }, { reprovada: true }],
        });
      });
    });

    it('should combine every filter in the expected order', () => {
      vi.mocked(toD5NoteWhere).mockReturnValue({ id_status: { in: [3] } });

      const where = toD5ScheduleWhere(
        filter({
          scheduledDate: RANGE,
          note: { statusIds: [3] },
          noteIds: [20],
          scheduleIds: [1],
          state: { states: ['executed'], today: TODAY },
        }),
      );

      expect(where).toStrictEqual({
        AND: [
          { data_prog: DATE_WHERE },
          { notas_d5: { is: { id_status: { in: [3] } } } },
          { id_nota_d5: { in: [20] } },
          { id: { in: [1] } },
          { exec: { not: null } },
        ],
      });
    });
  });

  // ═══ Row → entidade ═════════════════════════════════════════════

  describe('toD5NoteSchedule', () => {
    it('should create the entity with every column mapped', () => {
      const result = toD5NoteSchedule(as<D5ScheduleRow>(SCHEDULE_ROW));

      expect(D5NoteSchedule.create).toHaveBeenCalledTimes(1);
      expect(D5NoteSchedule.create).toHaveBeenCalledWith(ENTITY_PROPS);
      expect(result).toBe(ENTITY);
    });

    it('should use an empty file list when caminhos_arquivos is null', () => {
      toD5NoteSchedule(
        as<D5ScheduleRow>({ ...SCHEDULE_ROW, caminhos_arquivos: null }),
      );

      expect(D5NoteSchedule.create).toHaveBeenCalledWith(
        expect.objectContaining({ filePaths: [] }),
      );
    });

    it('should propagate the validation errors of the entity (comportamento atual: ver nota 3)', () => {
      vi.mocked(D5NoteSchedule.create).mockImplementation(() => {
        throw new Error('Número da DP obrigatório');
      });

      expect(() => toD5NoteSchedule(as<D5ScheduleRow>(SCHEDULE_ROW))).toThrow(
        'Número da DP obrigatório',
      );
    });
  });

  // ═══ Entidade → colunas ═════════════════════════════════════════

  describe('toD5ScheduleCreateInput', () => {
    it('should map the entity to the create columns', () => {
      expect(toD5ScheduleCreateInput(buildEntity())).toStrictEqual({
        id_nota_d5: 20,
        ...COMMON_COLUMNS,
        id_usuario_criador: 99,
        id_usuario_modificador: 98,
      });
    });

    it('should round-trip with toD5NoteSchedule (ida e volta)', () => {
      const columns = toD5ScheduleCreateInput(buildEntity());

      toD5NoteSchedule(
        as<D5ScheduleRow>({ ...columns, id: 1, reprovada: false }),
      );

      expect(D5NoteSchedule.create).toHaveBeenCalledWith(ENTITY_PROPS);
    });
  });

  describe('toD5ScheduleUpdateInput', () => {
    it('should map the common columns and only the modifying user', () => {
      expect(toD5ScheduleUpdateInput(buildEntity())).toStrictEqual({
        ...COMMON_COLUMNS,
        id_usuario_modificador: 98,
      });
    });

    it.each(['id_nota_d5', 'id_usuario_criador', 'reprovada'])(
      'should not change %s',
      (column) => {
        expect(toD5ScheduleUpdateInput(buildEntity())).not.toHaveProperty(
          column,
        );
      },
    );
  });

  describe.each([
    ['toD5ScheduleCreateInput', toD5ScheduleCreateInput],
    ['toD5ScheduleUpdateInput', toD5ScheduleUpdateInput],
  ] as const)('%s – valores por omissão', (_, toInput) => {
    it.each([null, undefined])(
      'should write an empty file list when filePaths is %s',
      (filePaths) => {
        expect(toInput(buildEntity({ filePaths })).caminhos_arquivos).toEqual(
          [],
        );
      },
    );

    it.each([null, undefined])(
      'should write fiscalizacao=false when fiscalization is %s (comportamento atual: ver nota 4)',
      (fiscalization) => {
        expect(toInput(buildEntity({ fiscalization })).fiscalizacao).toBe(
          false,
        );
      },
    );

    it('should keep null optional values as null', () => {
      const result = toInput(
        buildEntity({ exec: null, numDp: null, idTechnical: null }),
      );

      expect(result).toMatchObject({
        exec: null,
        num_dp: null,
        id_tecnico: null,
      });
    });
  });

  // ═══ Reprovação: domínio → colunas ══════════════════════════════

  describe('toD5ScheduleRejectionCreateInput', () => {
    const { exec: _exec, ...REJECTION_FIELDS } = FIELDS_ROW;

    it('should map every field of the rejection', () => {
      const data = as<CreateD5ScheduleRejectionData>({
        d5NoteId: 20,
        description: 'Equipe indisponível',
        scheduledDate: SCHEDULE_DATE,
        planned: 3,
        startTime: START_TIME,
        endTime: END_TIME,
        lmTeams: 1,
        lvTeams: 4,
        regTeams: 5,
        provisionalKey: true,
        chi: 12.5,
        dpNumber: '12345678',
        serviceType: 'dp',
        scheduleNote: 'Levar escada',
        rejectedByUserId: 97,
        restrictionId: 8,
      });

      expect(toD5ScheduleRejectionCreateInput(data)).toStrictEqual({
        id_nota_d5: 20,
        descricao: 'Equipe indisponível',
        ...REJECTION_FIELDS,
        id_usuario_reprovador: 97,
        id_restricao: 8,
      });
    });

    it('should not include the exec column', () => {
      const result = toD5ScheduleRejectionCreateInput(
        as<CreateD5ScheduleRejectionData>({ d5NoteId: 20 }),
      );

      expect(result).not.toHaveProperty('exec');
    });
  });

  // ═══ Rows de leitura → domínio ══════════════════════════════════

  describe('toD5ScheduleDetail', () => {
    const detailRow = {
      ...FIELDS_ROW,
      id: 1,
      id_nota_d5: 20,
      criado_em: CREATED_AT,
      observacao_execucao: 'Executado sem problemas',
      responsavel_restricao: 'EDP',
      usuario_criador: { nome: 'João Silva' },
      usuario_modificador: { nome: 'Maria Santos' },
      restricoes: { id: 8, restricao: 'Chuva' },
      tecnicos: { id: 7, tecnico: 'Carlos Técnico' },
      caminhos_arquivos: ['foto1.jpg'],
      reprovada: false,
      fiscalizacao: true,
    };

    it('should map every column to the domain', () => {
      expect(
        toD5ScheduleDetail(as<D5ScheduleByNoteRow>(detailRow)),
      ).toStrictEqual({
        ...EXPECTED_FIELDS,
        id: 1,
        d5NoteId: 20,
        createdAt: CREATED_AT,
        executionNote: 'Executado sem problemas',
        restrictionOwner: 'EDP',
        creatorName: 'João Silva',
        modifierName: 'Maria Santos',
        restriction: { id: 8, name: 'Chuva' },
        technician: { id: 7, name: 'Carlos Técnico' },
        filePaths: ['foto1.jpg'],
        rejected: false,
        inspection: true,
      });
    });

    it.each([null, undefined])(
      'should return null names and relations when they are %s',
      (value) => {
        const result = toD5ScheduleDetail(
          as<D5ScheduleByNoteRow>({
            ...detailRow,
            usuario_criador: value,
            usuario_modificador: value,
            restricoes: value,
            tecnicos: value,
          }),
        );

        expect(result).toMatchObject({
          creatorName: null,
          modifierName: null,
          restriction: null,
          technician: null,
        });
      },
    );

    it('should return an empty file list when caminhos_arquivos is null', () => {
      const result = toD5ScheduleDetail(
        as<D5ScheduleByNoteRow>({ ...detailRow, caminhos_arquivos: null }),
      );

      expect(result.filePaths).toEqual([]);
    });
  });

  describe('toD5ScheduleWithNote', () => {
    const notas_d5 = { id: 20, nota_d5: 'D5-987654' };

    it('should map the fields, the technician and the note summary', () => {
      const result = toD5ScheduleWithNote(
        as<D5ScheduleWithNoteRow>({
          ...FIELDS_ROW,
          tecnicos: { tecnico: 'Carlos Técnico' },
          notas_d5,
        }),
      );

      expect(toD5NoteSummary).toHaveBeenCalledWith(notas_d5);
      expect(result).toStrictEqual({
        ...EXPECTED_FIELDS,
        technicianName: 'Carlos Técnico',
        note: NOTE_SUMMARY,
      });
    });

    it('should return a null technicianName when there is no technician', () => {
      const result = toD5ScheduleWithNote(
        as<D5ScheduleWithNoteRow>({ ...FIELDS_ROW, tecnicos: null, notas_d5 }),
      );

      expect(result.technicianName).toBeNull();
    });
  });

  describe('toD5ScheduleRejection', () => {
    const rejectionRow = {
      id: 50,
      data_reprovacao: REJECTED_AT,
      data_prog: SCHEDULE_DATE,
      hora_ini: START_TIME,
      hora_ter: END_TIME,
      prog: 3,
      descricao: 'Equipe indisponível',
      equipe_lm: 1,
      equipe_lv: 4,
      equipe_reg: 5,
      tipo_servico: 'dp',
      chave_provisoria: true,
      chi: '12.5',
      num_dp: '12345678',
      observacao_programacao: 'Levar escada',
      restricoes: { restricao: 'Chuva' },
      novo_tabela_usuarios: { nome: 'Ana Fiscal' },
    };

    const build = (overrides: Record<string, unknown> = {}) =>
      as<D5ScheduleRejectionRow>({ ...rejectionRow, ...overrides });

    it('should map every column to the domain', () => {
      expect(toD5ScheduleRejection(build())).toStrictEqual({
        id: 50,
        rejectedAt: REJECTED_AT,
        scheduledDate: SCHEDULE_DATE,
        startTime: START_TIME,
        endTime: END_TIME,
        planned: 3,
        description: 'Equipe indisponível',
        lmTeams: 1,
        lvTeams: 4,
        regTeams: 5,
        serviceType: 'dp',
        provisionalKey: true,
        chi: 12.5,
        dpNumber: '12345678',
        scheduleNote: 'Levar escada',
        restriction: 'Chuva',
        rejectedBy: 'Ana Fiscal',
      });
    });

    it.each([null, undefined])(
      'should return a null rejectedBy when the user is %s',
      (value) => {
        expect(
          toD5ScheduleRejection(build({ novo_tabela_usuarios: value }))
            .rejectedBy,
        ).toBeNull();
      },
    );

    it.each([
      ['null', null, 0],
      ['undefined', undefined, NaN],
    ])(
      'should convert chi=%s to %s (comportamento atual: ver nota 2)',
      (_, chi, expected) => {
        expect(toD5ScheduleRejection(build({ chi })).chi).toBe(expected);
      },
    );

    it('should throw when the restriction is missing (comportamento atual: ver nota 2)', () => {
      expect(() => toD5ScheduleRejection(build({ restricoes: null }))).toThrow(
        TypeError,
      );
    });
  });

  // ═══ Totais ═════════════════════════════════════════════════════

  describe('toNoteScheduledWork', () => {
    it('should map the note id, the retained labor and the planned quantities', () => {
      const row = as<NoteScheduledWorkRow>({
        id: 20,
        mo_planejada: '1500.5',
        programacoes_d5: [{ prog: 3 }, { prog: '2.5' }],
      });

      expect(toNoteScheduledWork(row)).toStrictEqual({
        noteId: 20,
        moRetida: 1500.5,
        progs: [3, 2.5],
      });
    });

    it('should use 0 for null values', () => {
      const row = as<NoteScheduledWorkRow>({
        id: 20,
        mo_planejada: null,
        programacoes_d5: [{ prog: null }, { prog: undefined }],
      });

      expect(toNoteScheduledWork(row)).toStrictEqual({
        noteId: 20,
        moRetida: 0,
        progs: [0, 0],
      });
    });

    it('should return an empty list when the note has no schedules', () => {
      const row = as<NoteScheduledWorkRow>({
        id: 20,
        mo_planejada: 0,
        programacoes_d5: [],
      });

      expect(toNoteScheduledWork(row).progs).toEqual([]);
    });
  });
});
