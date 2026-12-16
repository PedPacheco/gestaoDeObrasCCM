import { describe, expect, it } from 'vitest';

import { Prisma } from 'src/infra/generated/prisma/client';
import {
  toServicesType,
  toWorkDetails,
  toWorkDetailsSchedule,
  workDetailsSelect,
} from 'src/infra/mappers/works/management/getDetail.mapper';
// Ajuste o caminho para a localização real do mapper

/** Cria objetos parciais com o tipo completo (só para testes). */
const as = <T>(value: unknown): T => value as T;

type WorkRow = Parameters<typeof toWorkDetails>[0];
type ScheduleRow = Parameters<typeof toWorkDetailsSchedule>[0];
type ServicesRow = Parameters<typeof toServicesType>[0];

const SCHEDULE_SELECT = workDetailsSelect.programacoes.select;

/** Um valor diferente para cada coluna escalar do select. */
const scalarsOf = (select: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(select)
      .filter(([, value]) => value === true)
      .map(([key]) => [key, `valor:${key}`]),
  );

const sortedKeys = (value: object) => Object.keys(value).sort();

// ─── Programação ───────────────────────────────────────────────────

const SCHEDULE_SCALARS = {
  ...scalarsOf(SCHEDULE_SELECT),
  id: 1,
  criado_em: new Date('2025-06-16T01:00:00.000Z'), // 22:00 de 15/06 em São Paulo
  data_prog: new Date('2025-06-20T00:00:00.000Z'), // coluna DATE
  hora_ini: new Date('1970-01-01T08:30:00.000Z'), // coluna TIME
  hora_ter: new Date('1970-01-01T17:00:00.000Z'),
  confirmada: true,
  validada: false,
  reprovada: false,
};

const SCHEDULE_RELATIONS = {
  tecnicos: { tecnico: 'Carlos Técnico' },
  programacoes_restricao_execucao: { restricao: 'Chuva' },
  programacoes_servicos: [
    { equipes: { equipe: 'LM01' } },
    { equipes: { equipe: 'LV02' } },
  ],
  status_programacao: { status_programacao: 'Programada' },
  usuario: { nome: 'João Silva' },
  usuario_ultima_atualizacao: { nome: 'Maria Santos' },
};

const EXPECTED_SCHEDULE = { ...SCHEDULE_SCALARS, ...SCHEDULE_RELATIONS };

const buildScheduleRow = (overrides: Record<string, unknown> = {}) =>
  as<ScheduleRow>({ ...SCHEDULE_SCALARS, ...SCHEDULE_RELATIONS, ...overrides });

// ─── Obra ──────────────────────────────────────────────────────────

const MO_PLANEJADA = new Prisma.Decimal('1500.50');
const SENT_AT = new Date('2025-06-10T13:00:00.000Z');

const WORK_SCALARS = {
  ...scalarsOf(workDetailsSelect),
  id: 3336140,
  ovnota: 'OV-123456',
  entrada: new Date('2025-05-01T03:00:00.000Z'),
  data_conclusao: null,
  mo_planejada: MO_PLANEJADA,
  programacao_ponto_a_ponto: true,
};

const WORK_RELATIONS = {
  circuitos: { circuito: 'CIR-01', conjuntos: { conjunto: 'Conjunto A' } },
  relatorio_viabilidade: {
    data_envio: SENT_AT,
    prazo_viabilidade: 'No prazo',
    aprovada: true,
  },
  empreendimento: { empreendimento: 'Loteamento Sol' },
  municipios: { municipio: 'Guarulhos', regionais: { id: 5 } },
  tipos: { tipo_obra: 'Extensão de rede', id_grupo: 2 },
};

const buildWorkRow = (overrides: Record<string, unknown> = {}) =>
  as<WorkRow>({
    ...WORK_SCALARS,
    ...WORK_RELATIONS,
    programacoes: [buildScheduleRow()],
    ...overrides,
  });

// ─── Serviços ──────────────────────────────────────────────────────

