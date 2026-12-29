import {
  ArgumentsHost,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Ajuste os caminhos para a localização real dos ficheiros
import {
  DEFAULT_NEST_MESSAGES,
  FRIENDLY_MESSAGES,
  INTERNAL_ERROR_MESSAGE,
} from 'src/core/constants/error.constants';

import { CustomExceptionFilter } from 'src/core/error/customExpection.filter';
import {
  ConflictError,
  DomainError,
  NotFoundError,
  ValidationError,
} from 'src/domain/errors/domain.error';

/** Erro de domínio sem subclasse específica (deve dar 422). */
class OtherDomainError extends DomainError {}

const NOW = new Date('2025-06-16T01:00:00.000Z');
const URL = '/api/teste';

describe('CustomExceptionFilter', () => {
  let filter: CustomExceptionFilter;

  beforeEach(() => {
    filter = new CustomExceptionFilter();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Executa o filtro e devolve o status e o corpo enviados na resposta. */
  const run = (exception: unknown) => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: URL }),
      }),
    } as unknown as ArgumentsHost;

    filter.catch(exception, host);

    return {
      status: status.mock.calls[0][0] as number,
      body: json.mock.calls[0][0] as Record<string, unknown>,
    };
  };

  describe('formato da resposta', () => {
    it('should send statusCode, path, message and timestamp', () => {
      const { status, body } = run(new ConflictException('Registo duplicado'));

      expect(status).toBe(HttpStatus.CONFLICT);
      expect(body).toEqual({
        statusCode: HttpStatus.CONFLICT,
        path: URL,
        message: 'Registo duplicado',
        timestamp: '2025-06-16T01:00:00.000Z',
      });
    });
  });

  describe('HttpException', () => {
    it('should keep a custom message', () => {
      const { status, body } = run(
        new BadRequestException('Data inicial inválida'),
      );

      expect(status).toBe(HttpStatus.BAD_REQUEST);
      expect(body.message).toBe('Data inicial inválida');
    });

    it('should use exception.message when the response is a string', () => {
      // Cobre o "else E{": getResponse() devolve 'Texto simples', sem a chave message
      const { status, body } = run(
        new HttpException('Texto simples', HttpStatus.FORBIDDEN),
      );

      expect(status).toBe(HttpStatus.FORBIDDEN);
      expect(body.message).toBe('Texto simples');
    });

    it('should keep an object message as is', () => {
      const message = { field: 'email', reason: 'duplicado' };

      const { body } = run(new HttpException({ message }, HttpStatus.CONFLICT));

      expect(body.message).toEqual(message);
    });

    describe('mensagens de validação (array)', () => {
      it('should prefix each message with "O campo"', () => {
        const { body } = run(
          new BadRequestException([
            'email must be an email',
            'name should not be empty',
          ]),
        );

        expect(body.message).toEqual([
          'O campo email must be an email',
          'O campo name should not be empty',
        ]);
      });

      it('should use only the last part of nested fields', () => {
        const { body } = run(
          new BadRequestException(['endereco.cep must be a string']),
        );

        expect(body.message).toEqual(['O campo cep must be a string']);
      });

      it('should keep messages that do not match the pattern', () => {
        // Cobre o "Eif (match)": sem espaço, a regex não encontra campo e mensagem
        const { body } = run(
          new BadRequestException(['invalido', 'email must be an email']),
        );

        expect(body.message).toEqual([
          'invalido',
          'O campo email must be an email',
        ]);
      });
    });

    describe('mensagens vazias ou por omissão', () => {
      it.each([
        ['undefined', undefined],
        ['null', null],
        ['an empty object', {}],
      ])(
        'should use the friendly message when the message is %s',
        (_, message) => {
          const { body } = run(
            new HttpException({ message }, HttpStatus.BAD_REQUEST),
          );

          expect(body.message).toBe(FRIENDLY_MESSAGES[HttpStatus.BAD_REQUEST]);
        },
      );

      it('should replace a default Nest message with the friendly message', () => {
        const { body } = run(
          new HttpException(
            { message: DEFAULT_NEST_MESSAGES[0] },
            HttpStatus.UNAUTHORIZED,
          ),
        );

        expect(body.message).toBe(FRIENDLY_MESSAGES[HttpStatus.UNAUTHORIZED]);
      });

      it('should fall back to exception.message when there is no friendly message for the status', () => {
        const exception = new HttpException(
          { message: null },
          HttpStatus.I_AM_A_TEAPOT,
        );

        const { status, body } = run(exception);

        expect(status).toBe(HttpStatus.I_AM_A_TEAPOT);
        expect(body.message).toBe(exception.message);
      });
    });

    describe('mensagens técnicas do Nest', () => {
      it('should replace "Cannot GET ..." (rota inexistente) with the friendly 404 message', () => {
        // Cobre o "Iif" do 404
        const { status, body } = run(
          new NotFoundException('Cannot GET /api/rota-inexistente'),
        );

        expect(status).toBe(HttpStatus.NOT_FOUND);
        expect(body.message).toBe(FRIENDLY_MESSAGES[HttpStatus.NOT_FOUND]);
      });

      it('should keep a custom 404 message without "Cannot"', () => {
        const { body } = run(new NotFoundException('Obra não encontrada'));

        expect(body.message).toBe('Obra não encontrada');
      });

      it('should replace "Validation failed" (ParseIntPipe) with the friendly 400 message', () => {
        // Cobre o "Iif" do 400
        const { status, body } = run(
          new BadRequestException(
            'Validation failed (numeric string is expected)',
          ),
        );

        expect(status).toBe(HttpStatus.BAD_REQUEST);
        expect(body.message).toBe(FRIENDLY_MESSAGES[HttpStatus.BAD_REQUEST]);
      });

      it('should not apply the "Cannot" rule to other status codes', () => {
        const { body } = run(
          new ConflictException('Cannot delete: registo em uso'),
        );

        expect(body.message).toBe('Cannot delete: registo em uso');
      });
    });
  });

  describe('DomainError', () => {
    it.each([
      [
        'ValidationError',
        new ValidationError('Quantidade inválida'),
        HttpStatus.BAD_REQUEST,
      ],
      [
        'NotFoundError',
        new NotFoundError('Nota não encontrada'),
        HttpStatus.NOT_FOUND,
      ],
      [
        'ConflictError',
        new ConflictError('Nota já existe'),
        HttpStatus.CONFLICT,
      ],
      [
        'another DomainError',
        new OtherDomainError('Regra violada'),
        HttpStatus.UNPROCESSABLE_ENTITY,
      ],
      [
        'another DomainError',
        new OtherDomainError('Não foi possível processar a solicitação'),
        HttpStatus.UNPROCESSABLE_ENTITY,
      ],
    ])(
      'should map %s to status %i and keep its message',
      (_, error, expectedStatus) => {
        const { status, body } = run(error);

        expect(status).toBe(expectedStatus);
        expect(body.message).toBe(error.message);
      },
    );

    it('uses the domain fallback message when the domain error message is empty', () => {
      const { status, body } = run(new OtherDomainError(''));

      expect(status).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
      expect(body.message).toBe(
        'Não foi possível processar a solicitação',
      );
    });

    it('should use the friendly message when the domain error has no message', () => {
      const { status, body } = run(new NotFoundError(''));

      expect(status).toBe(HttpStatus.NOT_FOUND);
      expect(body.message).toBe(FRIENDLY_MESSAGES[HttpStatus.NOT_FOUND]);
    });
  });

  describe('erros desconhecidos', () => {
    it.each([
      ['an Error', new Error('connection refused at 10.0.0.1')],
      ['a string', 'boom'],
      ['null', null],
      ['undefined', undefined],
    ])('should return 500 with the generic message for %s', (_, exception) => {
      const { status, body } = run(exception);

      expect(status).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(body.message).toBe(INTERNAL_ERROR_MESSAGE);
    });

    it('should not expose the original error message', () => {
      const { body } = run(
        new Error('password authentication failed for user "admin"'),
      );

      expect(JSON.stringify(body)).not.toContain(
        'password authentication failed',
      );
    });
  });
});
