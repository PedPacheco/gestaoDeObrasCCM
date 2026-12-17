import { NotFoundException } from '@nestjs/common';
import type { gap_analysis } from 'src/infra/generated/prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GapAnalysisAuditService } from 'src/application/usecases/gap-analysis-audit.service';

const audit = (
  overrides: Partial<gap_analysis> = {},
): gap_analysis =>
  ({
    id: 1,
    id_parceira: 3,
    data_fim: new Date(2026, 2, 1),
    gap_atual: 12.5,
    quantidade_desvios_planejados: 10,
    quantidade_desvios_executados: 3,
    executados_fora_prazo: 2,
    itens_pendentes_fora_do_prazo: 1,
    ...overrides,
  }) as gap_analysis;

describe('GapAnalysisAuditService', () => {
  const repo = {
    findAll: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  let service: GapAnalysisAuditService;

  beforeEach(() => {
    vi.resetAllMocks();
    service = new GapAnalysisAuditService(repo);
  });

  it('computes display fields, score, evolution and on-time pending count', async () => {
    repo.findAll.mockResolvedValue([audit()]);

    await expect(service.findAll()).resolves.toEqual([
      expect.objectContaining({
        data_gap: '03/2026',
        score_final: 12.5,
        evolucao: '50',
        itens_pendentes_no_prazo: 4,
      }),
    ]);
  });

  it('uses empty and zero defaults when source metrics or end date are missing', async () => {
    repo.create.mockResolvedValue(
      audit({
        data_fim: null,
        gap_atual: null,
        quantidade_desvios_planejados: 0,
        quantidade_desvios_executados: null,
        executados_fora_prazo: null,
        itens_pendentes_fora_do_prazo: null,
      }),
    );

    await expect(service.create({ id_parceira: 3 })).resolves.toEqual(
      expect.objectContaining({
        data_gap: '',
        score_final: 0,
        evolucao: '',
        itens_pendentes_no_prazo: 0,
      }),
    );
  });

  it('clamps the on-time pending count at zero', async () => {
    repo.create.mockResolvedValue(
      audit({
        quantidade_desvios_planejados: 2,
        quantidade_desvios_executados: 3,
        executados_fora_prazo: 1,
        itens_pendentes_fora_do_prazo: 0,
      }),
    );

    await expect(service.create({ id_parceira: 3 })).resolves.toEqual(
      expect.objectContaining({
        evolucao: '200',
        itens_pendentes_no_prazo: 0,
      }),
    );
  });

  it('delegates batch creation and returns its result', async () => {
    const data = [{ id_parceira: 1 }, { id_parceira: 2 }];
    repo.createMany.mockResolvedValue({ count: 2 });

    await expect(service.createMany(data)).resolves.toEqual({ count: 2 });
    expect(repo.createMany).toHaveBeenCalledWith(data);
  });

  it('computes fields for successful updates and deletes', async () => {
    repo.update.mockResolvedValue(audit());
    repo.delete.mockResolvedValue(audit({ gap_atual: 7 }));

    await expect(
      service.update(1, { id_parceira: 3 }),
    ).resolves.toEqual(
      expect.objectContaining({ score_final: 12.5, evolucao: '50' }),
    );
    await expect(service.delete(1)).resolves.toEqual(
      expect.objectContaining({ score_final: 7, evolucao: '50' }),
    );
    expect(repo.update).toHaveBeenCalledWith(1, { id_parceira: 3 });
    expect(repo.delete).toHaveBeenCalledWith(1);
  });

  it.each(['update', 'delete'] as const)(
    'converts a failed %s into a not-found exception',
    async (operation) => {
      repo[operation].mockRejectedValue(new Error('database error'));

      const request =
        operation === 'update'
          ? service.update(42, { id_parceira: 3 })
          : service.delete(42);

      await expect(request).rejects.toThrow(
        new NotFoundException('Auditoria com id 42 não encontrada'),
      );
    },
  );
});