const buildServicesRow = (overrides: Record<string, unknown> = {}) =>
  as<ServicesRow>({
    id: 1,
    qtde_real: 4,
    viabilizado: 3,
    qtde_adicional: 1,
    materiais: {
      codigo: 'MAT-001',
      descricao: 'Poste DT 11m',
      preco: new Prisma.Decimal('10.50'),
      unidade: 'UN',
    },
    servicos_contratos: {
      material: 'MAT-CTR',
      texto_breve: 'Poste (contrato)',
    },
    ...overrides,
  });

describe('workDetails.mapper (repositório)', () => {
  describe('workDetailsSelect', () => {
    it('should order the schedules by data_prog ascending', () => {
      expect(workDetailsSelect.programacoes.orderBy).toEqual({
        data_prog: 'asc',
      });
    });
  });

  describe('toWorkDetailsSchedule', () => {
    it('should map every column and relation', () => {
      expect(toWorkDetailsSchedule(buildScheduleRow())).toStrictEqual(
        EXPECTED_SCHEDULE,
      );
    });

    it('should return exactly the fields of the select', () => {
      const result = toWorkDetailsSchedule(buildScheduleRow());

      expect(sortedKeys(result)).toEqual(sortedKeys(SCHEDULE_SELECT));
    });

    it('should copy the relations instead of reusing the Prisma objects', () => {
      const row = buildScheduleRow();

      const result = toWorkDetailsSchedule(row);

      expect(result.tecnicos).not.toBe(row.tecnicos);
      expect(result.programacoes_servicos).not.toBe(row.programacoes_servicos);
    });

    it('should keep the dates as the original instants', () => {
      const result = toWorkDetailsSchedule(buildScheduleRow());

      expect(result.criado_em).toBe(SCHEDULE_SCALARS.criado_em);
      expect(result.hora_ini).toBe(SCHEDULE_SCALARS.hora_ini);
    });

    it.each([null, undefined])(
      'should return null users when they are %s',
      (value) => {
        const result = toWorkDetailsSchedule(
          buildScheduleRow({
            usuario: value,
            usuario_ultima_atualizacao: value,
          }),
        );

        expect(result.usuario).toBeNull();
        expect(result.usuario_ultima_atualizacao).toBeNull();
      },
    );

    it('should map the teams of every service, keeping the order', () => {
      const result = toWorkDetailsSchedule(buildScheduleRow());

      expect(result.programacoes_servicos).toEqual([
        { equipes: { equipe: 'LM01' } },
        { equipes: { equipe: 'LV02' } },
      ]);
    });

    it('should return an empty list when there are no services', () => {
      const result = toWorkDetailsSchedule(
        buildScheduleRow({ programacoes_servicos: [] }),
      );

      expect(result.programacoes_servicos).toEqual([]);
    });

    it.each([
      ['tecnicos', { tecnicos: null }],
      [
        'programacoes_restricao_execucao',
        { programacoes_restricao_execucao: null },
      ],
      ['status_programacao', { status_programacao: null }],
      [
        'programacoes_servicos[].equipes',
        { programacoes_servicos: [{ equipes: null }] },
      ],
    ])(
      'should throw when %s is null (comportamento atual: ver nota 1)',
      (_, overrides) => {
        expect(() =>
          toWorkDetailsSchedule(buildScheduleRow(overrides)),
        ).toThrow(TypeError);
      },
    );
  });

  describe('toWorkDetails', () => {
    it('should map every column, relation and schedule', () => {
      expect(toWorkDetails(buildWorkRow())).toStrictEqual({
        ...WORK_SCALARS,
        ...WORK_RELATIONS,
        programacoes: [EXPECTED_SCHEDULE],
      });
    });

    it('should return exactly the fields of the select', () => {
      expect(sortedKeys(toWorkDetails(buildWorkRow()))).toEqual(
        sortedKeys(workDetailsSelect),
      );
    });

    it('should map the schedules with toWorkDetailsSchedule, keeping the order', () => {
      const result = toWorkDetails(
        buildWorkRow({
          programacoes: [
            buildScheduleRow({ id: 1 }),
            buildScheduleRow({ id: 2, usuario: null }),
          ],
        }),
      );

      expect(result.programacoes.map((p) => p.id)).toEqual([1, 2]);
      expect(result.programacoes[1].usuario).toBeNull();
    });

    it('should return an empty list when the work has no schedules', () => {
      expect(
        toWorkDetails(buildWorkRow({ programacoes: [] })).programacoes,
      ).toEqual([]);
    });

    it.each([null, undefined])(
      'should return a null feasibility report when it is %s',
      (relatorio_viabilidade) => {
        expect(
          toWorkDetails(buildWorkRow({ relatorio_viabilidade }))
            .relatorio_viabilidade,
        ).toBeNull();
      },
    );

    it('should keep the Decimal columns as Prisma.Decimal (comportamento atual: ver nota 2)', () => {
      const result = toWorkDetails(buildWorkRow());

      expect(result.mo_planejada).toBe(MO_PLANEJADA);
      expect(JSON.parse(JSON.stringify(result)).mo_planejada).toBe('1500.5');
    });

    it.each([
      ['circuitos', { circuitos: null }],
      [
        'circuitos.conjuntos',
        { circuitos: { circuito: 'CIR-01', conjuntos: null } },
      ],
      ['empreendimento', { empreendimento: null }],
      ['municipios', { municipios: null }],
      [
        'municipios.regionais',
        { municipios: { municipio: 'Guarulhos', regionais: null } },
      ],
      ['tipos', { tipos: null }],
    ])(
      'should throw when %s is null (comportamento atual: ver nota 1)',
      (_, overrides) => {
        expect(() => toWorkDetails(buildWorkRow(overrides))).toThrow(TypeError);
      },
    );
  });

  describe('toServicesType', () => {
    it('should map the service and convert the material price to number', () => {
      const servicesRow = buildServicesRow();

      expect(toServicesType(servicesRow)).toStrictEqual({
        id: 1,
        qtde_real: 4,
        viabilizado: 3,
        qtde_adicional: 1,
        materiais: {
          codigo: 'MAT-001',
          descricao: 'Poste DT 11m',
          preco: 10.5,
          unidade: 'UN',
        },
        servicos_contratos: servicesRow.servicos_contratos,
      });
    });

    it.each([
      ['10.50', 10.5],
      ['0.1', 0.1],
      ['1234.56', 1234.56],
      ['0', 0],
    ])('should convert the Decimal %s to the number %s', (preco, expected) => {
      const result = toServicesType(
        buildServicesRow({
          materiais: {
            codigo: 'MAT-001',
            descricao: 'Poste',
            preco: new Prisma.Decimal(preco),
            unidade: 'UN',
          },
        }),
      );

      expect(result.materiais?.preco).toBe(expected);
      expect(typeof result.materiais?.preco).toBe('number');
    });

    it('should return null when there is no material', () => {
      expect(
        toServicesType(buildServicesRow({ materiais: null })).materiais,
      ).toBeNull();
    });

    it.each([null, { material: 'MAT-CTR', texto_breve: 'Poste (contrato)' }])(
      'should pass servicos_contratos=%j unchanged',
      (servicos_contratos) => {
        const result = toServicesType(buildServicesRow({ servicos_contratos }));

        expect(result.servicos_contratos).toBe(servicos_contratos);
      },
    );

    it('should ignore columns that are not part of ServicesType', () => {
      const result = toServicesType(
        buildServicesRow({ id_obra: 3336140, operacao: 'OP-0010' }),
      );

      expect(result).not.toHaveProperty('id_obra');
      expect(result).not.toHaveProperty('operacao');
    });

    it('should throw when the material price is null (comportamento atual: ver nota 3)', () => {
      expect(() =>
        toServicesType(
          buildServicesRow({
            materiais: {
              codigo: 'MAT-001',
              descricao: 'Poste',
              preco: null,
              unidade: 'UN',
            },
          }),
        ),
      ).toThrow(TypeError);
    });
  });
});
