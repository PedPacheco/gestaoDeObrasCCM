// src/interface/helpers/applyPartnerScope.helper.spec.ts
import {
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';

import { TipoUsuario } from 'src/domain/entities/user.entity';
import {
  PARTNER_NOT_DEFINED,
  applyInsufficientPermission,
  applyPartnerScope,
  getPartnerScope,
  resolvePartnerScope,
} from 'src/interface/helpers/applyPartnerScope.helper';
import type {
  AuthenticatedRequest,
  JwtPayload,
  PartnerScope,
} from 'src/interface/types';

const makeUser = (overrides: Partial<JwtPayload> = {}) =>
  ({ ...overrides }) as JwtPayload;

const makeReq = (partnerScope?: PartnerScope) =>
  ({ partnerScope }) as unknown as AuthenticatedRequest;

type Filters = {
  startDate?: string;
  idParceira?: number | number[];
  insufficientPermission?: boolean;
};

describe('applyPartnerScope.helper', () => {
  describe('PARTNER_NOT_DEFINED', () => {
    it('should be the ID of the "NÃO DEFINIDO" partner', () => {
      expect(PARTNER_NOT_DEFINED).toBe(1);
    });
  });

  describe('resolvePartnerScope', () => {
    it('should not restrict an INTERNO user', () => {
      const user = makeUser({ userType: TipoUsuario.INTERNO, areaId: 8 });

      expect(resolvePartnerScope(user)).toEqual({});
    });

    it('should ignore partnerId when the user is not PARCEIRA', () => {
      const user = makeUser({ userType: TipoUsuario.INTERNO, partnerId: 42 });

      expect(resolvePartnerScope(user)).toEqual({});
    });

    it('should not restrict a user without userType', () => {
      expect(resolvePartnerScope(makeUser())).toEqual({});
    });

    it('should restrict a PARCEIRA user to their own partner', () => {
      const user = makeUser({ userType: TipoUsuario.PARCEIRA, partnerId: 42 });

      expect(resolvePartnerScope(user)).toEqual({ idParceira: [42] });
    });

    it.each([
      ['undefined', undefined],
      ['null', null],
      ['a numeric string', '42'],
      ['a decimal', 1.5],
      ['NaN', Number.NaN],
      ['Infinity', Number.POSITIVE_INFINITY],
      ['PARTNER_NOT_DEFINED', PARTNER_NOT_DEFINED],
    ])('should block a PARCEIRA user when partnerId is %s', (_, partnerId) => {
      const user = makeUser({
        userType: TipoUsuario.PARCEIRA,
        partnerId: partnerId as number,
      });

      expect(() => resolvePartnerScope(user)).toThrow(ForbiddenException);
      expect(() => resolvePartnerScope(user)).toThrow(
        'Usuário parceiro sem parceira vinculada',
      );
    });

    // Documenta o comportamento atual: só o ID 1 é rejeitado explicitamente
    it.each([0, -5])(
      'should currently accept partnerId = %p (review if invalid)',
      (partnerId) => {
        const user = makeUser({ userType: TipoUsuario.PARCEIRA, partnerId });

        expect(resolvePartnerScope(user)).toEqual({ idParceira: [partnerId] });
      },
    );

    it('should return a new scope object on every call', () => {
      const user = makeUser({ userType: TipoUsuario.PARCEIRA, partnerId: 42 });

      expect(resolvePartnerScope(user)).not.toBe(resolvePartnerScope(user));
    });
  });

  describe('getPartnerScope', () => {
    it('should throw when the guard has not set partnerScope', () => {
      const req = makeReq(undefined);

      expect(() => getPartnerScope(req)).toThrow(InternalServerErrorException);
      expect(() => getPartnerScope(req)).toThrow(
        'Restrição de parceira não resolvida: falta o AreaViewGuard no endpoint',
      );
    });

    // {} é um objeto truthy: "sem restrição" não pode ser confundido com "guard não correu"
    it('should accept an empty scope (unrestricted user)', () => {
      expect(getPartnerScope(makeReq({}))).toEqual({});
    });

    it('should return the exact scope set by the guard', () => {
      const scope = { idParceira: [42] };

      expect(getPartnerScope(makeReq(scope))).toBe(scope);
    });
  });

  describe('applyPartnerScope', () => {
    it('should add idParceira when the query does not have it', () => {
      const filters: Filters = { startDate: '2025-01-01' };

      expect(applyPartnerScope(filters, makeReq({ idParceira: [42] }))).toEqual(
        {
          startDate: '2025-01-01',
          idParceira: [42],
        },
      );
    });

    it('should override idParceira from the query (bypass attempt)', () => {
      const filters: Filters = {
        startDate: '2025-01-01',
        idParceira: [99, 100],
      };

      const result = applyPartnerScope(filters, makeReq({ idParceira: [42] }));

      expect(result.idParceira).toEqual([42]);
    });

    it('should override a single numeric idParceira from the query', () => {
      const filters: Filters = { idParceira: 99 };

      const result = applyPartnerScope(filters, makeReq({ idParceira: [42] }));

      expect(result.idParceira).toEqual([42]);
    });

    it('should not mutate the original filters', () => {
      const filters: Filters = { startDate: '2025-01-01', idParceira: [99] };
      const snapshot = structuredClone(filters);

      const result = applyPartnerScope(filters, makeReq({ idParceira: [42] }));

      expect(filters).toEqual(snapshot);
      expect(result).not.toBe(filters);
    });

    it('should return the same filters when there is no restriction', () => {
      const filters: Filters = { startDate: '2025-01-01', idParceira: [99] };

      const result = applyPartnerScope(filters, makeReq({}));

      expect(result).toBe(filters);
      expect(result.idParceira).toEqual([99]);
    });

    it('should not touch insufficientPermission', () => {
      const filters: Filters = { insufficientPermission: false };

      const result = applyPartnerScope(filters, makeReq({ idParceira: [42] }));

      expect(result.insufficientPermission).toBe(false);
    });

    it('should throw when the guard has not run', () => {
      expect(() => applyPartnerScope({}, makeReq(undefined))).toThrow(
        InternalServerErrorException,
      );
    });
  });

  describe('applyInsufficientPermission', () => {
    it('should set insufficientPermission for a restricted user', () => {
      const filters: Filters = { startDate: '2025-01-01' };

      expect(
        applyInsufficientPermission(filters, makeReq({ idParceira: [42] })),
      ).toEqual({ startDate: '2025-01-01', insufficientPermission: true });
    });

    it('should override insufficientPermission = false from the query (bypass attempt)', () => {
      const filters: Filters = { insufficientPermission: false };

      const result = applyInsufficientPermission(
        filters,
        makeReq({ idParceira: [42] }),
      );

      expect(result.insufficientPermission).toBe(true);
    });

    it('should not add idParceira', () => {
      const result = applyInsufficientPermission(
        {} as Filters,
        makeReq({ idParceira: [42] }),
      );

      expect(result).not.toHaveProperty('idParceira');
    });

    it('should not mutate the original filters', () => {
      const filters: Filters = { startDate: '2025-01-01' };
      const snapshot = structuredClone(filters);

      const result = applyInsufficientPermission(
        filters,
        makeReq({ idParceira: [42] }),
      );

      expect(filters).toEqual(snapshot);
      expect(result).not.toBe(filters);
    });

    it('should return the same filters when there is no restriction', () => {
      const filters: Filters = { insufficientPermission: false };

      const result = applyInsufficientPermission(filters, makeReq({}));

      expect(result).toBe(filters);
      expect(result.insufficientPermission).toBe(false);
    });

    it('should throw when the guard has not run', () => {
      expect(() => applyInsufficientPermission({}, makeReq(undefined))).toThrow(
        InternalServerErrorException,
      );
    });
  });

  // Fluxo completo: o que o guard decide é o que chega aos filtros
  describe('integration: resolvePartnerScope → apply*', () => {
    const reqFor = (user: JwtPayload) => makeReq(resolvePartnerScope(user));

    it('should restrict a PARCEIRA user to their partner and mark restricted data', () => {
      const req = reqFor(
        makeUser({ userType: TipoUsuario.PARCEIRA, partnerId: 42 }),
      );
      const filters: Filters = {
        idParceira: [99],
        insufficientPermission: false,
      };

      const result = applyInsufficientPermission(
        applyPartnerScope(filters, req),
        req,
      );

      expect(result).toEqual({
        idParceira: [42],
        insufficientPermission: true,
      });
    });

    it('should keep the filters unchanged for an INTERNO user', () => {
      const req = reqFor(
        makeUser({ userType: TipoUsuario.INTERNO, areaId: 8 }),
      );
      const filters: Filters = {
        idParceira: [99],
        insufficientPermission: false,
      };

      const result = applyInsufficientPermission(
        applyPartnerScope(filters, req),
        req,
      );

      expect(result).toBe(filters);
    });
  });
});
