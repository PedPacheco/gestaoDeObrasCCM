import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GapAnalysisAuditRepository } from 'src/infra/repositories/gapAnalysisAuditRepository';

describe('GapAnalysisAuditRepository', () => {
  const findMany = vi.fn();
  const create = vi.fn();
  const createMany = vi.fn();
  const update = vi.fn();
  const deleteRecord = vi.fn();
  let repository: GapAnalysisAuditRepository;

  beforeEach(() => {
    vi.resetAllMocks();
    repository = new GapAnalysisAuditRepository({
      gap_analysis: {
        findMany,
        create,
        createMany,
        update,
        delete: deleteRecord,
      },
    } as never);
  });

  it('orders audits by partner and then id', async () => {
    const rows = [{ id: 1 }, { id: 2 }];
    findMany.mockResolvedValue(rows);

    await expect(repository.findAll()).resolves.toBe(rows);
    expect(findMany).toHaveBeenCalledWith({
      orderBy: [{ id_parceira: 'asc' }, { id: 'asc' }],
    });
  });

  it('forwards create and createMany data to Prisma', async () => {
    const data = { id_parceira: 3, gap_atual: 2 };
    const created = { id: 10, ...data };
    create.mockResolvedValue(created);
    createMany.mockResolvedValue({ count: 2 });

    await expect(repository.create(data)).resolves.toBe(created);
    await expect(repository.createMany([data, data])).resolves.toEqual({
      count: 2,
    });
    expect(create).toHaveBeenCalledWith({ data });
    expect(createMany).toHaveBeenCalledWith({ data: [data, data] });
  });

  it('updates and deletes by audit id', async () => {
    const data = { id_parceira: 3, status: 'Concluída' };
    update.mockResolvedValue({});
    deleteRecord.mockResolvedValue({});

    await repository.update(17, data);
    await repository.delete(17);

    expect(update).toHaveBeenCalledWith({ where: { id: 17 }, data });
    expect(deleteRecord).toHaveBeenCalledWith({ where: { id: 17 } });
  });
});
