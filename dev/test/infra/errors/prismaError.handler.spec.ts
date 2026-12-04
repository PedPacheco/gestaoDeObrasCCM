import { toRepositoryError } from 'src/infra/errors/prismaError.handler';
import { RepositoryError } from 'src/infra/errors/repository.error';
import { Prisma } from 'src/infra/generated/prisma/client';
import { describe, expect, it } from 'vitest';

// Ajuste os caminhos para a localização real dos ficheiros

const OPERATION = 'ContingencyRepository.create';
const CLIENT_VERSION = 'test';

function knownError(code: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError(`Erro Prisma ${code}`, {
    code,
    clientVersion: CLIENT_VERSION,
    meta,
  });
}

function rawQueryError(sqlState?: string, message = 'raw query failed') {
  return knownError(
    'P2010',
    sqlState ? { code: sqlState, message } : undefined,
  );
}

function expectRepositoryError(
  result: RepositoryError,
  message: string,
  code: string,
) {
  expect(result).toBeInstanceOf(RepositoryError);
  expect(result).toMatchObject({ message, code, operation: OPERATION });
}

describe('toRepositoryError', () => {
  describe('RepositoryError já existente', () => {
    it('should return the same instance without wrapping it again', () => {
      const original = new RepositoryError(
        'Já tratado',
        'CONFLICT',
        'outra.operacao',
        null,
      );

      expect(toRepositoryError(original, OPERATION)).toBe(original);
    });
  });

  describe('PrismaClientKnownRequestError', () => {
    it.each(['P1001', 'P1002', 'P1008', 'P1017', 'P2024'])(
      'should map connection code %s to UNAVAILABLE',
      (code) => {
        const result = toRepositoryError(knownError(code), OPERATION);

        expectRepositoryError(
          result,
          'Base de dados indisponível ou sem resposta. Tente novamente.',
          'UNAVAILABLE',
        );
      },
    );

    it.each([
      ['P2002', 'Já existe um registo com estes dados.', 'CONFLICT'],
      ['P2025', 'Registo não encontrado.', 'NOT_FOUND'],
      [
        'P2000',
        'Um dos valores excede o tamanho máximo permitido.',
        'INVALID_DATA',
      ],
      ['P2011', 'Falta preencher um campo obrigatório.', 'INVALID_DATA'],
      ['P2012', 'Falta preencher um campo obrigatório.', 'INVALID_DATA'],
    ])('should map %s to "%s" (%s)', (code, message, repoCode) => {
      const result = toRepositoryError(knownError(code), OPERATION);

      expectRepositoryError(result, message, repoCode);
    });

    it('should map unhandled Prisma codes to UNKNOWN', () => {
      const result = toRepositoryError(knownError('P2034'), OPERATION);

      expectRepositoryError(
        result,
        'Erro inesperado ao aceder à base de dados.',
        'UNKNOWN',
      );
    });

    it('should keep the original error', () => {
      const error = knownError('P2002');

      const result = toRepositoryError(error, OPERATION);

      expect(result.originalError).toBe(error);
    });
  });

  describe('P2003 – chave estrangeira', () => {
    it.each([
      ['fk_parceira', 'A parceira indicada não existe.'],
      ['fk_usuario_contingencia', 'O utilizador indicado não existe.'],
    ])('should use the specific message for %s', (fk, message) => {
      const result = toRepositoryError(
        knownError('P2003', { field_name: fk }),
        OPERATION,
      );

      expectRepositoryError(result, message, 'FOREIGN_KEY');
    });

    it('should find the FK name inside nested meta values', () => {
      const result = toRepositoryError(
        knownError('P2003', { constraint: { name: 'fk_parceira (index)' } }),
        OPERATION,
      );

      expectRepositoryError(
        result,
        'A parceira indicada não existe.',
        'FOREIGN_KEY',
      );
    });

    it.each([
      ['an unknown FK', { field_name: 'fk_outra_tabela' }],
      ['no meta', undefined],
    ])('should use the generic message when there is %s', (_, meta) => {
      const result = toRepositoryError(knownError('P2003', meta), OPERATION);

      expectRepositoryError(
        result,
        'Referência inválida a um registo relacionado.',
        'FOREIGN_KEY',
      );
    });
  });

  describe('P2010 – erros de $queryRaw', () => {
    it.each(['22007', '22008', '22P02'])(
      'should map SQLSTATE %s to INVALID_DATA',
      (sqlState) => {
        const result = toRepositoryError(rawQueryError(sqlState), OPERATION);

        expectRepositoryError(
          result,
          'Parâmetros de consulta inválidos.',
          'INVALID_DATA',
        );
      },
    );

    it('should map SQLSTATE 23503 to FOREIGN_KEY with the specific message', () => {
      const error = rawQueryError(
        '23503',
        'insert or update violates foreign key constraint "fk_usuario_contingencia"',
      );

      const result = toRepositoryError(error, OPERATION);

      expectRepositoryError(
        result,
        'O utilizador indicado não existe.',
        'FOREIGN_KEY',
      );
    });

    it('should map SQLSTATE 23503 with an unknown FK to the generic message', () => {
      const result = toRepositoryError(
        rawQueryError('23503', 'violates "fk_xpto"'),
        OPERATION,
      );

      expectRepositoryError(
        result,
        'Referência inválida a um registo relacionado.',
        'FOREIGN_KEY',
      );
    });

    it('should map SQLSTATE 57014 (timeout) to UNAVAILABLE', () => {
      const result = toRepositoryError(rawQueryError('57014'), OPERATION);

      expectRepositoryError(
        result,
        'A consulta demorou demasiado tempo.',
        'UNAVAILABLE',
      );
    });

    it.each([
      ['an unmapped SQLSTATE', '42P01'],
      ['no SQLSTATE', undefined],
    ])('should map %s to UNKNOWN', (_, sqlState) => {
      const result = toRepositoryError(rawQueryError(sqlState), OPERATION);

      expectRepositoryError(result, 'Erro ao executar a consulta.', 'UNKNOWN');
    });
  });

  describe('outros erros do Prisma', () => {
    it('should map PrismaClientValidationError to INVALID_DATA', () => {
      const error = new Prisma.PrismaClientValidationError('Argument missing', {
        clientVersion: CLIENT_VERSION,
      });

      const result = toRepositoryError(error, OPERATION);

      expectRepositoryError(
        result,
        'Os dados enviados para a base de dados são inválidos.',
        'INVALID_DATA',
      );
    });

    it('should map PrismaClientInitializationError to UNAVAILABLE', () => {
      const error = new Prisma.PrismaClientInitializationError(
        "Can't reach database server",
        CLIENT_VERSION,
        'P1001',
      );

      const result = toRepositoryError(error, OPERATION);

      expectRepositoryError(
        result,
        'Não foi possível ligar à base de dados.',
        'UNAVAILABLE',
      );
    });
  });

  describe('erros desconhecidos', () => {
    it.each([
      ['an Error', new Error('boom')],
      ['a string', 'boom'],
      ['null', null],
      ['undefined', undefined],
    ])('should map %s to UNKNOWN', (_, error) => {
      const result = toRepositoryError(error, OPERATION);

      expectRepositoryError(
        result,
        'Erro inesperado ao aceder à base de dados.',
        'UNKNOWN',
      );
    });

    it.each([
      ['an Error', new Error('boom')],
      ['a string', 'boom'],
      ['null', null],
    ])('should keep %s as originalError', (_, error) => {
      expect(toRepositoryError(error, OPERATION).originalError).toBe(error);
    });
  });
});
