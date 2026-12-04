import { describe, expect, it } from 'vitest';

import type { CreateContingencyData } from 'src/domain/types';
import {
  GROUP_FIELD_COLUMN,
  toCapacityByYearMonth,
  toContingencyGroupItem,
  toContingencyResourceDispatchesRow,
  toCreateContingencyInput,
  toCsdQuantityItem,
  toEmergencyTeam,
  toPartnerQuantityItems,
  toRecentContingency,
} from 'src/infra/mappers/contingencyResources.mapper';
import {
  CapacityByYearMonthRow,
  CsdQuantityRow,
  EmergencyTeamRow,
  FindContingencyResourceDispatchesRow,
  GroupByFieldRow,
  PartnerNameRow,
  PartnerQuantityRow,
  RecentContingencyRow,
} from 'src/infra/types';

/** Cria uma linha parcial com o tipo da linha completa (só para testes). */
const row = <T>(value: Partial<Record<keyof T, unknown>>): T =>
  value as unknown as T;

const AVAILABILITY_DATE = new Date('2025-06-15T00:00:00.000Z');
const CREATED_AT = new Date('2025-06-16T01:00:00.000Z');

describe('contingency.mapper', () => {
  describe('GROUP_FIELD_COLUMN', () => {
    it('should map each domain group field to its database column', () => {
      expect(GROUP_FIELD_COLUMN).toEqual({
        laborType: 'tipo_recurso_mao_obra',
        teamType: 'tipo_recurso_equipe',
      });
    });
  });

  describe('toCreateContingencyInput', () => {
    const data = {
      availabilityDate: AVAILABILITY_DATE,
      partnerId: 10,
      laborType: 'Eletricista',
      laborQuantity: 5,
      teamType: 'Linha viva',
      teamQuantity: 2,
      allocatedCsd: 'CSD Norte',
      userId: 99,
    } as CreateContingencyData;

    it('should map the domain data to the Prisma create input', () => {
      expect(toCreateContingencyInput(data)).toStrictEqual({
        dia_disponibilidade: AVAILABILITY_DATE,
        id_parceira: 10,
        tipo_recurso_mao_obra: 'Eletricista',
        quantidade_mao_obra: 5,
        tipo_recurso_equipe: 'Linha viva',
        quantidade_equipe: 2,
        disponibilizado_csd: 'CSD Norte',
        id_usuario: 99,
      });
    });

    it('should keep the same Date instance (no timezone conversion)', () => {
      expect(toCreateContingencyInput(data).dia_disponibilidade).toBe(
        AVAILABILITY_DATE,
      );
    });
  });

  describe('toRecentContingency', () => {
    it('should map the row with user and partner names', () => {
      const result = toRecentContingency(
        row<RecentContingencyRow>({
          id: 1,
          dia_disponibilidade: AVAILABILITY_DATE,
          novo_tabela_usuarios: { nome: 'João Silva' },
          turmas: { turma: 'Parceira A' },
        }),
      );

      expect(result).toEqual({
        id: 1,
        availabilityDate: AVAILABILITY_DATE,
        userName: 'João Silva',
        partner: 'Parceira A',
      });
    });

    it.each([
      ['the relations are null', null, null],
      ['the relations are undefined', undefined, undefined],
      ['the names are null', { nome: null }, { turma: null }],
    ])('should return null names when %s', (_, user, partner) => {
      const result = toRecentContingency(
        row<RecentContingencyRow>({
          id: 1,
          dia_disponibilidade: AVAILABILITY_DATE,
          novo_tabela_usuarios: user,
          turmas: partner,
        }),
      );

      expect(result.userName).toBeNull();
      expect(result.partner).toBeNull();
    });
  });

  describe('toContingencyGroupItem', () => {
    const groupRow = row<GroupByFieldRow>({
      tipo_recurso_mao_obra: 'Eletricista',
      tipo_recurso_equipe: 'Linha viva',
      quantidade_mao_obra: 5,
      quantidade_equipe: 2,
    });

    it.each([
      ['tipo_recurso_mao_obra', 'Eletricista'],
      ['tipo_recurso_equipe', 'Linha viva'],
    ] as const)('should use the value of column %s as name', (column, name) => {
      expect(toContingencyGroupItem(groupRow, column)).toEqual({
        name,
        laborQuantity: 5,
        teamsQuantity: 2,
      });
    });

    it.each([null, undefined])(
      'should return null when the column value is %s',
      (value) => {
        const result = toContingencyGroupItem(
          row<GroupByFieldRow>({ ...groupRow, tipo_recurso_mao_obra: value }),
          'tipo_recurso_mao_obra',
        );

        expect(result).toBeNull();
      },
    );

    it.each([null, undefined])('should default %s quantities to 0', (value) => {
      const result = toContingencyGroupItem(
        row<GroupByFieldRow>({
          tipo_recurso_mao_obra: 'Eletricista',
          quantidade_mao_obra: value,
          quantidade_equipe: value,
        }),
        'tipo_recurso_mao_obra',
      );

      expect(result).toEqual({
        name: 'Eletricista',
        laborQuantity: 0,
        teamsQuantity: 0,
      });
    });

    it('should keep 0 quantities as 0', () => {
      const result = toContingencyGroupItem(
        row<GroupByFieldRow>({
          tipo_recurso_equipe: 'Linha viva',
          quantidade_mao_obra: 0,
          quantidade_equipe: 0,
        }),
        'tipo_recurso_equipe',
      );

      expect(result).toEqual({
        name: 'Linha viva',
        laborQuantity: 0,
        teamsQuantity: 0,
      });
    });
  });

  describe('toPartnerQuantityItems', () => {
    const partners = [
      row<PartnerNameRow>({ id: 10, turma: 'Parceira A' }),
      row<PartnerNameRow>({ id: 20, turma: 'Parceira B' }),
    ];

    it('should replace the partner id with its name', () => {
      const result = toPartnerQuantityItems(
        [
          row<PartnerQuantityRow>({
            id_parceira: 10,
            quantidade_mao_obra: 5,
            quantidade_equipe: 2,
          }),
        ],
        partners,
      );

      expect(result).toEqual([
        { name: 'Parceira A', laborQuantity: 5, teamsQuantity: 2 },
      ]);
    });

    it('should use the id as name when the partner is not found', () => {
      const result = toPartnerQuantityItems(
        [
          row<PartnerQuantityRow>({
            id_parceira: 30,
            quantidade_mao_obra: 1,
            quantidade_equipe: 1,
          }),
        ],
        partners,
      );

      expect(result[0].name).toBe('30');
    });

    it('should return one item per row, without aggregating and keeping the order', () => {
      const result = toPartnerQuantityItems(
        [
          row<PartnerQuantityRow>({
            id_parceira: 20,
            quantidade_mao_obra: 1,
            quantidade_equipe: 0,
          }),
          row<PartnerQuantityRow>({
            id_parceira: 10,
            quantidade_mao_obra: 2,
            quantidade_equipe: 1,
          }),
          row<PartnerQuantityRow>({
            id_parceira: 10,
            quantidade_mao_obra: 3,
            quantidade_equipe: null,
          }),
        ],
        partners,
      );

      expect(result).toEqual([
        { name: 'Parceira B', laborQuantity: 1, teamsQuantity: 0 },
        { name: 'Parceira A', laborQuantity: 2, teamsQuantity: 1 },
        { name: 'Parceira A', laborQuantity: 3, teamsQuantity: 0 },
      ]);
    });

    it('should return an empty list when there are no rows', () => {
      expect(toPartnerQuantityItems([], partners)).toEqual([]);
    });
  });

  describe('toCsdQuantityItem', () => {
    it('should use disponibilizado_csd as name', () => {
      const result = toCsdQuantityItem(
        row<CsdQuantityRow>({
          disponibilizado_csd: 'CSD Norte',
          quantidade_mao_obra: 4,
          quantidade_equipe: 1,
        }),
      );

      expect(result).toEqual({
        name: 'CSD Norte',
        laborQuantity: 4,
        teamsQuantity: 1,
      });
    });

    it('should default null quantities to 0', () => {
      const result = toCsdQuantityItem(
        row<CsdQuantityRow>({
          disponibilizado_csd: 'CSD Norte',
          quantidade_mao_obra: null,
          quantidade_equipe: null,
        }),
      );

      expect(result).toEqual({
        name: 'CSD Norte',
        laborQuantity: 0,
        teamsQuantity: 0,
      });
    });
  });

  describe('toCapacityByYearMonth', () => {
    // Em $queryRaw, o ano pode chegar como bigint, string ou number
    it.each([
      ['bigint', 2025n],
      ['string', '2025'],
      ['number', 2025],
    ])('should convert the year from %s to number', (_, ano) => {
      const result = toCapacityByYearMonth(
        row<CapacityByYearMonthRow>({
          ano,
          mes: 6,
          capacidade: 100,
          valor: 80,
        }),
      );

      expect(result).toEqual({
        year: 2025,
        month: 6,
        capacity: 100,
        value: 80,
      });
      expect(typeof result.year).toBe('number');
    });
  });

  describe('toEmergencyTeam', () => {
    it('should map the row to the domain', () => {
      const result = toEmergencyTeam(
        row<EmergencyTeamRow>({
          ano: 2025,
          mes: 6,
          tipo: 'Linha viva',
          quantidade: 3,
          valor: 1500,
        }),
      );

      expect(result).toEqual({
        year: 2025,
        month: 6,
        type: 'Linha viva',
        quantity: 3,
        value: 1500,
      });
    });
  });

  describe('toContingencyResourceDispatchesRow', () => {
    const dispatchRow = row<FindContingencyResourceDispatchesRow>({
      disponibilizado_csd: 'CSD Norte',
      dia_disponibilidade: AVAILABILITY_DATE,
      criado_em: CREATED_AT,
      quantidade_mao_obra: 5,
      tipo_recurso_mao_obra: 'Eletricista',
      quantidade_equipe: 2,
      tipo_recurso_equipe: 'Linha viva',
      turmas: { turma: 'Parceira A' },
      novo_tabela_usuarios: { nome: 'João Silva' },
    });

    it('should map the row to the domain', () => {
      expect(toContingencyResourceDispatchesRow(dispatchRow)).toStrictEqual({
        allocatedCsd: 'CSD Norte',
        availabilityDate: AVAILABILITY_DATE,
        createdAt: CREATED_AT,
        laborQuantity: 5,
        laborType: 'Eletricista',
        teamQuantity: 2,
        teamType: 'Linha viva',
        partner: 'Parceira A',
        user: 'João Silva',
      });
    });

    it('should keep createdAt as the original UTC instant', () => {
      const result = toContingencyResourceDispatchesRow(dispatchRow);

      expect(result.createdAt.toISOString()).toBe('2025-06-16T01:00:00.000Z');
    });
  });
});
