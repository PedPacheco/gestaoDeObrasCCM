import { describe, expect, it } from 'vitest';

import type { GetRestrictionsAdvancePartnerInput } from 'src/application/types';
import type { MonitoringFilter } from 'src/domain/types';
import {
  Prisma,
  type avanca_parceiro_monitoramento,
} from 'src/infra/generated/prisma/client';
import type { CreateAdvancePartnerMonitoringDTO } from 'src/interface/dtos/advancePartnerDTO';

import {
  EXCLUDED_PARTNER_IDS,
  monitoringOrderBy,
  toAdvancePartnerMonitoring,
  toCommonFiltersSql,
  toExcludedPartnersSql,
  toGripResponse,
  toIndicatorColumns,
  toMonitoringUpsertArgs,
  toMonitoringWhere,
  toReschedulingReasonResponse,
  toRestrictionsResponse,
  toSparklineAderencia,
  toSparklineEliminacao,
  toWeeksByPartnerResponse,
  type AdvancePartnerFilterTables,
} from 'src/infra/mappers/advancePartner.mapper'; // adjust path
import type {
  GripRow,
  ReschedulingReasonRow,
  RestrictionsRow,
  SparklineAderenciaRow,
  SparklineEliminacaoRow,
  WeeksByPartnerRow,
} from 'src/infra/types/repositories/advancePartner.types'; // adjust path

// ─── Helpers ───────────────────────────────────────────────────────

/** Collapses whitespace and spaces around commas so assertions ignore formatting */
const normalize = (s: string) =>
  s
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ',')
    .trim();

const sqlOf = (s: Prisma.Sql) => normalize(s.sql);

const placeholders = (n: number) => Array(n).fill('?').join(',');

/** Simulates DbSchema.table(): table references are inlined, not parameterised */
const tables = {
  partners: Prisma.raw('"app"."turmas"'),
  regionais: Prisma.raw('"app"."regionais"'),
} as unknown as AdvancePartnerFilterTables;

const BASE = Prisma.sql`WHERE base_flag = ${true}`;

const filters = (f: Partial<GetRestrictionsAdvancePartnerInput> = {}) =>
  f as GetRestrictionsAdvancePartnerInput;

// ─── Factories ─────────────────────────────────────────────────────

const makeDto = (
  overrides: Partial<CreateAdvancePartnerMonitoringDTO> = {},
): CreateAdvancePartnerMonitoringDTO =>
  ({
    idParceira: 10,
    anoReferencia: 2026,
    mesReferencia: 11,

    procNumSemanasProg: 1,
    procAderenciaElimRestr: 2,
    procAderenciaProg: 3,
    prazoAderenciaExec: 4,
    prazoMultas: 5,
    prazoBacklogVencidas: 6,
    retrTempoResolD5: 7,
    retrBacklogD5Qtd: 8,
    retrBacklogD5Valor: 9,
    retrTaxa: 10,
    wpaOciosidade: 11,
    wpaTmsSaidaBase: 12,
    wpaOcupacao: 13,
    wpaAderenciaDisp: 14,
    cliEntradaReclamacoes: 15,
    cliReclamacoesForaPrazo: 16,
    cliProcedenciaReclamacoes: 17,

    procReflexao: 'proc',
    prazoReflexao: 'prazo',
    retrReflexao: 'retr',
    wpaReflexao: 'wpa',
    cliReflexao: 'cli',

    ...overrides,
  }) as CreateAdvancePartnerMonitoringDTO;

const EXPECTED_COLUMNS = {
  proc_num_semanas_prog: 1,
  proc_aderencia_elim_restr: 2,
  proc_aderencia_prog: 3,
  prazo_aderencia_exec: 4,
  prazo_multas: 5,
  prazo_backlog_vencidas: 6,
  retr_tempo_resol_d5: 7,
  retr_backlog_d5_qtd: 8,
  retr_backlog_d5_valor: 9,
  retr_taxa: 10,
  wpa_ociosidade: 11,
  wpa_tms_saida_base: 12,
  wpa_ocupacao: 13,
  wpa_aderencia_disp: 14,
  cli_entrada_reclamacoes: 15,
  cli_reclamacoes_fora_prazo: 16,
  cli_procedencia_reclamacoes: 17,
  proc_reflexao: 'proc',
  prazo_reflexao: 'prazo',
  retr_reflexao: 'retr',
  wpa_reflexao: 'wpa',
  cli_reflexao: 'cli',
};

