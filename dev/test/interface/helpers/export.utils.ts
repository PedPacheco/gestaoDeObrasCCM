import { Provider, Type } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Response } from 'express';
import { expect, vi, type Mocked } from 'vitest';

import {
  AreaEditGuard,
  AreaViewGuard,
} from 'src/core/guards/newPermission.guard';
import { TipoUsuario } from 'src/domain/entities/user.entity';
import { XLSX_CONTENT_TYPE } from 'src/interface/helpers/export.helpers';
import type {
  AuthenticatedRequest,
  JwtPayload,
  PartnerScope,
} from 'src/interface/types';

// ─────────────────────────────────────────────
// Factories
// ─────────────────────────────────────────────

export function makeMockResponse(): Mocked<Response> {
  return {
    setHeader: vi.fn(),
    send: vi.fn(),
  } as unknown as Mocked<Response>;
}

/**
 * Simula um request depois de passar pelo AreaViewGuard.
 * - Por omissão: utilizador INTERNO, sem restrição (`partnerScope: {}`).
 * - Para simular uma parceira: `makePartnerReq(10)`.
 * - Para simular um endpoint sem guard: `makeReq({ partnerScope: undefined })`.
 */
export function makeReq(
  overrides: {
    user?: Partial<JwtPayload>;
    partnerScope?: PartnerScope;
  } = {},
): AuthenticatedRequest {
  return {
    user: { sub: 1, userType: TipoUsuario.INTERNO, ...overrides.user },
    partnerScope: 'partnerScope' in overrides ? overrides.partnerScope : {},
  } as unknown as AuthenticatedRequest;
}

/** Request de um utilizador de parceira, já restrito pelo guard. */
export function makePartnerReq(partnerId: number): AuthenticatedRequest {
  return makeReq({
    user: { userType: TipoUsuario.PARCEIRA, partnerId },
    partnerScope: { idParceira: [partnerId] },
  });
}

// ─────────────────────────────────────────────
// Nest testing module
// ─────────────────────────────────────────────

/** Cria um provider mockado com `vi.fn()` para cada método informado. */
export function mockProvider<T>(
  token: Type<T>,
  methods: Array<keyof T & string>,
): Provider {
  return {
    provide: token,
    useValue: Object.fromEntries(methods.map((m) => [m, vi.fn()])),
  };
}

export function createExportTestingModule(
  controller: Type<unknown>,
  providers: Provider[],
): Promise<TestingModule> {
  return Test.createTestingModule({
    controllers: [controller],
    providers,
  })
    .overrideGuard(AreaViewGuard)
    .useValue({ canActivate: () => true })
    .overrideGuard(AreaEditGuard)
    .useValue({ canActivate: () => true })
    .compile();
}

// ─────────────────────────────────────────────
// Assertions
// ─────────────────────────────────────────────

export function assertXlsxHeaders(res: Mocked<Response>, filename: string) {
  expect(res.setHeader).toHaveBeenCalledWith(
    'Content-Disposition',
    `attachment; filename="${filename}"`,
  );
  expect(res.setHeader).toHaveBeenCalledWith('Content-Type', XLSX_CONTENT_TYPE);
  expect(res.setHeader).toHaveBeenCalledTimes(2);
}

export function assertPdfHeaders(res: Mocked<Response>, filename: string) {
  expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'application/pdf');
  expect(res.setHeader).toHaveBeenCalledWith(
    'Content-Disposition',
    `attachment; filename="${filename}.pdf"`,
  );
  expect(res.setHeader).toHaveBeenCalledTimes(2);
}
