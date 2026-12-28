import { HandleFeasibilityService } from 'src/application/usecases/orchestrators/handleFeasibilityUpload.service';
import { StorageKind } from 'src/domain/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('HandleFeasibilityService', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('uses an empty complementary file list when none is stored yet', async () => {
    const transaction = {};
    const feasibilityRepository = {
      findFiles: vi.fn().mockResolvedValue({ technicalFiles: [] }),
      updateFiles: vi.fn().mockResolvedValue(undefined),
    };
    const storage = {
      deleteStored: vi.fn().mockResolvedValue(undefined),
      deleteUploaded: vi.fn().mockResolvedValue(undefined),
    };
    const prisma = {
      $transaction: vi.fn(
        (operation: (tx: unknown) => Promise<unknown>) =>
          operation(transaction),
      ),
    };
    const service = new HandleFeasibilityService(
      {} as never,
      feasibilityRepository as never,
      storage as never,
      prisma as never,
    );

    await service.uploadComplementaryFiles(7, 3, [], []);

    expect(feasibilityRepository.updateFiles).toHaveBeenCalledWith(
      7,
      [],
      'complementary',
      transaction,
    );
    expect(storage.deleteStored).toHaveBeenCalledWith(
      StorageKind.VIABILIDADE,
      [],
    );
  });
});