const CREATED_AT = new Date('2026-12-01T10:00:00.000Z');

const makeRow = (
  overrides: Partial<avanca_parceiro_monitoramento> = {},
): avanca_parceiro_monitoramento => ({
  id: 99,
  id_parceira: 10,
  ano_referencia: 2026,
  mes_referencia: 11,

  proc_num_semanas_prog: new Prisma.Decimal('4.00'),
  proc_aderencia_elim_restr: new Prisma.Decimal('85.50'),
  proc_aderencia_prog: new Prisma.Decimal('90.25'),
  prazo_aderencia_exec: new Prisma.Decimal('75.75'),
  prazo_multas: new Prisma.Decimal('15000.50'),
  prazo_backlog_vencidas: 12,
  retr_tempo_resol_d5: 5,
  retr_backlog_d5_qtd: 30,
  retr_backlog_d5_valor: new Prisma.Decimal('25000.99'),
  retr_taxa: new Prisma.Decimal('3.50'),
  wpa_ociosidade: 45,
  wpa_tms_saida_base: 31,
  wpa_ocupacao: new Prisma.Decimal('80.10'),
  wpa_aderencia_disp: new Prisma.Decimal('95.00'),
  cli_entrada_reclamacoes: 20,
  cli_reclamacoes_fora_prazo: new Prisma.Decimal('10.01'),
  cli_procedencia_reclamacoes: new Prisma.Decimal('15.15'),

  proc_reflexao: 'proc text',
  prazo_reflexao: 'prazo text',
  retr_reflexao: 'retr text',
  wpa_reflexao: 'wpa text',
  cli_reflexao: 'cli text',

  criado_em: CREATED_AT,
  ...overrides,
});

// ─── Suite ─────────────────────────────────────────────────────────

