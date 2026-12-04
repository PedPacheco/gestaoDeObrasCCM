import type { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';

import { Prisma } from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
// Ajuste o caminho para a localização real da classe

const buildConfig = (value?: string) => {
  const getOrThrow = vi.fn((key: string) => {
    if (value === undefined) {
      throw new TypeError(`Configuration key "${key}" does not exist`);
    }
    return value;
  });
  return { config: { getOrThrow } as unknown as ConfigService, getOrThrow };
};

const createSchema = (value?: string) =>
  new DbSchema(buildConfig(value).config);

describe('DbSchema', () => {
  describe('constructor', () => {
    it('should read DB_SCHEMA with getOrThrow', () => {
      const { config, getOrThrow } = buildConfig('construcao_sp');

      new DbSchema(config);

      expect(getOrThrow).toHaveBeenCalledTimes(1);
      expect(getOrThrow).toHaveBeenCalledWith('DB_SCHEMA');
    });

    it('should propagate the error when DB_SCHEMA is not defined', () => {
      expect(() => createSchema(undefined)).toThrow(
        'Configuration key "DB_SCHEMA" does not exist',
      );
    });

    it.each([
      'construcao_sp',
      'public',
      '_private',
      'Schema1',
      'a',
      'schema_2025',
    ])('should accept the schema "%s"', (schema) => {
      expect(createSchema(schema).name).toBe(schema);
    });

    it.each([
      ['an empty string', ''],
      ['a leading digit', '1schema'],
      ['a hyphen', 'construcao-sp'],
      ['a dot', 'construcao.sp'],
      ['a space', 'construcao sp'],
      ['a leading space', ' construcao_sp'],
      ['a trailing line break', 'construcao_sp\n'],
      ['quotes', '"construcao_sp"'],
      ['accents', 'construção_sp'],
      ['a SQL injection attempt', 'public; DROP TABLE obras; --'],
    ])('should reject a schema with %s', (_, schema) => {
      // Cobre o "Iif"
      expect(() => createSchema(schema)).toThrow(
        `DB_SCHEMA inválido: ${schema}`,
      );
    });
  });

  describe('table', () => {
    const db = createSchema('construcao_sp');

    it('should return a raw SQL fragment with schema.table', () => {
      const sql = db.table('programacoes');

      expect(sql).toBeInstanceOf(Prisma.Sql);
      expect(sql.sql).toBe('construcao_sp.programacoes');
      expect(sql.values).toEqual([]);
    });

    it('should be inserted as SQL and not as a parameter in a Prisma.sql query', () => {
      const query = Prisma.sql`SELECT * FROM ${db.table('obras')} WHERE id = ${3336140}`;

      expect(query.sql).toBe('SELECT * FROM construcao_sp.obras WHERE id = ?');
      expect(query.text).toBe(
        'SELECT * FROM construcao_sp.obras WHERE id = $1',
      );
      expect(query.values).toEqual([3336140]);
    });

    it('should not validate the table name (comportamento atual: ver nota 1)', () => {
      expect(db.table('obras; DROP TABLE obras').sql).toBe(
        'construcao_sp.obras; DROP TABLE obras',
      );
    });
  });
});
