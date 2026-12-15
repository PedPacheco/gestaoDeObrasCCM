import { ConflictException } from '@nestjs/common';
import { resolvePointByPointMode } from 'src/infra/repositories/works/management/pointByPointMode.helper';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The generated Prisma client is only used for types; avoid loading it in tests
vi.mock('src/infra/generated/prisma/client', () => ({ Prisma: {} }));

vi.mock('src/utils/pointByPoint/serviceType.utils', () => ({
  PONTO_A_PONTO_PARTNER_ID: [2, 3, 6],
}));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const WORK_ID = 42;

const POINT_BY_POINT_PARTNER = 2;
const OTHER_POINT_BY_POINT_PARTNER = 3;
const TRADITIONAL_PARTNER = 5;
const OTHER_TRADITIONAL_PARTNER = 7;

const CONFLICT_MESSAGE =
  'Não é possível trocar para uma parceira de outro modelo de programação (ponto a ponto / tradicional) em uma obra que já possui programações.';

interface WorkRow {
  id_turma: number | bigint | null;
  programacao_ponto_a_ponto: boolean | null;
}

const client = {
  obras: { findUnique: vi.fn() },
  programacoes: { count: vi.fn() },
};

const givenWork = (row: WorkRow | null) =>
  client.obras.findUnique.mockResolvedValue(row);
const givenSchedules = (count: number) =>
  client.programacoes.count.mockResolvedValue(count);

const run = (newPartnerId: number) =>
  resolvePointByPointMode(client as never, WORK_ID, newPartnerId);

beforeEach(() => {
  client.obras.findUnique.mockReset();
  client.programacoes.count.mockReset();
  givenSchedules(0);
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
describe('resolvePointByPointMode', () => {
  describe('work lookup', () => {
    it('queries only the current partner and scheduling mode of the work', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });

      await run(OTHER_POINT_BY_POINT_PARTNER);

      expect(client.obras.findUnique).toHaveBeenCalledTimes(1);
      expect(client.obras.findUnique).toHaveBeenCalledWith({
        where: { id: WORK_ID },
        select: { id_turma: true, programacao_ponto_a_ponto: true },
      });
    });

    it('returns undefined without counting schedules when the work does not exist', async () => {
      givenWork(null);

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBeUndefined();
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('propagates errors raised while loading the work', async () => {
      client.obras.findUnique.mockRejectedValue(
        new Error('database unavailable'),
      );

      await expect(run(POINT_BY_POINT_PARTNER)).rejects.toThrow(
        'database unavailable',
      );
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });
  });

  describe('when the partner does not change', () => {
    it('keeps the legacy traditional mode of a work with a point-by-point partner', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: false,
      });
      givenSchedules(5);

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBeUndefined();
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('keeps the point-by-point mode of a work with a point-by-point partner', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBeUndefined();
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('keeps the mode of a work with a traditional partner', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });

      await expect(run(TRADITIONAL_PARTNER)).resolves.toBeUndefined();
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('compares partner ids numerically when the column is a bigint', async () => {
      givenWork({
        id_turma: BigInt(POINT_BY_POINT_PARTNER),
        programacao_ponto_a_ponto: false,
      });

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBeUndefined();
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });
  });

  describe('when the partner changes but the scheduling model stays the same', () => {
    it('returns true between point-by-point partners on a point-by-point work', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });
      givenSchedules(10);

      await expect(run(OTHER_POINT_BY_POINT_PARTNER)).resolves.toBe(true);
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('returns false between traditional partners on a traditional work', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });
      givenSchedules(10);

      await expect(run(OTHER_TRADITIONAL_PARTNER)).resolves.toBe(false);
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });

    it('treats a null mode flag as traditional', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: null,
      });

      await expect(run(OTHER_TRADITIONAL_PARTNER)).resolves.toBe(false);
      expect(client.programacoes.count).not.toHaveBeenCalled();
    });
  });

  describe('when the scheduling model changes and the work has no schedules', () => {
    it('counts the schedules of the work', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });

      await run(POINT_BY_POINT_PARTNER);

      expect(client.programacoes.count).toHaveBeenCalledTimes(1);
      expect(client.programacoes.count).toHaveBeenCalledWith({
        where: { id_obra: WORK_ID },
      });
    });

    it('switches a traditional work to point-by-point', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBe(true);
    });

    it('switches a point-by-point work to traditional', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });

      await expect(run(TRADITIONAL_PARTNER)).resolves.toBe(false);
    });

    it('lets a legacy work adopt point-by-point when moving to another point-by-point partner', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: false,
      });

      await expect(run(OTHER_POINT_BY_POINT_PARTNER)).resolves.toBe(true);
    });

    it('does not treat a work without partner as having the same partner', async () => {
      givenWork({ id_turma: null, programacao_ponto_a_ponto: false });

      await expect(run(POINT_BY_POINT_PARTNER)).resolves.toBe(true);
      expect(client.programacoes.count).toHaveBeenCalledTimes(1);
    });
  });

  describe('when the scheduling model changes and the work has schedules', () => {
    it('keeps the legacy mode when switching between point-by-point partners', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: false,
      });
      givenSchedules(5);

      await expect(run(OTHER_POINT_BY_POINT_PARTNER)).resolves.toBeUndefined();
    });

    it('keeps the current mode when an inconsistent traditional work switches to another traditional partner', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: true,
      });
      givenSchedules(5);

      await expect(run(OTHER_TRADITIONAL_PARTNER)).resolves.toBeUndefined();
    });

    it('throws a conflict when a point-by-point work moves to a traditional partner', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });
      givenSchedules(1);

      await expect(run(TRADITIONAL_PARTNER)).rejects.toThrow(CONFLICT_MESSAGE);
    });

    it('throws a conflict when a traditional work moves to a point-by-point partner', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });
      givenSchedules(1);

      await expect(run(POINT_BY_POINT_PARTNER)).rejects.toThrow(
        CONFLICT_MESSAGE,
      );
    });

    it('throws a conflict when a work without partner moves to a point-by-point partner', async () => {
      givenWork({ id_turma: null, programacao_ponto_a_ponto: false });
      givenSchedules(3);

      await expect(run(POINT_BY_POINT_PARTNER)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('keeps the current mode when a point-by-point work without partner moves to a traditional partner', async () => {
      givenWork({ id_turma: null, programacao_ponto_a_ponto: true });
      givenSchedules(3);

      await expect(run(TRADITIONAL_PARTNER)).resolves.toBeUndefined();
    });

    it('raises a ConflictException with HTTP status 409', async () => {
      givenWork({
        id_turma: POINT_BY_POINT_PARTNER,
        programacao_ponto_a_ponto: true,
      });
      givenSchedules(1);

      const error = await run(TRADITIONAL_PARTNER).catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getStatus()).toBe(409);
      expect((error as ConflictException).message).toBe(CONFLICT_MESSAGE);
    });

    it('propagates errors raised while counting schedules', async () => {
      givenWork({
        id_turma: TRADITIONAL_PARTNER,
        programacao_ponto_a_ponto: false,
      });
      client.programacoes.count.mockRejectedValue(new Error('count failed'));

      await expect(run(POINT_BY_POINT_PARTNER)).rejects.toThrow('count failed');
    });
  });
});