describe('advancePartner.mapper', () => {
  // ─── EXCLUDED_PARTNER_IDS ────────────────────────────────────────

  describe('EXCLUDED_PARTNER_IDS', () => {
    it('contains the expected partner ids', () => {
      expect(EXCLUDED_PARTNER_IDS).toEqual([1, 6, 10, 11, 14, 15, 16, 17]);
    });

    it('is never empty (Prisma.join throws on an empty list)', () => {
      expect(EXCLUDED_PARTNER_IDS.length).toBeGreaterThan(0);
    });
  });

  // ─── toExcludedPartnersSql ───────────────────────────────────────

  describe('toExcludedPartnersSql', () => {
    it('builds the NOT IN sub-query against the partners table', () => {
      const result = toExcludedPartnersSql(tables);

      expect(sqlOf(result)).toBe(
        `parceira NOT IN (SELECT turma FROM "app"."turmas" WHERE id IN (${placeholders(EXCLUDED_PARTNER_IDS.length)}))`,
      );
    });

    it('passes the excluded ids as parameters, not inline text', () => {
      const result = toExcludedPartnersSql(tables);

      expect(result.values).toEqual(EXCLUDED_PARTNER_IDS);
      EXCLUDED_PARTNER_IDS.forEach((id) =>
        expect(result.sql).not.toMatch(new RegExp(`\\b${id}\\b`)),
      );
    });

    it('uses only the partners table', () => {
      const result = toExcludedPartnersSql({ partners: tables.partners });

      expect(result.sql).toContain('"app"."turmas"');
      expect(result.sql).not.toContain('regionais');
    });
  });

  // ─── toCommonFiltersSql ──────────────────────────────────────────

  describe('toCommonFiltersSql', () => {
    it('returns the base unchanged when no filters are provided', () => {
      const result = toCommonFiltersSql(BASE, filters(), tables);

      expect(sqlOf(result)).toBe('WHERE base_flag = ?');
      expect(result.values).toEqual([true]);
    });

    it('adds the date range when both dates are provided', () => {
      const result = toCommonFiltersSql(
        BASE,
        filters({ dataInicial: '2026-01-01', dataFinal: '2026-01-31' }),
        tables,
      );

      expect(sqlOf(result)).toBe(
        'WHERE base_flag = ? AND data_prog BETWEEN ? AND ?',
      );
      expect(result.values).toEqual([true, '2026-01-01', '2026-01-31']);
    });

    it.each([
      ['only the start date', { dataInicial: '2026-01-01' }],
      ['only the end date', { dataFinal: '2026-01-31' }],
    ])('ignores the date range when %s is provided', (_label, f) => {
      const result = toCommonFiltersSql(BASE, filters(f), tables);

      expect(result.sql).not.toContain('data_prog');
      expect(result.values).toEqual([true]);
    });

    it('adds the region sub-query using the regions table', () => {
      const result = toCommonFiltersSql(
        BASE,
        filters({ idRegional: [1, 2] }),
        tables,
      );

      expect(sqlOf(result)).toBe(
        `WHERE base_flag = ? AND regional IN (SELECT regional FROM "app"."regionais" WHERE id IN (${placeholders(2)}))`,
      );
      expect(result.values).toEqual([true, 1, 2]);
    });

    it('adds the partner sub-query using the partners table', () => {
      const result = toCommonFiltersSql(
        BASE,
        filters({ idParceira: [7, 8, 9] }),
        tables,
      );

      expect(sqlOf(result)).toBe(
        `WHERE base_flag = ? AND parceira IN (SELECT turma FROM "app"."turmas" WHERE id IN (${placeholders(3)}))`,
      );
      expect(result.values).toEqual([true, 7, 8, 9]);
    });

    it('adds the responsible filter', () => {
      const result = toCommonFiltersSql(
        BASE,
        filters({ responsabilidade: 'EDP' }),
        tables,
      );

      expect(sqlOf(result)).toBe(
        'WHERE base_flag = ? AND nome_do_responsavel_execucao = ?',
      );
      expect(result.values).toEqual([true, 'EDP']);
    });

    it.each([
      ['empty region list', { idRegional: [] }],
      ['empty partner list', { idParceira: [] }],
      ['empty responsible', { responsabilidade: '' }],
    ])('skips the filter for an %s', (_label, f) => {
      const result = toCommonFiltersSql(BASE, filters(f), tables);

      expect(sqlOf(result)).toBe('WHERE base_flag = ?');
      expect(result.values).toEqual([true]);
    });

    it('combines all filters in a fixed order with values in the same order', () => {
      const result = toCommonFiltersSql(
        BASE,
        filters({
          dataInicial: '2026-01-01',
          dataFinal: '2026-01-31',
          idRegional: [1, 2],
          idParceira: [7],
          responsabilidade: 'EDP',
        }),
        tables,
      );

      expect(sqlOf(result)).toBe(
        'WHERE base_flag = ?' +
          ' AND data_prog BETWEEN ? AND ?' +
          ` AND regional IN (SELECT regional FROM "app"."regionais" WHERE id IN (${placeholders(2)}))` +
          ` AND parceira IN (SELECT turma FROM "app"."turmas" WHERE id IN (${placeholders(1)}))` +
          ' AND nome_do_responsavel_execucao = ?',
      );
      expect(result.values).toEqual([
        true,
        '2026-01-01',
        '2026-01-31',
        1,
        2,
        7,
        'EDP',
      ]);
    });

    it('composes with toExcludedPartnersSql as base', () => {
      const base = Prisma.sql`WHERE ${toExcludedPartnersSql(tables)}`;

      const result = toCommonFiltersSql(
        base,
        filters({ idParceira: [3] }),
        tables,
      );

      expect(result.values).toEqual([...EXCLUDED_PARTNER_IDS, 3]);
    });

    it('parameterises user input to prevent SQL injection', () => {
      const malicious = "x'; DROP TABLE turmas; --";

      const result = toCommonFiltersSql(
        BASE,
        filters({ responsabilidade: malicious }),
        tables,
      );

      expect(result.sql).not.toContain('DROP TABLE');
      expect(result.values).toContain(malicious);
    });

    it('does not mutate the base or the filters', () => {
      const f = filters({ idParceira: [1], responsabilidade: 'EDP' });
      const filtersSnapshot = structuredClone(f);
      const baseSql = BASE.sql;

      toCommonFiltersSql(BASE, f, tables);

      expect(f).toEqual(filtersSnapshot);
      expect(BASE.sql).toBe(baseSql);
      expect(BASE.values).toEqual([true]);
    });
  });

  // ─── toMonitoringWhere ───────────────────────────────────────────

  describe('toMonitoringWhere', () => {
    const startCondition = (ano: number, mes: number) => ({
      OR: [
        { ano_referencia: { gt: ano } },
        { ano_referencia: ano, mes_referencia: { gte: mes } },
      ],
    });

    const endCondition = (ano: number, mes: number) => ({
      OR: [
        { ano_referencia: { lt: ano } },
        { ano_referencia: ano, mes_referencia: { lte: mes } },
      ],
    });

    it('returns an empty AND when there are no filters', () => {
      expect(toMonitoringWhere({})).toEqual({ AND: [] });
    });

    it('builds the start condition only', () => {
      const f: MonitoringFilter = { start: { ano: 2026, mes: 3 } };

      expect(toMonitoringWhere(f)).toEqual({ AND: [startCondition(2026, 3)] });
    });

    it('builds the end condition only', () => {
      const f: MonitoringFilter = { end: { ano: 2026, mes: 9 } };

      expect(toMonitoringWhere(f)).toEqual({ AND: [endCondition(2026, 9)] });
    });

    it('builds both conditions for a range crossing the year boundary', () => {
      const f: MonitoringFilter = {
        start: { ano: 2025, mes: 11 },
        end: { ano: 2026, mes: 2 },
      };

      expect(toMonitoringWhere(f)).toEqual({
        AND: [startCondition(2025, 11), endCondition(2026, 2)],
      });
    });

    it('adds the partner filter', () => {
      expect(toMonitoringWhere({ partnerId: [1, 2] })).toEqual({
        AND: [{ id_parceira: { in: [1, 2] } }],
      });
    });

    it('skips the partner filter for an empty list', () => {
      expect(toMonitoringWhere({ partnerId: [] })).toEqual({ AND: [] });
    });

    it('keeps the order start, end, partners when all filters are set', () => {
      const f: MonitoringFilter = {
        start: { ano: 2026, mes: 1 },
        end: { ano: 2026, mes: 6 },
        partnerId: [5],
      };

      expect(toMonitoringWhere(f)).toEqual({
        AND: [
          startCondition(2026, 1),
          endCondition(2026, 6),
          { id_parceira: { in: [5] } },
        ],
      });
    });
  });

  // ─── monitoringOrderBy ───────────────────────────────────────────

  describe('monitoringOrderBy', () => {
    it('orders by reference year then month, ascending', () => {
      expect(monitoringOrderBy).toEqual([
        { ano_referencia: 'asc' },
        { mes_referencia: 'asc' },
      ]);
    });
  });

  // ─── Raw rows → responses ────────────────────────────────────────

  describe('raw row mappers (count normalisation)', () => {
    it.each([
      ['a number', 5, 5],
      ['a bigint', 5n, 5],
      ['a Decimal', new Prisma.Decimal('5'), 5],
      ['a fractional Decimal', new Prisma.Decimal('12.345'), 12.345],
      ['null', null, 0],
      ['zero', 0n, 0],
    ])('converts %s to a number', (_label, input, expected) => {
      const result = toWeeksByPartnerResponse({
        parceira: 'P1',
        semanas: input,
      } as WeeksByPartnerRow);

      expect(result.semanas).toBe(expected);
      expect(typeof result.semanas).toBe('number');
    });

    it('toRestrictionsResponse maps and converts every field', () => {
      const dataRef = new Date('2026-01-05T00:00:00.000Z');

      const result = toRestrictionsResponse({
        mes: '01/2026',
        data_ref: dataRef,
        total: 120n,
        sem_restricao: new Prisma.Decimal('95'),
      } as RestrictionsRow);

      expect(result).toEqual({
        mes: '01/2026',
        data_ref: dataRef,
        total: 120,
        sem_restricao: 95,
      });
      expect(result.data_ref).toBe(dataRef);
    });

    it('toGripResponse maps and converts every field', () => {
      const result = toGripResponse({
        semana: '04/01/2026',
        total: 10n,
        executada: 4n,
        executada_parcial: new Prisma.Decimal('3'),
        nao_executada: 2n,
        nao_informada: null,
      } as GripRow);

      expect(result).toEqual({
        semana: '04/01/2026',
        total: 10,
        executada: 4,
        executada_parcial: 3,
        nao_executada: 2,
        nao_informada: 0,
      });
    });

    it('toReschedulingReasonResponse maps fields and converts mo_nao_executada', () => {
      const dataProg = new Date('2026-02-10T00:00:00.000Z');

      const result = toReschedulingReasonResponse({
        ovnota: '123456',
        motivo: 'Chuva',
        observacao_execucao: null,
        data_prog: dataProg,
        id_obra: 234,
        responsavel: 'EDP',
        mo_nao_executada: new Prisma.Decimal('1234.5678'),
      } as ReschedulingReasonRow);

      expect(result).toEqual({
        ovnota: '123456',
        motivo: 'Chuva',
        observacao_execucao: null,
        data_prog: dataProg,
        id_obra: 234,
        responsavel: 'EDP',
        mo_nao_executada: 1234.5678,
      });
    });

    it('toReschedulingReasonResponse returns 0 when mo_nao_executada is null', () => {
      const result = toReschedulingReasonResponse({
        mo_nao_executada: null,
      } as ReschedulingReasonRow);

      expect(result.mo_nao_executada).toBe(0);
    });

    it('toSparklineAderencia maps and converts every field', () => {
      const result = toSparklineAderencia({
        parceira: 'P1',
        semana: '04/01/2026',
        total: 8n,
        executada: new Prisma.Decimal('6'),
      } as SparklineAderenciaRow);

      expect(result).toEqual({
        parceira: 'P1',
        semana: '04/01/2026',
        total: 8,
        executada: 6,
      });
    });

    it('toSparklineEliminacao maps and converts every field', () => {
      const result = toSparklineEliminacao({
        parceira: 'P2',
        semana: '11/01/2026',
        total: 9n,
        sem_restricao: null,
      } as SparklineEliminacaoRow);

      expect(result).toEqual({
        parceira: 'P2',
        semana: '11/01/2026',
        total: 9,
        sem_restricao: 0,
      });
    });

    it('produces JSON-serialisable output (no bigint left)', () => {
      const result = toGripResponse({
        semana: 'x',
        total: 1n,
        executada: 1n,
        executada_parcial: 1n,
        nao_executada: 1n,
        nao_informada: 1n,
      } as GripRow);

      expect(() => JSON.stringify(result)).not.toThrow();
    });
  });

  // ─── DTO → Prisma ────────────────────────────────────────────────

  describe('toIndicatorColumns', () => {
    it('maps every DTO field to its column', () => {
      expect(toIndicatorColumns(makeDto())).toEqual(EXPECTED_COLUMNS);
    });

    it('does not include key or audit columns', () => {
      const result = toIndicatorColumns(makeDto());

      [
        'id',
        'id_parceira',
        'ano_referencia',
        'mes_referencia',
        'criado_em',
      ].forEach((key) => expect(result).not.toHaveProperty(key));
    });

    it('keeps zero values and empty reflections', () => {
      const result = toIndicatorColumns(
        makeDto({ prazoMultas: 0, procReflexao: '' }),
      );

      expect(result.prazo_multas).toBe(0);
      expect(result.proc_reflexao).toBe('');
    });
  });

  describe('toMonitoringUpsertArgs', () => {
    const KEY = { id_parceira: 10, ano_referencia: 2026, mes_referencia: 11 };

    it('uses the unique partner/period key in where', () => {
      expect(toMonitoringUpsertArgs(makeDto()).where).toEqual({
        uk_parceira_periodo: KEY,
      });
    });

    it('updates only the indicator columns', () => {
      const { update } = toMonitoringUpsertArgs(makeDto());

      expect(update).toEqual(EXPECTED_COLUMNS);
      expect(update).not.toHaveProperty('id_parceira');
      expect(update).not.toHaveProperty('ano_referencia');
      expect(update).not.toHaveProperty('mes_referencia');
    });

    it('creates with the key plus the indicator columns', () => {
      expect(toMonitoringUpsertArgs(makeDto()).create).toEqual({
        ...KEY,
        ...EXPECTED_COLUMNS,
      });
    });

    it('reflects a different partner and period in where and create', () => {
      const args = toMonitoringUpsertArgs(
        makeDto({ idParceira: 3, anoReferencia: 2025, mesReferencia: 1 }),
      );
      const key = { id_parceira: 3, ano_referencia: 2025, mes_referencia: 1 };

      expect(args.where).toEqual({ uk_parceira_periodo: key });
      expect(args.create).toMatchObject(key);
    });
  });

  // ─── Prisma row → domain ─────────────────────────────────────────

  describe('toAdvancePartnerMonitoring', () => {
    it('maps every column to the camelCase domain entity', () => {
      expect(toAdvancePartnerMonitoring(makeRow())).toEqual({
        id: 99,
        partnerId: 10,
        referenceYear: 2026,
        referenceMonth: 11,

        processScheduledWeeks: 4,
        processScheduleAdherence: 90.25,
        processConstraintRemovalAdherence: 85.5,
        processReflection: 'proc text',

        deadlineExecutionAdherence: 75.75,
        deadlineFines: 15000.5,
        deadlineOverdueBacklog: 12,
        deadlineReflection: 'prazo text',

        reworkD5ResolutionTime: 5,
        reworkD5BacklogQuantity: 30,
        reworkD5BacklogValue: 25000.99,
        reworkRate: 3.5,
        reworkReflection: 'retr text',

        wpaIdleTime: 45,
        wpaBaseDepartureTime: 31,
        wpaOccupancy: 80.1,
        wpaAvailabilityAdherence: 95,
        wpaReflection: 'wpa text',

        customerComplaintsReceived: 20,
        customerOverdueComplaints: 10.01,
        customerComplaintsValidity: 15.15,
        customerReflection: 'cli text',

        createdAt: CREATED_AT,
      });
    });

    it('converts every Decimal to a primitive number', () => {
      const result = toAdvancePartnerMonitoring(makeRow());

      Object.entries(result)
        .filter(([, v]) => typeof v !== 'string' && !(v instanceof Date))
        .forEach(([key, v]) => {
          expect(typeof v, key).toBe('number');
          expect(v, key).not.toBeInstanceOf(Prisma.Decimal);
        });
    });

    it('does not leak snake_case columns into the entity', () => {
      const result = toAdvancePartnerMonitoring(makeRow());

      Object.keys(result).forEach((key) => expect(key).not.toContain('_'));
    });

    it('keeps the createdAt Date instance', () => {
      const result = toAdvancePartnerMonitoring(makeRow());

      expect(result.createdAt).toBe(CREATED_AT);
    });

    it('maps the precision limits of Decimal(15,2)', () => {
      const result = toAdvancePartnerMonitoring(
        makeRow({ prazo_multas: new Prisma.Decimal('9999999999999.99') }),
      );

      expect(result.deadlineFines).toBe(9999999999999.99);
    });

    it('keeps empty reflections as empty strings', () => {
      const result = toAdvancePartnerMonitoring(makeRow({ cli_reflexao: '' }));

      expect(result.customerReflection).toBe('');
    });
  });
});
