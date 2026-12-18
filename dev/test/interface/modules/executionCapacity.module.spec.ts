import { PrismaModule } from 'src/infra/prisma/prisma.module';
import { ExecutionCapacityModule } from 'src/interface/modules/executionCapacity.module';

import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from 'src/infra/generated/prisma/client';
import { DbSchema } from 'src/infra/prisma/dbSchema.provider';
import { InactiveUsersScheduler } from 'src/interface/schedulers/inactiveUsers.scheduler';

describe('ExecutionCapacityModule', () => {
  let module: TestingModule;
  beforeEach(async () => {
    module = await Test.createTestingModule({
      imports: [ExecutionCapacityModule, PrismaModule],
    })
      .overrideProvider(InactiveUsersScheduler)
      .useValue({ handleDeactivateInactiveUsers: vi.fn() })
      .overrideProvider(DbSchema)
      .useValue({
        table: (name: string) => Prisma.raw(`schema_teste.${name}`),
      })

      .compile();
  });

  it('should be defined', () => {
    expect(module).toBeDefined();
  });
});
